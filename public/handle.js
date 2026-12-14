// The made-up name a player carries on the world leaderboard.
// It is worked out from the player's random tag, so the board never shows a nickname or the tag itself.
export const FIRST = ['Brave', 'Sleepy', 'Golden', 'Curious', 'Lucky', 'Mighty', 'Tiny', 'Wise', 'Salty', 'Sunny', 'Stormy', 'Gentle', 'Cheeky', 'Marble', 'Olive', 'Starry'];
export const SECOND = ['Owl', 'Dolphin', 'Sphinx', 'Cyclops', 'Pegasus', 'Satyr', 'Titan', 'Nymph', 'Centaur', 'Phoenix', 'Tortoise', 'Hydra', 'Griffin', 'Minotaur', 'Siren', 'Argonaut'];
export const TAG = /^[0-9a-f]{16}$/;

/** @param {string} tag @returns {string} */
export function handleFor(tag) {
  if (!TAG.test(tag)) return 'Mystery Guest';
  // Mix the whole tag so the name gives nothing of the tag away.
  let h = 2166136261;
  for (let i = 0; i < tag.length; i++) h = Math.imul(h ^ tag.charCodeAt(i), 16777619) >>> 0;
  return `${FIRST[h & 15]} ${SECOND[(h >>> 4) & 15]} ${String((h >>> 8) % 100).padStart(2, '0')}`;
}
