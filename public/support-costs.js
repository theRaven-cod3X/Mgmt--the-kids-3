// The only public expense fields. Prices are monthly EUR cents including tax.
// null = pending verification. Use zero only for an item verified as free or included.
// The AI ceiling comes from the live purse, never an estimated second invoice.
export const COST_KEYS = Object.freeze(['hostingerKvm', 'gameoflife.digital', 'malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'forumMail', 'vpsBackups']);

/** @param {unknown} value @param {readonly string[]} keys @returns {value is Record<string, unknown>} */
function exact(value, keys) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

/** Project only the approved numbers. Reject notes, identifiers and partial or impossible dates.
 * @param {unknown} data @param {Date} [now] */
export function monthlyCosts(data, now = new Date()) {
  const invalid = new Error('Review the monthly cost items, EUR cents and verification date.');
  if (!exact(data, ['lastVerified', 'monthlyEurCents'])) throw invalid;
  const { lastVerified: date, monthlyEurCents: prices } = data;
  if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      date > now.toISOString().slice(0, 10))) throw invalid;
  if (!exact(prices, COST_KEYS)) throw invalid;
  /** @type {Record<string, number | null>} */
  const monthlyEurCents = {};
  for (const key of COST_KEYS) {
    const cents = prices[key];
    if (cents !== null && (!date || typeof cents !== 'number' || !Number.isSafeInteger(cents) || cents < 0 ||
        cents > Number.MAX_SAFE_INTEGER / COST_KEYS.length)) throw invalid;
    monthlyEurCents[key] = cents;
  }
  return Object.freeze({ lastVerified: date, monthlyEurCents: Object.freeze(monthlyEurCents) });
}

/** The owner's monthly total of gifts received, entered by hand after checking the
 * bank and the public wallets. Only a month and a whole number of EUR cents.
 * Both null until the first month has been counted.
 * @param {unknown} data @param {Date} [now] */
export function giftsCounted(data, now = new Date()) {
  const invalid = new Error('Review the counted month and the EUR cents of gifts received.');
  if (!exact(data, ['month', 'eurCents'])) throw invalid;
  const { month, eurCents } = data;
  if (month === null && eurCents === null) return Object.freeze({ month: null, eurCents: null });
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > now.toISOString().slice(0, 7) ||
      typeof eurCents !== 'number' || !Number.isSafeInteger(eurCents) || eurCents < 0) throw invalid;
  return Object.freeze({ month, eurCents });
}
