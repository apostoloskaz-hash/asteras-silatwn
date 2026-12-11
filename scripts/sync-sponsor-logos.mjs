// Gives every sponsor logo a file name taken from the sponsor's entry (its slug), so the
// uploaded file name does not matter. Runs before every build (see "prebuild" in package.json).
//
// For each src/content/sponsors/<slug>.json:
//   - If its "logo" file exists in public/, it is renamed to /images/sponsors/<slug>.<ext>
//     and the JSON is updated to point to it.
//   - If the file is missing, it prints a warning and leaves the entry as it is.
// Only renames files that are inside public/images/sponsors. Never deletes anything.

import { readdirSync, readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPONSORS_DIR = path.join(ROOT, 'src', 'content', 'sponsors');
const PUBLIC_DIR = path.join(ROOT, 'public');
const LOGO_DIR = '/images/sponsors/';

let changed = 0;
for (const file of readdirSync(SPONSORS_DIR).filter((f) => f.endsWith('.json'))) {
  const slug = path.basename(file, '.json');
  const jsonPath = path.join(SPONSORS_DIR, file);
  const data = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const logo = data.logo ?? '';

  if (/^https?:\/\//i.test(logo)) continue; // a web address: downloaded by fetch-sponsor-logos.mjs
  if (!logo.startsWith(LOGO_DIR)) {
    console.warn(`[sponsors] ${file}: logo "${logo}" is not under ${LOGO_DIR}, skipped.`);
    continue;
  }
  const currentPath = path.join(PUBLIC_DIR, logo);
  if (!existsSync(currentPath)) {
    console.warn(`[sponsors] ${file}: logo file not found at public${logo}, skipped.`);
    continue;
  }

  const ext = path.extname(logo).toLowerCase() || '.jpg';
  const wantedName = `${slug}${ext}`;
  const wantedLogo = LOGO_DIR + wantedName;
  if (logo === wantedLogo) continue; // already named correctly

  const wantedPath = path.join(PUBLIC_DIR, wantedLogo);
  mkdirSync(path.dirname(wantedPath), { recursive: true });
  if (existsSync(wantedPath)) {
    console.warn(`[sponsors] ${file}: ${wantedLogo} already exists, not overwriting. Pointing to it.`);
  } else {
    renameSync(currentPath, wantedPath);
  }
  data.logo = wantedLogo;
  writeFileSync(jsonPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`[sponsors] ${file}: logo -> ${wantedLogo}`);
  changed++;
}
console.log(changed ? `[sponsors] ${changed} logo(s) renamed.` : '[sponsors] logo names are up to date.');
