// The public view never receives the office, its private summaries or a call log.
import { MONTHLY_CAP_USD, NANO, VOICE_CAP_USD } from './office.js';
import { readGiftsCounted, readMonthlyCosts } from './running-costs.js';

const costs = readMonthlyCosts(), gifts = readGiftsCounted();

/** The purse already subtracts money held by unfinished calls and applies the
 * combined cap. Only a broad range may be public, never individual changes.
 * @param {Pick<ReturnType<import('./office.js').Office['purse']['status']>, 'month' | 'cap' | 'left' | 'dayLeft'>} voice
 * @param {boolean} configured @param {boolean} dayOpen */
export function lovePool({ month, cap, left, dayLeft }, configured, dayOpen) {
  const state = !configured || !cap ? 'offline' : !left ? 'month' : !dayOpen || !dayLeft ? 'day' : 'open';
  return {
    month, state,
    voiceUsd: cap / NANO, maxVoiceUsd: VOICE_CAP_USD, maxTotalUsd: MONTHLY_CAP_USD,
    quarter: state === 'offline' ? null : Math.ceil(4 * left / cap),
    costs, gifts,
  };
}
