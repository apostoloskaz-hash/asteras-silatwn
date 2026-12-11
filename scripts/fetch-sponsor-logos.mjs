// Sponsor logos given as a web address (e.g. https://www.sary.gr/.../logo.png) instead of an uploaded
// file: downloads each one before the build into public/images/sponsors/remote/<slug>.<ext>, so the
// site serves its own copy and the white version for the sponsors grid can be made from it.
// Runs before every build (see "prebuild" in package.json). If a download fails, the site uses the
// web address directly.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPONSORS_DIR = path.join(ROOT, 'src', 'content', 'sponsors');
const OUT = path.join(ROOT, 'public', 'images', 'sponsors', 'remote');
const TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'image/gif': '.gif' };

mkdirSync(OUT, { recursive: true });
for (const file of readdirSync(SPONSORS_DIR).filter((f) => f.endsWith('.json'))) {
  const slug = path.basename(file, '.json');
  const { logo = '' } = JSON.parse(readFileSync(path.join(SPONSORS_DIR, file), 'utf8'));
  if (!/^https?:\/\//i.test(logo)) continue;
  try {
    const res = await fetch(logo, { headers: { 'user-agent': 'Mozilla/5.0 (silatafc.gr site build)' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get('content-type') || '').split(';')[0].trim();
    const ext = TYPES[type] || path.extname(new URL(logo).pathname).toLowerCase() || '.png';
    writeFileSync(path.join(OUT, slug + ext), Buffer.from(await res.arrayBuffer()));
    console.log(`[sponsors-remote] ${file}: downloaded ${logo}`);
  } catch (e) {
    console.warn(`[sponsors-remote] ${file}: could not download ${logo} (${e.message}), using the web address.`);
  }
}
