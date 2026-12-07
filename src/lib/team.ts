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
