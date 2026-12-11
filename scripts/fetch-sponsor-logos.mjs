// Sponsor logos given as a web address (e.g. https://www.sary.gr/.../logo.png) instead of an uploaded
// file: downloads each one before the build into public/images/sponsors/remote/<slug>.<ext>, so the
// site serves its own copy and the white version for the sponsors grid can be made from it.
// Runs before every build (see "prebuild" in package.json). If a download fails, the site uses the
// web address directly.
// The address may also be the sponsor's home page (e.g. https://avgroup.gr): then the logo is looked up
// in the page (an image named or marked "logo", else the page's share image, else its icon).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPONSORS_DIR = path.join(ROOT, 'src', 'content', 'sponsors');
const OUT = path.join(ROOT, 'public', 'images', 'sponsors', 'remote');
const TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'image/gif': '.gif' };

const UA = { 'user-agent': 'Mozilla/5.0 (silatafc.gr site build)' };
const get = (url) => fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(15000) });

/** Find the logo's address in a web page. */
function findLogo(html, base) {
  const $ = cheerio.load(html);
  const abs = (u) => (u ? new URL(u, base).toString() : null);
  const imgs = $('img').toArray().map((el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src') || ($el.attr('srcset') || '').split(/[\s,]+/)[0];
    const hint = [src, $el.attr('class'), $el.attr('id'), $el.attr('alt'), $el.parent().attr('class'), $el.closest('a').attr('class')].join(' ').toLowerCase();
    return { src, hint, inHeader: $el.closest('header, .header, #header, nav, .navbar, .logo, .site-logo, .custom-logo-link').length > 0 };
  }).filter((i) => i.src && !i.src.startsWith('data:') && !/download|app-?store|google-?play|newsletter|facebook|instagram|youtube|close|specialone|cookie/i.test(i.src));
  const pick = imgs.find((i) => i.hint.includes('logo') && i.inHeader) || imgs.find((i) => i.hint.includes('logo')) || imgs.find((i) => i.inHeader);
  if (pick) return abs(pick.src);
  // A logo drawn inline (<svg>) in the link to the home page or in an element marked "logo".
  const home = new URL(base);
  const holder = $('a, div, span').toArray().find((el) => {
    const $el = $(el);
    if (!$el.children('svg').length && !$el.find('> * > svg').length) return false;
    const marked = /logo|brand/i.test(`${$el.attr('class') || ''} ${$el.attr('id') || ''}`);
    let toHome = false;
    try { const h = new URL($el.attr('href') || 'x:', base); toHome = h.host === home.host && h.pathname.split('/').filter(Boolean).length <= 1; } catch {}
    return marked || toHome;
  });
  if (holder) {
    const svg = $(holder).find('svg').first();
    if (!svg.attr('xmlns')) svg.attr('xmlns', 'http://www.w3.org/2000/svg');
    return 'data:image/svg+xml;utf8,' + encodeURIComponent($.html(svg));
  }
  return abs($('meta[property="og:image"]').attr('content')) || abs($('link[rel="apple-touch-icon"]').attr('href'))
    || abs($('link[rel="icon"]').last().attr('href'));
}

mkdirSync(OUT, { recursive: true });
for (const file of readdirSync(SPONSORS_DIR).filter((f) => f.endsWith('.json'))) {
  const slug = path.basename(file, '.json');
  const { logo = '' } = JSON.parse(readFileSync(path.join(SPONSORS_DIR, file), 'utf8'));
  if (!/^https?:\/\//i.test(logo)) continue;
  try {
    let res = await get(logo);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let type = (res.headers.get('content-type') || '').split(';')[0].trim();
    let url = logo;
    if (type === 'text/html') {
      url = findLogo(await res.text(), res.url || logo);
      if (!url) throw new Error('no logo found in the page');
      res = url.startsWith('data:') ? new Response(decodeURIComponent(url.split(',')[1]), { headers: { 'content-type': 'image/svg+xml' } }) : await get(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      type = (res.headers.get('content-type') || '').split(';')[0].trim();
    }
    if (!type.startsWith('image/')) throw new Error(`not an image (${type})`);
    const ext = TYPES[type] || path.extname(new URL(url).pathname).toLowerCase() || '.png';
    writeFileSync(path.join(OUT, slug + ext), Buffer.from(await res.arrayBuffer()));
    console.log(`[sponsors-remote] ${file}: downloaded ${url}`);
  } catch (e) {
    console.warn(`[sponsors-remote] ${file}: could not download ${logo} (${e.message}), using the web address.`);
  }
}
