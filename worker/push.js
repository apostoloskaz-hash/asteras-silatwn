// Push notifications: API under /api/push/ and the queue sender. Wired in worker/index.js.
// The admin writes every message by hand at /admin/live/.
//
// Public:  GET  /api/push/key          VAPID public key for the browser
//          POST /api/push/subscribe    save a browser subscription
//          POST /api/push/unsubscribe  delete it
// Admin (header "Authorization: Bearer <ADMIN_PUSH_PASSWORD>"):
//          GET  /api/push/admin/info          subscriber count, recent sends
//          POST /api/push/admin/send          send a notification to everyone
//          GET  /api/push/admin/status?id=N   progress of a send
//          POST /api/push/admin/schedule      save a notification for later ({ body, title, send_at })
//          GET  /api/push/admin/stats         visitors and page views (worker/stats.js)
//          GET  /api/push/admin/devices       every subscribed device (type, name, since when)
//          POST /api/push/admin/device        rename { id, label } or remove { id, remove: true } a device
//          POST /api/push/admin/delete        delete a scheduled one or a past send ({ kind, id })
// Cron (every minute, wrangler.jsonc): sends the scheduled notifications whose time has come.
// Queue: each message sends to up to 40 subscribers (free plan: 50 outgoing requests per invocation).
//
// Bindings (wrangler.jsonc): DB (D1), PUSH_QUEUE (Queue), VAPID_PUBLIC_KEY, VAPID_SUBJECT (vars).
// Secrets (Cloudflare dashboard): VAPID_PRIVATE_KEY, ADMIN_PUSH_PASSWORD.

import { sendPush } from './webpush.js';
import { statsSummary } from './stats.js';

const BATCH = 40;
const DEFAULT_TITLE = 'Αστέρας Νέων Σιλάτων';
// Only real browser push services are accepted as subscription endpoints.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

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

/** "iPhone · Safari", "Android · Chrome" … from the browser's User-Agent, saved when a device subscribes. */
function deviceName(ua = '') {
  const os = /iPad/.test(ua) ? 'iPad' : /iPhone|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, browser].filter(Boolean).join(' · ') || 'Άγνωστη συσκευή';
}

/** For devices saved before the device type was recorded: a guess from the push service. */
function deviceFromEndpoint(endpoint) {
  const host = new URL(endpoint).hostname;
  if (host.endsWith('push.apple.com')) return 'iPhone/Mac · Safari';
  if (host.endsWith('mozilla.com')) return 'Firefox';
  if (host.endsWith('windows.com')) return 'Windows · Edge';
  return 'Chrome / Android';
}

/** Sends one notification to one device at once (no queue). */
async function sendOne(env, sub, msg) {
  const label = sub.label || sub.device || deviceFromEndpoint(sub.endpoint);
  const row = await env.DB.prepare(
    'INSERT INTO sends (kind, title, body, url, total, target, created_at) VALUES (?, ?, ?, ?, 1, ?, ?) RETURNING id',
  ).bind('single', msg.title, msg.body, msg.url, label, new Date().toISOString()).first();
  const vapid = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT };
  const r = await sendPush({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    JSON.stringify({ title: msg.title, body: msg.body, url: msg.url || '/' }), vapid);
  const stmts = [env.DB.prepare('UPDATE sends SET ok = ?, gone = ?, failed = ? WHERE id = ?')
    .bind(Number(r === 'ok'), Number(r === 'gone'), Number(r === 'failed'), row.id)];
  if (r === 'gone') stmts.push(env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(sub.endpoint));
  await env.DB.batch(stmts);
  return { id: row.id, total: 1, result: r };
}

/** Creates a send record and queues it in batches of 40 subscribers. Returns { id, total }. */
async function startSend(env, { title, body, url }) {
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM subscriptions').first()).n;
  const row = await env.DB.prepare(
    'INSERT INTO sends (kind, title, body, url, total, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
  ).bind('custom', title, body, url, total, new Date().toISOString()).first();
  const { results } = await env.DB.prepare('SELECT rowid AS r FROM subscriptions ORDER BY rowid').all();
  const messages = [];
  for (let i = 0; i < results.length; i += BATCH) {
    const chunk = results.slice(i, i + BATCH);
    messages.push({ body: { sendId: row.id, from: chunk[0].r, to: chunk.at(-1).r } });
  }
  for (let i = 0; i < messages.length; i += 100) await env.PUSH_QUEUE.sendBatch(messages.slice(i, i + 100));
  return { id: row.id, total };
}

/** One queue message = up to 40 subscribers. Expired subscriptions are deleted. */
async function deliver(env, { sendId, from, to }) {
  const send = await env.DB.prepare('SELECT title, body, url FROM sends WHERE id = ?').bind(sendId).first();
  if (!send) return;
  const { results } = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM subscriptions WHERE rowid BETWEEN ? AND ? LIMIT ?',
  ).bind(from, to, BATCH).all();
  const payload = JSON.stringify({ title: send.title, body: send.body, url: send.url || '/' });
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

/** Reads and checks the message fields the admin page sends. */
function message(b) {
  return {
    title: String(b?.title ?? '').trim().slice(0, 80) || DEFAULT_TITLE,
    body: String(b?.body ?? '').trim().slice(0, 240),
    url: /^\/[^\s]*$/.test(b?.url ?? '') ? b.url : '/',
  };
}

const MAX_AHEAD_MS = 90 * 24 * 3600 * 1000; // a scheduled notification may be up to 90 days ahead

async function api(request, env, path) {
  const method = request.method;
  if (path === '/api/push/key' && method === 'GET') return json({ publicKey: env.VAPID_PUBLIC_KEY });

  if (path === '/api/push/subscribe' && method === 'POST') {
    const sub = await readJson(request);
    if (!sub || !validSubscription(sub)) return json({ error: 'Μη έγκυρη εγγραφή.' }, 400);
    await env.DB.prepare(
      `INSERT INTO subscriptions (endpoint, p256dh, auth, device, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device`,
    ).bind(sub.endpoint, sub.keys.p256dh, sub.keys.auth, deviceName(request.headers.get('User-Agent') ?? ''),
      new Date().toISOString()).run();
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
      'SELECT id, title, body, total, ok, gone, failed, target, created_at FROM sends ORDER BY id DESC LIMIT 20').all();
    const { results: scheduled } = await env.DB.prepare(
      'SELECT id, title, body, send_at FROM scheduled ORDER BY send_at').all();
    return json({ subscribers, recent, scheduled });
  }

  if (path === '/api/push/admin/send' && method === 'POST') {
    const b = await readJson(request);
    const msg = message(b);
    if (!msg.body) return json({ error: 'Γράψε μήνυμα.' }, 400);
    if (b?.device_id != null) {
      const sub = await env.DB.prepare('SELECT endpoint, p256dh, auth, device, label FROM subscriptions WHERE rowid = ?')
        .bind(Number(b.device_id)).first();
      if (!sub) return json({ error: 'Η συσκευή δεν υπάρχει πια.' }, 404);
      return json(await sendOne(env, sub, msg));
    }
    return json(await startSend(env, msg));
  }

  if (path === '/api/push/admin/devices' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT rowid AS id, endpoint, device, label, created_at FROM subscriptions ORDER BY rowid DESC').all();
    return json({ devices: results.map((d) => ({ ...d, device: d.device || deviceFromEndpoint(d.endpoint) })) });
  }

  if (path === '/api/push/admin/device' && method === 'POST') {
    const b = await readJson(request);
    const id = Number(b?.id);
    if (!Number.isInteger(id)) return json({ error: 'Λάθος αίτημα.' }, 400);
    if (b.remove === true) {
      await env.DB.prepare('DELETE FROM subscriptions WHERE rowid = ?').bind(id).run();
    } else {
      const label = String(b?.label ?? '').trim().slice(0, 40) || null;
      await env.DB.prepare('UPDATE subscriptions SET label = ? WHERE rowid = ?').bind(label, id).run();
    }
    return json({ ok: true });
  }

  if (path === '/api/push/admin/schedule' && method === 'POST') {
    const b = await readJson(request);
    const msg = message(b);
    if (!msg.body) return json({ error: 'Γράψε μήνυμα.' }, 400);
    const at = new Date(b?.send_at ?? '');
    const now = Date.now();
    if (Number.isNaN(at.getTime())) return json({ error: 'Διάλεξε ημερομηνία και ώρα.' }, 400);
    if (at.getTime() < now + 60 * 1000) return json({ error: 'Η ώρα πρέπει να είναι στο μέλλον.' }, 400);
    if (at.getTime() > now + MAX_AHEAD_MS) return json({ error: 'Μέχρι 90 μέρες μπροστά.' }, 400);
    const row = await env.DB.prepare(
      'INSERT INTO scheduled (title, body, url, send_at, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
    ).bind(msg.title, msg.body, msg.url, at.toISOString(), new Date().toISOString()).first();
    return json({ id: row.id, send_at: at.toISOString() });
  }

  if (path === '/api/push/admin/stats' && method === 'GET') return json(await statsSummary(env));

  if (path === '/api/push/admin/delete' && method === 'POST') {
    const b = await readJson(request);
    const table = { scheduled: 'scheduled', sent: 'sends' }[b?.kind];
    const id = Number(b?.id);
    if (!table || !Number.isInteger(id)) return json({ error: 'Λάθος αίτημα.' }, 400);
    await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    return json({ ok: true });
  }

  if (path === '/api/push/admin/status' && method === 'GET') {
    const id = Number(new URL(request.url).searchParams.get('id'));
    const row = await env.DB.prepare('SELECT id, total, ok, gone, failed FROM sends WHERE id = ?').bind(id).first();
    return row ? json(row) : json({ error: 'Not found' }, 404);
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

/** Queue consumer. */
export async function pushQueue(batch, env) {
  for (const msg of batch.messages) {
    await deliver(env, msg.body);
    msg.ack();
  }
}

/** Cron (every minute): sends the scheduled notifications whose time has come. */
export async function pushCron(env) {
  const now = new Date().toISOString();
  // Delete first and send what was deleted, so a notification never goes out twice.
  const { results } = await env.DB.prepare(
    'DELETE FROM scheduled WHERE send_at <= ? RETURNING title, body, url').bind(now).all();
  for (const msg of results) await startSend(env, msg);
}
