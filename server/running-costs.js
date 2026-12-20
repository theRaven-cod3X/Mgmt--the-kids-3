import { readFileSync } from 'node:fs';
import { COST_KEYS, giftsCounted, monthlyCosts } from '../public/support-costs.js';

// Keep a bad price list from breaking the game or surfacing raw configuration.
export function readMonthlyCosts() {
  try {
    return monthlyCosts(JSON.parse(readFileSync(new URL('./running-costs.json', import.meta.url), 'utf8')));
  } catch {
    return monthlyCosts({ lastVerified: null, monthlyEurCents: Object.fromEntries(COST_KEYS.map(key => [key, null])) });
  }
}

// The same for the hand-counted gifts. A bad file shows "not counted yet".
export function readGiftsCounted() {
  try {
    return giftsCounted(JSON.parse(readFileSync(new URL('./gifts-received.json', import.meta.url), 'utf8')));
  } catch {
    return giftsCounted({ month: null, eurCents: null });
  }
}
