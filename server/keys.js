// The keys made from ACCOUNT_SECRET, one for each purpose, so that the secret can be replaced.
//
// A secret is written in one of two ways:
//   - plain, 32 characters or more: the first secret of an installation. Every purpose uses the text itself, as
//     the game always did, so nothing stored with it changes.
//   - "v2:" and 32 characters or more: a replacement. Each purpose gets its own key, worked out from the secret
//     (HKDF-SHA-256), so one purpose's key says nothing about another's.
//
// Replacing it: the new secret becomes the current one and the one before it is kept beside it (several, newest
// first). Account hashes made with an earlier secret are found once more at the player's next sign-in and written
// again with the new one. Short-lived signatures (a bot-check verdict, a gallery page, a share ticket) are accepted
// from an earlier secret until they run out. The earlier secret is taken away once every player who should keep
// their account has signed in.
//
// Two purposes cannot be written again piece by piece, because what they key is held elsewhere: the numbers the
// forum and the wiki know a player by, and the members' chamber. They keep the oldest secret in the list, or their
// own lasting key, which must be set before the old secret is taken away.
//
// createServer takes these as options (accountSecretsBefore, forumIdSecret, chamberSecret). The settings in
// /etc/game/game.env that would carry them on the live server are not read yet: they belong with the deploy
// scripts and their guide, and are proposed there.
import { hkdfSync } from 'node:crypto';

/** @typedef {'accounts' | 'verdicts' | 'gallery' | 'tickets' | 'forum' | 'chamber'} Purpose */
/** @typedef {{ text: string, derived: boolean }} Secret */

/** @param {unknown} text @returns {Secret | null} null when it is too short to last */
export function readSecret(text) {
  if (typeof text !== 'string') return null;
  const derived = text.startsWith('v2:');
  return (derived ? text.length - 3 : text.length) >= 32 ? { text, derived } : null;
}

/** @param {Secret} secret @param {Purpose} purpose @returns {string} */
export const keyFor = (secret, purpose) => (secret.derived
  ? Buffer.from(hkdfSync('sha256', secret.text.slice(3), '', 'pip/account-secret/v2/' + purpose, 32)).toString('hex')
  : secret.text);

/**
 * @param {{ current: string, earlier?: string[], forum?: string, chamber?: string }} secrets
 * @returns {{ key: (purpose: Purpose) => string, earlier: (purpose: Purpose) => string[], replacing: boolean, unpinned: Purpose[] }}
 */
export function keyRing({ current, earlier = [], forum = '', chamber = '' }) {
  const now = readSecret(current);
  if (!now) throw new Error('The account secret needs at least 32 characters (after "v2:" for a replacement).');
  const before = earlier.map((text) => {
    const secret = readSecret(text);
    if (!secret) throw new Error('Every earlier account secret needs at least 32 characters.');
    if (secret.text === now.text) throw new Error('An earlier account secret repeats the current one: put the earlier secret there, or leave it empty.');
    return secret;
  });
  /** @type {Record<string, string>} */
  const pinned = { forum, chamber };
  for (const [purpose, text] of Object.entries(pinned)) if (text && text.length < 32) throw new Error(`The lasting key for the ${purpose} needs at least 32 characters.`);
  const oldest = before.at(-1) ?? now;
  return {
    key: (purpose) => (purpose === 'forum' || purpose === 'chamber' ? pinned[purpose] || keyFor(oldest, purpose) : keyFor(now, purpose)),
    earlier: (purpose) => (purpose === 'forum' || purpose === 'chamber' ? [] : before.map((secret) => keyFor(secret, purpose)).filter((key, i, all) => key !== keyFor(now, purpose) && all.indexOf(key) === i)),
    replacing: before.length > 0,
    // Purposes that still lean on an old secret: taking the earlier secret away now would change what they key.
    unpinned: before.length ? /** @type {Purpose[]} */ (['forum', 'chamber']).filter((purpose) => !pinned[purpose]) : [],
  };
}
