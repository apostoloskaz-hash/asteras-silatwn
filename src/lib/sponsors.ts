// Where a sponsor's logo is served from, and its white copy for the sponsors grid.
// Logos uploaded in /admin live in /images/sponsors/<name>.<ext>. A logo given as a web address is
// downloaded before the build into /images/sponsors/remote/<slug>.<ext> (scripts/fetch-sponsor-logos.mjs).
// White copies are made by scripts/make-sponsor-mono.mjs into /images/sponsors/mono/; a hand-made
// one in /images/sponsors/white/ is used instead when the automatic one looks poor (photo of a banner etc.).
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const PUBLIC = path.join(process.cwd(), 'public');

/** The logo to show in full colour: the local copy when there is one, otherwise the logo as given. */
export function logoOf(id: string, logo: string): string {
  if (!/^https?:\/\//i.test(logo)) return logo;
  const dir = path.join(PUBLIC, 'images', 'sponsors', 'remote');
  const found = existsSync(dir) ? readdirSync(dir).find((f) => path.parse(f).name === id) : undefined;
  if (found) return `/images/sponsors/remote/${found}`;
  // Not downloaded: use an uploaded logo with the same name, if there is one.
  const upDir = path.join(PUBLIC, 'images', 'sponsors');
  const uploaded = readdirSync(upDir).find((f) => path.parse(f).name === id && /\.(png|jpe?g|webp|svg|gif)$/i.test(f));
  if (uploaded) return `/images/sponsors/${uploaded}`;
  // A home page address whose logo could not be fetched: show the placeholder instead of a broken image.
  return /\.(png|jpe?g|webp|svg|gif|avif)(\?.*)?$/i.test(logo) ? logo : '/images/sponsor-placeholder.svg';
}

/** The white copy of the logo, or null when there is none. */
export function monoOf(id: string, logo: string): string | null {
  // A hand-made white logo (public/images/sponsors/white/<slug>.png) wins over the automatic one.
  const custom = `/images/sponsors/white/${id}.png`;
  if (existsSync(path.join(PUBLIC, custom))) return custom;
  const local = logoOf(id, logo);
  const m = local.match(/^\/images\/sponsors\/(?:remote\/)?([^/]+)\.[a-z]+$/i);
  if (!m) return null;
  const rel = `/images/sponsors/mono/${m[1]}.png`;
  return existsSync(path.join(PUBLIC, rel)) ? rel : null;
}

/** Width ÷ height of a logo served from public/ (1.5 when unknown). Wide logos get a double tile. */
export async function aspectOf(src: string): Promise<number> {
  if (!src.startsWith('/')) return 1.5;
  try {
    const sharp = (await import('sharp')).default;
    const { width, height } = await sharp(path.join(PUBLIC, src)).metadata();
    return width && height ? width / height : 1.5;
  } catch {
    return 1.5;
  }
}
