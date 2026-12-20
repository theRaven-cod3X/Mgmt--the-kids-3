// A private progress display, never a voting credential. Read a single
// newest-first page by player tag. No new history survives game deletion.
import { RULES } from '../public/governance.js';
import { TAG } from '../public/handle.js';
import { isAdult } from '../public/gate.js';
import { validGameProof } from './dao.js';

/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').Account} Account */
const PAGE = 64;

/** Only the full UTC timestamps from the store, never a public date.
 * @param {string} value */
function instant(value) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value ? ms : null;
}

/** @param {Store} store @param {Account} owner @param {number} joined @param {number} now */
async function sharedDays(store, owner, joined, now) {
  if (!owner.userId || !TAG.test(owner.tag)) return null;
  const rows = await store.gamesOf(owner.tag, PAGE + 1);
  const days = new Set();
  // Never present a lower bound as an exact count when there may be older
  // qualifying games. Reaching the capped target is sufficient either way.
  let unknown = rows.length > PAGE && (instant(rows[PAGE].createdAt) ?? joined) >= joined;
  for (const g of rows) {
    if (g.tag !== owner.tag || g.wallet !== owner.wallet || (g.userId && g.userId !== owner.userId)) continue;
    const shared = instant(g.createdAt);
    if (shared === null || shared > now) { unknown = true; continue; }
    if (shared < joined) continue;
    // The adult Share transaction checks the player's number, tag and wallet
    // together. Legacy rows without its marker cannot establish a play day.
    if (g.profileVersion !== 1 || g.userId !== owner.userId || g.crypto !== true ||
        (g.ageGroup !== null && !isAdult({ gate: 'ok', ageGroup: g.ageGroup })) || !validGameProof(g)) {
      unknown = true;
      continue;
    }
    days.add(g.createdAt.slice(0, 10));
    if (days.size >= RULES.maturityPlayDays) return RULES.maturityPlayDays;
  }
  return unknown ? null : days.size;
}

/** The caller has already matched the account's signed wallet to the drawer.
 * Recheck after the read so a logout, unlink or rejoin cancels this snapshot.
 * @param {Store} store @param {Account} owner @param {number} now
 * @param {() => Promise<Account | undefined>} current */
export async function membershipProgress(store, owner, now, current) {
  const { wallet } = owner;
  if (!wallet) return null;
  const profile = await store.getProfile(wallet);
  if (profile?.address !== wallet || !profile.publicKey) return null;
  const joined = instant(profile.joinedAt);
  if (joined === null || joined > now) return null;
  const days = Math.min(RULES.maturityDays, Math.floor((now - joined) / 86_400_000));
  const playDays = await sharedDays(store, owner, joined, now);
  const [account, latest] = await Promise.all([current(), store.getProfile(wallet)]);
  if (account?.id !== owner.id || account.tag !== owner.tag || account.userId !== owner.userId ||
      account.wallet !== wallet || latest?.address !== wallet || latest.joinedAt !== profile.joinedAt ||
      latest.publicKey !== profile.publicKey) return null;
  return { days, playDays };
}
