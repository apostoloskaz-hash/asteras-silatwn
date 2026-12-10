// Reads the JSON files written by the league scraper (data/*.json).
// If a file is missing or broken we return an empty placeholder so the site still builds.
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Build runs from the project root, so data/ is always next to package.json.
// (import.meta.url is not reliable here because Astro bundles this file.)
const DATA_DIR = path.join(process.cwd(), 'data');

export interface Meta {
  lastUpdated: string | null;
  source: string;
  sourceUrl: string;
}

export interface StandingRow {
  pos: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export interface Match {
  round: number | null;
  date: string | null; // ISO yyyy-mm-dd
  time: string | null; // HH:MM
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  field: string | null;
}

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path.join(DATA_DIR, name), 'utf8')) as T;
  } catch (err) {
    // Show a visible warning in the build log instead of failing silently.
    console.warn(`[data] Could not read data/${name}, using empty placeholder:`, (err as Error).message);
    return fallback;
  }
}

const emptyMeta: Meta = { lastUpdated: null, source: 'ΕΠΣ Χαλκιδικής', sourceUrl: 'https://www.epshalkidikis.gr/' };

export const standings = readJson<Meta & { rows: StandingRow[] }>('standings.json', { ...emptyMeta, rows: [] });
/** The league site sometimes misspells our village ("Συλλάτων"); show it correctly ("Σιλάτων"). */
export function fixField(field: string | null): string | null {
  return field ? field.replace(/Συλλάτων/g, 'Σιλάτων').replace(/ΣΥΛΛΑΤΩΝ/g, 'ΣΙΛΑΤΩΝ') : field;
}
function withFixedFields<T extends { matches: Match[] }>(data: T): T {
  return { ...data, matches: data.matches.map((m) => ({ ...m, field: fixField(m.field) })) };
}

export const results = withFixedFields(readJson<Meta & { matches: Match[] }>('results.json', { ...emptyMeta, matches: [] }));
export const fixtures = withFixedFields(readJson<Meta & { matches: Match[] }>('fixtures.json', { ...emptyMeta, matches: [] }));
export const instagram = readJson<{ lastUpdated: string | null; posts: any[] }>('instagram.json', { lastUpdated: null, posts: [] });

/** Format an ISO timestamp as Greek date/time for display. */
export function formatGreekDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('el-GR', { timeZone: 'Europe/Athens', dateStyle: 'medium', timeStyle: 'short' });
}
