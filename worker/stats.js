// Simple visitor counter, shown on the admin page /admin/live/ (Cloudflare Web Analytics on this
// account skips visitors from the EU, so it misses almost everyone).
// Counts page views of HTML pages on silatafc.gr and unique visitors per day (Athens time).
// No cookies and no IP addresses are stored: a visitor is a hash of IP + browser + day + a secret,
// so it changes every day and cannot be traced back. Costs 2 database writes per page view
// (free plan: 100,000 writes per day).

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|headless|lighthouse|monitor/i;

/** The app or browser the page was opened in. Facebook & co. cannot receive notifications. */
export function appOf(ua = '') {
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN\/Messenger|MessengerForiOS|MessengerLite/i.test(ua)) return 'Messenger';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  if (/Viber/i.test(ua)) return 'Viber';
  if (/TikTok|musical_ly|BytedanceWebview/i.test(ua)) return 'TikTok';
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return 'Άλλη εφαρμογή';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Edg(A|iOS)?\//.test(ua)) return 'Edge';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/CriOS|Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Άλλο';
}

/** Athens local time as "YYYY-MM-DDTHH". */
function athensHour(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** True for a real person opening a page (not images, the API, bots or link previews). */
export function isPageView(request, url, env) {
  if (request.method !== 'GET') return false;
  if (url.hostname !== 'silatafc.gr' && !env.STATS_ANY_HOST) return false; // STATS_ANY_HOST: local tests only
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return false;
  if (/\.[a-z0-9]+$/i.test(url.pathname) && !url.pathname.endsWith('.html')) return false;
  if (!(request.headers.get('Accept') ?? '').includes('text/html')) return false;
  if (request.headers.get('Sec-Purpose') || request.headers.get('Purpose')) return false; // prefetch
  return !BOT.test(request.headers.get('User-Agent') ?? '');
}

/** Records one page view. Called with ctx.waitUntil so the page is not slowed down. */
export async function recordView(request, url, env) {
  try {
    const hour = athensHour();
    const day = hour.slice(0, 10);
    const path = (url.pathname.replace(/\/index\.html$/, '/').replace(/(.)\/$/, '$1') || '/').slice(0, 200);
    const ip = request.headers.get('CF-Connecting-IP') ?? '';
    const vid = (await sha256Hex(`${day}|${ip}|${request.headers.get('User-Agent') ?? ''}|${env.VAPID_PRIVATE_KEY}`)).slice(0, 20);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO page_views (hour, path, n) VALUES (?, ?, 1) ON CONFLICT(hour, path) DO UPDATE SET n = n + 1').bind(hour, path),
      env.DB.prepare('INSERT OR IGNORE INTO visitors (day, vid, hour, app) VALUES (?, ?, ?, ?)')
        .bind(day, vid, hour, appOf(request.headers.get('User-Agent') ?? '')),
    ]);
  } catch (err) {
    console.log('stats error', String(err));
  }
}

/** Numbers for the admin page: today by hour, top pages today, last 14 days. */
export async function statsSummary(env) {
  const now = athensHour();
  const today = now.slice(0, 10);
  const since = athensHour(new Date(Date.now() - 13 * 24 * 3600 * 1000)).slice(0, 10);
  const [hours, uhours, pages, days, udays, apps] = await env.DB.batch([
    env.DB.prepare('SELECT substr(hour, 12, 2) AS h, SUM(n) AS views FROM page_views WHERE hour >= ? GROUP BY hour ORDER BY hour').bind(today),
    env.DB.prepare('SELECT substr(hour, 12, 2) AS h, COUNT(*) AS visitors FROM visitors WHERE day = ? GROUP BY hour').bind(today),
    env.DB.prepare('SELECT path, SUM(n) AS views FROM page_views WHERE hour >= ? GROUP BY path ORDER BY views DESC LIMIT 10').bind(today),
    env.DB.prepare('SELECT substr(hour, 1, 10) AS day, SUM(n) AS views FROM page_views WHERE hour >= ? GROUP BY day ORDER BY day DESC').bind(since),
    env.DB.prepare('SELECT day, COUNT(*) AS visitors FROM visitors WHERE day >= ? GROUP BY day').bind(since),
    env.DB.prepare(`SELECT app, SUM(day = ?) AS today, COUNT(*) AS days14 FROM visitors
      WHERE day >= ? AND app IS NOT NULL GROUP BY app ORDER BY days14 DESC`).bind(today, since),
  ]);
  const uh = Object.fromEntries(uhours.results.map((r) => [r.h, r.visitors]));
  const ud = Object.fromEntries(udays.results.map((r) => [r.day, r.visitors]));
  return {
    today,
    hours: hours.results.map((r) => ({ hour: r.h, views: r.views, visitors: uh[r.h] ?? 0 })),
    pages: pages.results,
    apps: apps.results,
    days: days.results.map((r) => ({ day: r.day, views: r.views, visitors: ud[r.day] ?? 0 })),
  };
}
