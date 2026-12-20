// DAO membership is independent of a wallet preview, the game jury and
// Pip's testnet grant. The caller owns a single open, reviewed operation.
import { api } from './api.js';
import { SITE_URL } from './config.js';
import { isCosmosAddress } from './bech32.js';
import { daoMessage, DAO_CHALLENGE_MS } from './dao-words.js';
import { signMessage } from './wallet.js';

// Keep consent and wallet messages legible in animal mode as well.
export const MEMBERSHIP_WORDS = {
  days: 'Membership days',
  playDays: 'Days with shared wallet games (UTC)',
  progress: 'Progress only. This does not grant a vote.',
  review: 'Review DAO membership',
  joining: 'Joining publishes your wallet address, public key, display name and join date.',
  account: 'Linking this wallet to your account is separate from sharing a game.',
  generated: 'Use a generated name',
  public: 'Use my public nickname',
  check: 'Check the public listing',
  listed: 'This wallet is on the public list as {name}.',
  absent: 'This wallet is not on the public list.',
  leaving: 'Leaving removes the listing and the wallet links to accounts and shared games. Blockchain history remains public.',
  local: 'Membership is listed on the game server. Blockchain updates are off.',
  unavailable: 'We could not check where membership will be published. Try again later.',
  login: 'Sign in before joining the DAO.',
  unsigned: 'No signed request was sent.',
  unknown: 'We could not confirm the change. Check the public listing before trying again.',
  confirm: 'Review the public details before you sign. Signing moves no funds.',
  lookup: 'View membership without linking a wallet to this player.',
  use: 'Use this membership',
  link: 'Signing links this wallet to your signed-in account and replaces the public display name with your choice below.',
  replace: 'Signing replaces the public display name with your choice below.',
  update: 'Update membership',
  lookupFailed: 'We could not check the public list. Try again later.',
  conflict: 'This account already has a different wallet. Leave the DAO with that wallet first.',
};

/** A missing publication destination must never read as server-only.
 * @param {import('./api.js').ChainStatus} chain */
export function publicationTarget(chain) {
  if (chain.enabled === false || (chain.enabled === true && chain.contract === null)) return 'server';
  if (chain.enabled !== true || typeof chain.chainId !== 'string' || !/^[a-zA-Z0-9._-]{1,64}$/.test(chain.chainId) ||
      typeof chain.contract !== 'string' || !chain.contract.trim()) return null;
  return { chainId: chain.chainId, contract: chain.contract };
}

/** @typedef {import('./api.js').DaoProfile} DaoProfile */
/** @typedef {import('./api.js').DaoChallenge} Challenge */
/** @typedef {{ action:'join'|'leave', provider: string, address: string, session?: string | null, name: string, nameToken: string }} Decision */
/** @typedef {Pick<typeof api, 'daoChallenge'|'daoJoin'|'daoLeave'>} Service */
/** @typedef {{ state: 'confirmed', profile: DaoProfile | null } | { state: 'cancelled'|'not-sent'|'sign-in'|'conflict'|'unconfirmed' }} Outcome */

/** Rebuild the original five-minute message locally. Never sign arbitrary
 * server text, even when the wallet can verify its own address.
 * @param {Decision} decision @param {Challenge} challenge @param {number} now */
export function expectedChallenge(decision, challenge, now) {
  const { address, action, name } = decision;
  const { nonce, message, expiresAt } = challenge;
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires) || !Number.isFinite(now) || expires <= now ||
      expires > now + DAO_CHALLENGE_MS + 30_000 || new Date(expires).toISOString() !== expiresAt ||
      !/^[0-9a-f]{32}$/.test(nonce) || !isCosmosAddress(address) ||
      (action !== 'join' && action !== 'leave') || (action === 'leave' && name) ||
      /[\r\n]/.test(name)) return false;
  return message === daoMessage({ address, action, name, nonce, uri: new URL(SITE_URL).origin + '/',
    issuedAt: new Date(expires - DAO_CHALLENGE_MS).toISOString(), expiresAt });
}

/** Closing the review, changing players or withdrawing a choice stops the
 * next step. A lost reply to a signed write leaves the outcome unknown.
 * @param {Decision} decision @param {() => boolean} current
 * @param {Service} [service] @param {typeof signMessage} [sign]
 * @param {() => void} [onSend] @returns {Promise<Outcome>} */
export async function membershipRequest(decision, current, service = api, sign = signMessage, onSend = () => {}) {
  const { address, action, provider, name, nameToken, session } = decision;
  if (!current()) return { state: 'cancelled' };
  let sent = false;
  try {
    if (!isCosmosAddress(address) || (action === 'leave' && (name || nameToken)) ||
        !!name !== !!nameToken || !['join', 'leave'].includes(action)) return { state: 'not-sent' };
    const challenge = await service.daoChallenge(address, action, name, nameToken, session);
    if (!current()) return { state: 'cancelled' };
    if (!expectedChallenge(decision, challenge, Date.now())) return { state: 'not-sent' };
    const { publicKey, signature } = await sign(provider, address, challenge.message);
    if (!current()) return { state: 'cancelled' };
    if (!expectedChallenge(decision, challenge, Date.now()) ||
        typeof publicKey !== 'string' || typeof signature !== 'string' || !publicKey || !signature ||
        publicKey.length > 200 || signature.length > 200) return { state: 'not-sent' };
    const signed = { nonce: challenge.nonce, publicKey, signature };
    sent = true;
    onSend();
    const profile = action === 'join' ? await service.daoJoin(address, signed, session)
      : await service.daoLeave(address, signed, session);
    if (!current()) return { state: 'cancelled' };
    if (action === 'leave' ? profile !== null : !profile || profile.address !== address ||
        (profile.name !== null && profile.name !== name)) return { state: 'unconfirmed' };
    return { state: 'confirmed', profile };
  } catch (error) {
    if (!current()) return { state: 'cancelled' };
    const status = /** @type {import('./api.js').ApiError} */ (error)?.status;
    if (action === 'join' && status === 401) return { state: 'sign-in' };
    if (sent && action === 'join' && status === 409) return { state: 'conflict' };
    return { state: sent ? 'unconfirmed' : 'not-sent' };
  }
}
