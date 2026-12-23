// An adult desk can display fewer fields than the role is allowed to read.
// The server checks the current role on every call, including the two totals.
const titles = Object.freeze({
  owner: 'Owner', viewer: 'Viewer', funder: 'Funder', member: 'Member',
});

/** @param {unknown} role */
export function officeView(role) {
  if (typeof role !== 'string' || !Object.hasOwn(titles, role)) return null;
  return {
    title: titles[/** @type {keyof titles} */ (role)],
    summary: role === 'owner' || role === 'viewer',
    spending: role === 'owner' || role === 'funder',
    directory: role === 'owner',
    contracts: role === 'owner' || role === 'viewer',
  };
}

/** A small group is withheld. Keep zero visibly distinct from that state.
 * @param {Record<string, unknown>} data */
export function officeCounts(data) {
  const { games, members } = data;
  if (Object.keys(data).length !== 2 || typeof games !== 'number' || !Number.isSafeInteger(games) || games < 0 ||
      (members !== null && (typeof members !== 'number' || !Number.isSafeInteger(members) || members < 0))) {
    throw Error('Could not confirm the two counts.');
  }
  return { games: games.toLocaleString('en'), members: members === null ? 'Small group' : members.toLocaleString('en') };
}

/** Dukáty from micro-dukáty (udukat), exact: no floating point.
 * @param {string | null} micro udukat as a whole-number string @returns {string} */
export function dkt(micro) {
  if (micro === null || !/^\d+$/.test(micro)) return '—';
  const whole = micro.length > 6 ? micro.slice(0, -6) : '0';
  const frac = micro.padStart(7, '0').slice(-6).replace(/0+$/, '');
  return BigInt(whole).toLocaleString('en') + (frac ? '.' + frac : '') + ' DUKT';
}

/** The trial reports whole years, rounded down. Unknown data does not establish a zero balance.
 * @param {{ reserve: string | null, yearlyNeed: string | null, runwayYears: number | null }} rewards */
export function reserveCoverage({ reserve, yearlyNeed, runwayYears }) {
  if (yearlyNeed === '0') return 'No annual pay due at the current rate';
  if (yearlyNeed === null || reserve === null || runwayYears === null) return 'Unknown';
  if (reserve === '0') return 'Reserve empty';
  if (runwayYears === 0) return 'Less than one year';
  return runwayYears === 1 ? '1 full year' : runwayYears.toLocaleString('en') + ' full years';
}

/** @param {{ endorsements: number | null, endorsementsNeeded: number | null }} proposal */
export function endorsementCount({ endorsements, endorsementsNeeded }) {
  if (endorsements === null && endorsementsNeeded === null) return 'Unknown';
  return (endorsements ?? '—') + ' / ' + (endorsementsNeeded ?? '—');
}

/** How long a review may wait before the server erases it unseen (WAITING_DAYS in server/book-reviews.js; a test compares them). */
export const REVIEW_WAITS = 90;
/** The day a waiting review is erased if the owner decides nothing. A hidden one waits again from the day it was hidden.
 * @param {{ at: string, decidedAt: string | null }} review @returns {string} YYYY-MM-DD */
export const reviewErased = ({ at, decidedAt }) => new Date(Date.parse(decidedAt || at) + REVIEW_WAITS * 86_400_000).toISOString().slice(0, 10);
