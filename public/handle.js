// The made-up name a player carries on the world leaderboard.
// It is worked out from the player's random tag, so the board never shows a nickname or the tag itself.
export const FIRST = ['Brave', 'Sleepy', 'Golden', 'Curious', 'Lucky', 'Mighty', 'Tiny', 'Wise', 'Salty', 'Sunny', 'Stormy', 'Gentle', 'Cheeky', 'Marble', 'Olive', 'Starry'];
export const SECOND = ['Owl', 'Dolphin', 'Sphinx', 'Cyclops', 'Pegasus', 'Satyr', 'Titan', 'Nymph', 'Centaur', 'Phoenix', 'Tortoise', 'Hydra', 'Griffin', 'Minotaur', 'Siren', 'Argonaut'];
export const TAG = /^[0-9a-f]{16}$/;

/** @param {string} tag @returns {string} */
export function handleFor(tag) {
  if (typeof tag !== 'string' || !TAG.test(tag)) return 'Mystery Guest';
  // Mix the whole tag so the name gives nothing of the tag away.
  let h = 2166136261;
  for (let i = 0; i < tag.length; i++) h = Math.imul(h ^ tag.charCodeAt(i), 16777619) >>> 0;
  return `${FIRST[h & 15]} ${SECOND[(h >>> 4) & 15]} ${String((h >>> 8) % 100).padStart(2, '0')}`;
}

/** @param {unknown} value @returns {string | null} */
export const safePlayerNumber = value => typeof value === 'string' && /^\d{1,6}_\d{6}$/.test(value) ? value : null;

/** Keep the consent preview and the scoreboard in sync. The caller supplies only
 * an approved, visible nickname or null when the player prefers a generated alias.
 * @param {string} tag @param {unknown} userId @param {string | null} nickname */
export function leaderboardHandle(tag, userId, nickname) {
  const name = nickname || handleFor(tag);
  const number = safePlayerNumber(userId);
  return number ? name.replace(/\s+\d+$/, '').replace(/\s+/g, '') + '_' + number : name;
}
