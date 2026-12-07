// Scraper for the ΕΠΣ Χαλκιδικής league pages.
//
// Source (verified 2026-12-07): https://www.epshalkidikis.gr/results/
//   - display_ranking.php?league_id=113   -> standings table
//   - display_schedule.php?league_id=113  -> all rounds, with results where played
// league_id=113 = "Β΄ κατηγορία Νότιος όμιλος". If the league changes, update LEAGUE_ID.
//
// Writes: data/standings.json, data/results.json, data/fixtures.json
// FAIL-SAFE: if the fetch, parsing or validation fails, the existing JSON files are
// left untouched and the script exits with code 1 (GitHub Actions shows the error).
//
// Run manually:  npm run scrape
// Requires Node 18+ (uses global fetch) and cheerio.

import * as cheerio from 'cheerio';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');

const BASE_URL = 'https://www.epshalkidikis.gr/results/';
const LEAGUE_ID = 113; // Β΄ κατηγορία Νότιος όμιλος
const SOURCE_NAME = 'ΕΠΣ Χαλκιδικής';
const SOURCE_URL = `${BASE_URL}display_ranking.php?league_id=${LEAGUE_ID}`;
// Identify ourselves honestly so the league can contact us if needed.
const USER_AGENT = 'AsterasSilatwnSiteBot/1.0 (club website, low-frequency read)';
const DELAY_MS = 1500; // be polite: pause between the two requests

// Our team, matched loosely (accents, case and the season year are ignored).
const OUR_TEAM = 'ασταρας νεων σιλατων';

// ---------- helpers ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lowercase, strip accents and digits, collapse spaces. Same logic as src/lib/team.ts. */
export function normalizeName(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const isOurTeam = (name) => normalizeName(name).startsWith(normalizeName('ΑΣΤΕΡΑΣ ΝΕΩΝ ΣΙΛΑΤΩΝ'));

/** Download one page. The league site serves UTF-8, but we decode explicitly to be safe. */
async function fetchPage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('text/html')) throw new Error(`Unexpected content-type "${type}" for ${url}`);
  const buffer = await res.arrayBuffer();
  return new TextDecoder('utf-8').decode(buffer);
}

const cleanText = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const toInt = (s) => {
  const n = parseInt(String(s).replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(n) ? n : NaN;
};

/** "18/10/26" or "18/10/2026" -> "2026-10-18". Returns null if not a date. */
function parseGreekDate(text) {
  const m = cleanText(text).match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

// ---------- parsing ----------

/** Standings: find the table whose header has "Ομάδα" and "Βαθμοί". */
export function parseStandings(html) {
  const $ = cheerio.load(html);
  const rows = [];
  $('table').each((_, table) => {
    const headerText = cleanText($(table).text());
    if (!headerText.includes('Ομάδα') || !headerText.includes('Βαθμοί')) return;
    $(table)
      .find('tr')
      .each((_, tr) => {
        const cells = $(tr).children('td').map((__, td) => cleanText($(td).text())).get();
        if (cells.length < 9) return; // header rows or spacer rows
        rows.push({
          pos: toInt(cells[0]),
          team: cells[1],
          points: toInt(cells[2]),
          played: toInt(cells[3]),
          won: toInt(cells[4]),
          drawn: toInt(cells[5]),
          lost: toInt(cells[6]),
          gf: toInt(cells[7]),
          ga: toInt(cells[8]),
          gd: toInt(cells[7]) - toInt(cells[8]),
        });
      });
  });
  return rows;
}

/** Schedule page: one <h2>N η Αγωνιστική</h2> followed by a table per round. */
export function parseSchedule(html) {
  const $ = cheerio.load(html);
  const matches = [];
  $('h2').each((_, h2) => {
    const roundMatch = cleanText($(h2).text()).match(/^(\d+)/);
    if (!roundMatch) return;
    const round = parseInt(roundMatch[1], 10);
    const table = $(h2).nextAll('table').first();
    table.find('tr').each((_, tr) => {
      const tds = $(tr).children('td');
      if (tds.length < 7) return;
      const teamsText = cleanText($(tds[0]).text());
      const [home, away] = teamsText.split(/\s+-\s+/);
      if (!home || !away) return;
      const field = cleanText($(tds[1]).text()) || null;
      const date = parseGreekDate($(tds[3]).text());
      const timeMatch = cleanText($(tds[4]).text()).match(/^(\d{1,2}:\d{2})$/);
      const resultText = cleanText($(tds[6]).text());
      const scoreMatch = resultText.match(/^(\d+)\s*-\s*(\d+)/);
      matches.push({
        round,
        date,
        time: timeMatch ? timeMatch[1] : null,
        home: cleanText(home),
        away: cleanText(away),
        homeScore: scoreMatch ? parseInt(scoreMatch[1], 10) : null,
        awayScore: scoreMatch ? parseInt(scoreMatch[2], 10) : null,
        // Extra note after the score (e.g. "α.α."), kept as shown on the league site.
        note: scoreMatch && resultText.slice(scoreMatch[0].length).trim() ? resultText.slice(scoreMatch[0].length).trim() : null,
        field,
      });
    });
  });
  return matches;
}

// ---------- validation (fail-safe) ----------

/** Returns a list of problems. An empty list means the data looks sane. */
export function validate({ standings, matches, previousPlayed }) {
  const errors = [];
  if (standings.length < 4 || standings.length > 30) errors.push(`standings has ${standings.length} rows (expected 4-30)`);
  for (const r of standings) {
    if ([r.pos, r.points, r.played, r.won, r.drawn, r.lost, r.gf, r.ga].some((n) => !Number.isFinite(n))) {
      errors.push(`standings row "${r.team}" has a non-numeric value`);
      break;
    }
  }
  if (!standings.some((r) => isOurTeam(r.team))) errors.push('our team not found in standings');
  if (matches.length < 1) errors.push('schedule has no matches');
  if (!matches.some((m) => isOurTeam(m.home) || isOurTeam(m.away))) errors.push('our team not found in schedule');
  const playedNow = matches.filter((m) => m.homeScore !== null).length;
  if (previousPlayed !== null && playedNow < previousPlayed) {
    // Results should only grow during a season. Fewer results = suspicious, keep old data.
    errors.push(`played matches dropped from ${previousPlayed} to ${playedNow}`);
  }
  return errors;
}

// ---------- file handling ----------

function readExisting(name) {
  const file = path.join(DATA_DIR, name);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Write JSON atomically; keep lastUpdated unchanged if the content did not change. */
function writeIfChanged(name, payload) {
  const old = readExisting(name);
  const strip = (o) => {
    if (!o) return null;
    const { lastUpdated, ...rest } = o;
    return JSON.stringify(rest);
  };
  if (strip(old) === strip(payload)) {
    console.log(`unchanged: ${name}`);
    return false;
  }
  payload.lastUpdated = new Date().toISOString();
  const file = path.join(DATA_DIR, name);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  renameSync(tmp, file);
  console.log(`updated: ${name}`);
  return true;
}

// ---------- main ----------

async function main() {
  // Two requests per run: standings and schedule.
  const rankingHtml = await fetchPage(`${BASE_URL}display_ranking.php?league_id=${LEAGUE_ID}`);
  await sleep(DELAY_MS);
  const scheduleHtml = await fetchPage(`${BASE_URL}display_schedule.php?league_id=${LEAGUE_ID}`);

  const standings = parseStandings(rankingHtml);
  const allMatches = parseSchedule(scheduleHtml);

  const previousResults = readExisting('results.json');
  const previousPlayed = previousResults?.matches?.filter((m) => m.homeScore !== null).length ?? null;

  const errors = validate({ standings, matches: allMatches, previousPlayed });
  if (errors.length) {
    // GitHub Actions shows this as a red error annotation on the run.
    console.error(`::error title=ΕΠΣ scraper: δεν αποθηκεύτηκαν δεδομένα::${errors.join(' | ')}`);
    console.error('Τα υπάρχοντα αρχεία δεν άλλαξαν. Δες το README, ενότητα "Αν αλλάξει η ιστοσελίδα της ΕΠΣ".');
    process.exit(1);
  }

  const results = allMatches
    .filter((m) => m.homeScore !== null)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.round - b.round);
  const fixtures = allMatches
    .filter((m) => m.homeScore === null)
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.time ?? '').localeCompare(b.time ?? ''));

  const meta = { source: SOURCE_NAME };
  let changed = false;
  changed = writeIfChanged('standings.json', { ...meta, sourceUrl: SOURCE_URL, lastUpdated: null, rows: standings }) || changed;
  changed = writeIfChanged('results.json', { ...meta, sourceUrl: `${BASE_URL}display_schedule.php?league_id=${LEAGUE_ID}`, lastUpdated: null, matches: results }) || changed;
  changed = writeIfChanged('fixtures.json', { ...meta, sourceUrl: `${BASE_URL}display_schedule.php?league_id=${LEAGUE_ID}`, lastUpdated: null, matches: fixtures }) || changed;

  console.log(changed ? 'Done: data changed.' : 'Done: no change.');
}

// Run only when called directly (not when imported by a test).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(`::error title=ΕΠΣ scraper: σφάλμα::${err.message}`);
    console.error('Τα υπάρχοντα αρχεία δεν άλλαξαν.');
    process.exit(1);
  });
}
