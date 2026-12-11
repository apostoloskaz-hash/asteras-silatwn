// Makes a one-colour (white, transparent background) copy of every sponsor logo, so the
// sponsors grid on the home page shows all logos in the club's colours: white on green.
// Runs before every build (see "prebuild" in package.json). The original logos are untouched.
//
// For each public/images/sponsors/<name>.<png|jpg|jpeg|webp>:
//   writes public/images/sponsors/mono/<name>.png (also for downloaded logos in sponsors/remote/)
// How: the background colour is read from the logo's edges; every pixel that is clearly lighter
// or darker than the background becomes white, the rest becomes transparent. Then the empty
// border is cut off. If a logo cannot be read, it is skipped and the site shows the original
// logo on a white tile instead.

import { readdirSync, mkdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'public', 'images', 'sponsors');
const OUT = path.join(SRC, 'mono');
// How different (in brightness, 0-255) a pixel must be from the background to count as logo.
const DIFF = 70;

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.warn('[sponsors-mono] sharp is not available, skipping (logos will show on white tiles).');
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const REMOTE = path.join(SRC, 'remote');
const files = [
  ...readdirSync(SRC).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)),
  ...(existsSync(REMOTE) ? readdirSync(REMOTE).filter((f) => /\.(png|jpe?g|webp|svg|gif)$/i.test(f)).map((f) => path.join('remote', f)) : []),
];
let made = 0;
for (const file of files) {
  const src = path.join(SRC, file);
  const out = path.join(OUT, path.basename(file, path.extname(file)) + '.png');
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) continue; // up to date
  try {
    const { data, info } = await sharp(src)
      .resize({ width: 800, height: 400, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const lum = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // Background brightness: median of the pixels along the four edges.
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(lum(x * 3), lum(((h - 1) * w + x) * 3));
    for (let y = 0; y < h; y++) edge.push(lum(y * w * 3), lum((y * w + w - 1) * 3));
    edge.sort((a, b) => a - b);
    const bg = edge[Math.floor(edge.length / 2)];
    // White pixels where the logo is, with soft edges.
    const rgba = Buffer.alloc(w * h * 4);
    for (let p = 0; p < w * h; p++) {
      const d = Math.abs(lum(p * 3) - bg);
      const a = Math.max(0, Math.min(255, ((d - DIFF + 25) / 50) * 255));
      rgba[p * 4] = rgba[p * 4 + 1] = rgba[p * 4 + 2] = 255;
      rgba[p * 4 + 3] = a;
    }
    await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
      .trim({ background: { r: 255, g: 255, b: 255, alpha: 0 }, threshold: 10 })
      .png()
      .toFile(out);
    made++;
  } catch (e) {
    console.warn(`[sponsors-mono] ${file}: skipped (${e.message})`);
  }
}
console.log(`[sponsors-mono] ${made} logo(s) made, ${files.length - made} up to date or skipped.`);
