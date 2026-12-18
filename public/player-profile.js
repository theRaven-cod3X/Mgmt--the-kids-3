// Device-only decisions for an unlocked adult. Neither a provider nor connecting
// a wallet grants permission to attach details to shared games.
import { isAdult, reusableSession } from './gate.js';
import { isCosmosAddress } from './bech32.js';
import { isFacts } from './traits.js';

/** @typedef {import('./store.js').Player} Player */

/** The old picker allowed conflicting choices. Ambiguity always means a generated ID.
 * @param {Player} player */
export function profileKinds(player) {
  const kinds = player.profileTypes == null ? [player.profileType] : Array.isArray(player.profileTypes) ? player.profileTypes : [];
  if (kinds.some(k => k !== 'public' && k !== 'anonymous' && k !== 'crypto')) return ['anonymous'];
  return [kinds.includes('public') && !kinds.includes('anonymous') ? 'public' : 'anonymous',
    ...(kinds.includes('crypto') ? ['crypto'] : [])];
}

/** @param {Player} player @param {boolean} named @param {boolean} linked */
export function disclosure(player, named, linked) {
  const kind = named ? 'public' : 'anonymous';
  player.profileType = kind;
  player.profileTypes = linked ? [kind, 'crypto'] : [kind];
  player.linkWallet = linked;
}

/** A typed address is not proof. The server independently checks DAO ownership.
 * @param {Player} p */
export function canLinkWallet(p) {
  return reusableSession(p) && p.cryptoReady === true && !p.walletCustom &&
    !!p.wallet && isCosmosAddress(p.wallet) && p.dao?.address === p.wallet;
}

/** @param {Player} p */
export function revokeSharing(p) {
  p.share = false;
  p.shareValue = false;
  p.nameToken = null;
  disclosure(p, false, false);
}

/** @param {Player} p */
export function endSession(p) {
  revokeSharing(p);
  p.session = p.sessionUntil = p.signedInWith = null;
}

/** A different account must use a separate local player. Never move a saved
 * game's delete permission, wallet consent or private answers to another login.
 * @param {Player} p @param {import('./api.js').SignIn} login
 * @param {NonNullable<Player['signedInWith']>} provider */
export function bindAccount(p, login, provider) {
  if (!isAdult(p) || !p.pin || p.session || (p.userId && (p.userId !== login.userId || p.tag !== login.tag))) return false;
  p.share = p.linkWallet = false;
  Object.assign(p, { session: login.session, sessionUntil: login.expiresAt, tag: login.tag, userId: login.userId, signedInWith: provider });
  return true;
}

/** Private summary of the saved local history, including offline play, without
 * identities, drawings or a network lookup. A duel belongs to two people.
 * Older boards can contribute a score even if they have no measured facts.
 * @param {import('./store.js').GameRecord[]} history */
export function deviceTotals(history) {
  let games = 0, wins = 0, generations = 0;
  /** @type {Record<string, number>} */
  const badges = {};
  for (const game of history.slice(0, 50)) {
    if (game.versus || typeof game.right !== 'boolean' || !Number.isSafeInteger(game.generations) || game.generations < 0 || game.generations > 132) continue;
    games++;
    if (game.right) wins++;
    generations += game.generations;
    const facts = game.worldFacts;
    if (!facts || !isFacts(facts) || facts.generations !== game.generations) continue;
    for (const badge of new Set(facts.badges)) badges[badge] = (badges[badge] || 0) + 1;
  }
  return { games, wins, generations, badges };
}
