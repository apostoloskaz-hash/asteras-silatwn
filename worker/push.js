// Push notifications: API under /api/push/, cron reminder and queue sender. Wired in worker/index.js.
//
// Public:  GET  /api/push/key          VAPID public key for the browser
//          POST /api/push/subscribe    save a browser subscription
//          POST /api/push/unsubscribe  delete it
// Admin (header "Authorization: Bearer <ADMIN_PUSH_PASSWORD>"):
//          GET  /api/push/admin/info   subscriber count, current match, recent sends
//          POST /api/push/admin/send   send a notification to everyone
//          GET  /api/push/admin/status?id=N   progress of a send
//          POST /api/push/admin/skip-reminder  do not send the automatic 30' reminder of a match
// Cron (every 5 minutes): automatic "match starts in 30 minutes" reminder, from data/fixtures.json.
// Queue: each message sends to up to 40 subscribers (free plan: 50 outgoing requests per invocation).
//
// Bindings (wrangler.jsonc): DB (D1), PUSH_QUEUE (Queue), VAPID_PUBLIC_KEY, VAPID_SUBJECT (vars).
// Secrets (Cloudflare dashboard): VAPID_PRIVATE_KEY, ADMIN_PUSH_PASSWORD.

import { sendPush } from './webpush.js';
import fixtures from '../data/fixtures.json' with { type: 'json' };

const BATCH = 40;
const OUR_TEAM = norm('ΑΣΤΕΡΑΣ ΝΕΩΝ ΣΙΛΑΤΩΝ');
// Only real browser push services are accepted as subscription endpoints.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

function norm(name) {
  return String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\d+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
const isOurs = (name) => norm(name).startsWith(OUR_TEAM);
const displayTeam = (name) => String(name ?? '').replace(/\s+(19|20)\d{2}$/, '').trim();

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

/** UTC time (ms) of a local Athens date ("2026-12-13") and time ("15:00"). Handles summer/winter time. */
export function athensToUtc(date, time) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Athens', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const asAthens = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return guess - (asAthens - guess);
}

/** Our matches with a known kick-off and no result yet, soonest first. */
export function ourUpcoming(nowMs, list = fixtures.matches ?? []) {
  return list
    .filter((m) => (isOurs(m.home) || isOurs(m.away)) && m.date && m.time && m.homeScore === null)
    .map((m) => ({
      key: `${m.date}|${norm(m.home)}|${norm(m.away)}`,
      kickoff: athensToUtc(m.date, m.time),
      date: m.date, time: m.time,
      home: displayTeam(m.home), away: displayTeam(m.away),
      weAreHome: isOurs(m.home),
      field: m.field ?? null, round: m.round ?? null,
    }))
    .filter((m) => m.kickoff > nowMs - 3 * 3600 * 1000)
    .sort((a, b) => a.kickoff - b.kickoff);
}

function timingSafeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function isAdmin(request, env) {
  const pass = env.ADMIN_PUSH_PASSWORD;
  const got = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  return Boolean(pass) && pass.length >= 8 && timingSafeEqual(got, pass);
}

/** Creates a send record and queues it in batches of 40 subscribers. Returns { id, total }. */
async function startSend(env, { title, body, url, kind }) {
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM subscriptions').first()).n;
  const row = await env.DB.prepare(
    'INSERT INTO sends (kind, title, body, url, total, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
  ).bind(kind, title, body, url, total, new Date().toISOString()).first();
  const { results } = await env.DB.prepare('SELECT rowid AS r FROM subscriptions ORDER BY rowid').all();
  const messages = [];
  for (let i = 0; i < results.length; i += BATCH) {
    const chunk = results.slice(i, i + BATCH);
    messages.push({ body: { sendId: row.id, from: chunk[0].r, to: chunk.at(-1).r } });
  }
  for (let i = 0; i < messages.length; i += 100) await env.PUSH_QUEUE.sendBatch(messages.slice(i, i + 100));
  return { id: row.id, total };
}

/** Queue consumer: one message = up to 40 subscribers. */
async function deliver(env, { sendId, from, to }) {
  const send = await env.DB.prepare('SELECT title, body, url, kind FROM sends WHERE id = ?').bind(sendId).first();
  if (!send) return;
  const { results } = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM subscriptions WHERE rowid BETWEEN ? AND ? LIMIT ?',
  ).bind(from, to, BATCH).all();
  const payload = JSON.stringify({ title: send.title, body: send.body, url: send.url || '/', tag: send.kind });
  const vapid = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT };
  const outcomes = await Promise.all(results.map((s) =>
    sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, vapid).then((r) => [s.endpoint, r])));
  const count = (k) => outcomes.filter(([, r]) => r === k).length;
  const stmts = [env.DB.prepare('UPDATE sends SET ok = ok + ?, gone = gone + ?, failed = failed + ? WHERE id = ?')
    .bind(count('ok'), count('gone'), count('failed'), sendId)];
  for (const [endpoint, r] of outcomes) {
    if (r === 'gone') stmts.push(env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(endpoint));
  }
  await env.DB.batch(stmts);
}

/** Cron: send the "starts in 30 minutes" reminder once per match. */
async function reminders(env, nowMs) {
  for (const m of ourUpcoming(nowMs)) {
    const minutes = (m.kickoff - nowMs) / 60000;
    if (minutes <= 20 || minutes > 35) continue;
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO reminders (match_key, status, at) VALUES (?, ?, ?)')
      .bind(m.key, 'sent', new Date(nowMs).toISOString()).run();
    if (!ins.meta.changes) continue; // already sent, or skipped by the admin
    const where = m.field ? `, γήπεδο ${m.field}` : '';
    await startSend(env, {
      kind: 'reminder',
      title: `⏰ Σε 30′ η σέντρα!`,
      body: `${m.home} – ${m.away}, στις ${m.time}${where}. Πάμε Αστέρα! 💚`,
      url: '/',
    });
  }
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

function validSubscription(sub) {
  try {
    const u = new URL(sub.endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname))
      && typeof sub.keys?.p256dh === 'string' && typeof sub.keys?.auth === 'string'
      && sub.endpoint.length < 1000 && sub.keys.p256dh.length < 200 && sub.keys.auth.length < 100;
  } catch {
    return false;
  }
}

async function api(request, env, path) {
  const method = request.method;
  if (path === '/api/push/key' && method === 'GET') return json({ publicKey: env.VAPID_PUBLIC_KEY });

  if (path === '/api/push/subscribe' && method === 'POST') {
    const sub = await readJson(request);
    if (!sub || !validSubscription(sub)) return json({ error: 'Μη έγκυρη εγγραφή.' }, 400);
    await env.DB.prepare(
      `INSERT INTO subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
    ).bind(sub.endpoint, sub.keys.p256dh, sub.keys.auth, new Date().toISOString()).run();
    return json({ ok: true });
  }

  if (path === '/api/push/unsubscribe' && method === 'POST') {
    const body = await readJson(request);
    if (typeof body?.endpoint === 'string') await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(body.endpoint).run();
    return json({ ok: true });
  }

  if (!path.startsWith('/api/push/admin/')) return json({ error: 'Not found' }, 404);
  if (!isAdmin(request, env)) return json({ error: 'Λάθος κωδικός.' }, 401);

  if (path === '/api/push/admin/info' && method === 'GET') {
    const subscribers = (await env.DB.prepare('SELECT COUNT(*) AS n FROM subscriptions').first()).n;
    const { results: recent } = await env.DB.prepare(
      'SELECT id, kind, title, body, total, ok, gone, failed, created_at FROM sends ORDER BY id DESC LIMIT 10').all();
    const match = ourUpcoming(Date.now())[0] ?? null;
    let reminder = null;
    if (match) reminder = (await env.DB.prepare('SELECT status FROM reminders WHERE match_key = ?').bind(match.key).first())?.status ?? 'pending';
    return json({ subscribers, match, reminder, recent });
  }

  if (path === '/api/push/admin/send' && method === 'POST') {
    const b = await readJson(request);
    const title = String(b?.title ?? '').trim().slice(0, 80);
    const body = String(b?.body ?? '').trim().slice(0, 240);
    const url = /^\/[^\s]*$/.test(b?.url ?? '') ? b.url : '/';
    const kind = /^[a-z]{1,20}$/.test(b?.kind ?? '') ? b.kind : 'custom';
    if (!title) return json({ error: 'Λείπει ο τίτλος.' }, 400);
    return json(await startSend(env, { title, body, url, kind }));
  }

  if (path === '/api/push/admin/status' && method === 'GET') {
    const id = Number(new URL(request.url).searchParams.get('id'));
    const row = await env.DB.prepare('SELECT id, total, ok, gone, failed FROM sends WHERE id = ?').bind(id).first();
    return row ? json(row) : json({ error: 'Not found' }, 404);
  }

  if (path === '/api/push/admin/skip-reminder' && method === 'POST') {
    const b = await readJson(request);
    if (typeof b?.key !== 'string') return json({ error: 'Λείπει ο αγώνας.' }, 400);
    await env.DB.prepare(
      `INSERT INTO reminders (match_key, status, at) VALUES (?, 'skipped', ?)
       ON CONFLICT(match_key) DO UPDATE SET status = 'skipped' WHERE status != 'sent'`,
    ).bind(b.key, new Date().toISOString()).run();
    return json({ ok: true });
  }

  return json({ error: 'Not found' }, 404);
}

/** Handles /api/push/* requests. */
export async function handlePush(request, env) {
  try {
    return await api(request, env, new URL(request.url).pathname);
  } catch (err) {
    console.log('push api error', String(err));
    return json({ error: 'Σφάλμα διακομιστή.' }, 500);
  }
}

/** Cron trigger: automatic 30-minute reminder. */
export function pushScheduled(event, env, ctx) {
  ctx.waitUntil(reminders(env, event.scheduledTime));
}

/** Queue consumer: sends one batch of up to 40 notifications per message. */
export async function pushQueue(batch, env) {
  for (const msg of batch.messages) {
    await deliver(env, msg.body);
    msg.ack();
  }
}
