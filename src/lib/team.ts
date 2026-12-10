// Helpers for matching our team name in the league data.
// The league writes it as "ΑΣΤΕΡΑΣ ΝΕΩΝ ΣΙΛΑΤΩΝ 2026"; we match loosely.

/** Lowercase, strip Greek accents and digits, collapse spaces. */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const OUR_TEAM = normalizeName('ΑΣΤΕΡΑΣ ΝΕΩΝ ΣΙΛΑΤΩΝ');

export function isOurTeam(name: string): boolean {
  return normalizeName(name).startsWith(OUR_TEAM);
}

/** CSS classes for a team name in a result line: "win" for the winner, "ours-name" for our club. */
export function teamClass(name: string, won: boolean): string {
  return [won ? 'win' : '', isOurTeam(name) ? 'ours-name' : ''].filter(Boolean).join(' ');
}

/** Team name for display, without the league's trailing year (e.g. "ΑΣΤΕΡΑΣ ΝΕΩΝ ΣΙΛΑΤΩΝ 2026"). */
export function displayTeam(name: string): string {
  return name.replace(/\s+(19|20)\d{2}$/, '').trim();
}
