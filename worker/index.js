// Small Worker in front of the static site.
// Static pages are served from ./dist as before; this script answers POST /api/contact
// (the contact form, sent by email through Cloudflare Email Routing) and the push-notification
// API /api/push/* (worker/push.js), and runs the notification sender (queue)
// and the scheduled notifications (cron, every minute).
//
// Setup the club must do once in Cloudflare (see SETUP-GUIDE-GR.md, "Φόρμα επικοινωνίας"):
//   1) Email Routing enabled for silatafc.gr
//   2) asterasneonsilaton@gmail.com added and verified as a destination address

import { handlePush, pushQueue, pushCron } from './push.js';
import { isPageView, recordView } from './stats.js';

const TO = 'asterasneonsilaton@gmail.com';
const FROM = { email: 'noreply@silatafc.gr', name: 'silatafc.gr' };
const SUBJECT = 'Μήνυμα από silatafc.gr';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

const clean = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const looksLikeEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);

async function handleContact(request, env) {
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');
  const done = (ok, error) => {
    if (wantsJson) return json(ok ? { ok: true } : { ok: false, error }, ok ? 200 : 400);
    // Without JavaScript: go back to the contact page with a status in the URL.
    return Response.redirect(new URL(`/contact/?${ok ? 'sent=1' : 'error=1'}#form`, request.url), 303);
  };

  let form;
  try { form = await request.formData(); } catch { return done(false, 'Μη έγκυρη φόρμα.'); }

  // Spam protection: hidden field that people never see (bots fill it), and a minimum fill time.
  const honeypot = clean(form.get('website'), 200);
  const started = Number(form.get('t') || 0);
  const tooFast = started > 0 && Date.now() - started < 3000;
  if (honeypot || tooFast) return done(true); // pretend success, send nothing

  const name = clean(form.get('name'), 100);
  const email = clean(form.get('email'), 200);
  const phone = clean(form.get('phone'), 40);
  const message = clean(form.get('message'), 5000);

  if (!name || !message) return done(false, 'Συμπλήρωσε όνομα και μήνυμα.');
  if (!looksLikeEmail(email)) return done(false, 'Το email δεν φαίνεται σωστό.');
  if (message.length < 5) return done(false, 'Το μήνυμα είναι πολύ μικρό.');
  if ((message.match(/https?:\/\//gi) || []).length > 3) return done(true); // link spam: drop quietly

  const when = new Date().toLocaleString('el-GR', { timeZone: 'Europe/Athens' });
  const text = [
    'Νέο μήνυμα από τη φόρμα επικοινωνίας του silatafc.gr',
    '',
    `Όνομα: ${name}`,
    `Email: ${email}`,
    phone ? `Τηλέφωνο: ${phone}` : null,
    `Ώρα: ${when}`,
    '',
    'Μήνυμα:',
    message,
    '',
    '---',
    'Πάτα «Απάντηση» για να απαντήσεις απευθείας στον αποστολέα.',
  ].filter((l) => l !== null).join('\n');

  if (!env.EMAIL) return done(false, 'Η αποστολή δεν είναι ακόμη ενεργή. Γράψε μας στο Facebook ή στο email.');
  try {
    await env.EMAIL.send({
      to: TO,
      from: FROM,
      replyTo: { email, name },
      subject: `${SUBJECT}: ${name}`.slice(0, 150),
      text,
    });
  } catch (err) {
    console.error('contact form send failed', err && (err.code || err.message));
    return done(false, 'Το μήνυμα δεν στάλθηκε. Δοκίμασε ξανά αργότερα ή γράψε μας στο Facebook.');
  }
  return done(true);
}

// One address for Google: everything moves permanently (301) to https://silatafc.gr.
// (http -> https is done by Cloudflare's "Always Use HTTPS" setting on the zone, turned on 11 Dec 2026.)
// www.silatafc.gr and the old asteras-silatwn.<account>.workers.dev address redirect here.
// Preview links (<version>-asteras-silatwn....workers.dev) keep working but tell Google not to index them.
const MAIN_HOST = 'silatafc.gr';
const REDIRECT_HOSTS = new Set(['www.silatafc.gr']);

function canonicalRedirect(url) {
  const host = url.hostname;
  const isOldWorkersDev = host.endsWith('.workers.dev') && host.split('.')[0] === 'asteras-silatwn';
  if (REDIRECT_HOSTS.has(host) || isOldWorkersDev) {
    return Response.redirect(`https://${MAIN_HOST}${url.pathname}${url.search}`, 301);
  }
  return null;
}

function noindex(response) {
  const r = new Response(response.body, response);
  r.headers.set('X-Robots-Tag', 'noindex');
  return r;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const redirect = canonicalRedirect(url);
    if (redirect) return redirect;
    // Push API also works on preview links, so it can be tried before going live.
    if (url.pathname.startsWith('/api/push/')) return handlePush(request, env);
    if (url.hostname.endsWith('.workers.dev')) return noindex(await env.ASSETS.fetch(request));
    if (url.pathname === '/api/contact') {
      if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);
      return handleContact(request, env);
    }
    const response = await env.ASSETS.fetch(request);
    // Visitor counter for the admin page (worker/stats.js): only pages actually shown (200, HTML),
    // not redirects. Runs after the response is sent, so it never slows the page down.
    if (response.status === 200 && (response.headers.get('Content-Type') ?? '').includes('text/html') && isPageView(request, url, env)) {
      ctx.waitUntil(recordView(request, url, env));
    }
    return response;
  },

  queue: pushQueue,

  // Every minute: sends the scheduled push notifications that are due.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(pushCron(env));
  },
};
