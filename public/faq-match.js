// The free, local look-alike check shared by Pip's two sets of prepared questions (pip-chat.js for the game,
// pip-kids.js for children). Nothing here can reach a model, a server or a database.

/** @param {string} line */
export const clean = line => line.normalize('NFKC').replace(/\p{C}/gu, ' ').toLowerCase().trim().replace(/['’]/gu, '')
  .replace(/^[¿¡]+|[;?!？！.。؟]+$/gu, '').trim().replace(/\s+/gu, ' ');

const FILLER = new Set(('a an and are about can could do does for how i im in is it me my of on or please pip the ' +
  'tell to what whats where who whos why you your yours would').split(' '));
/** @param {string} line */
export const words = line => new Set(clean(line).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ')
  .filter(w => w && !FILLER.has(w)).map(w => w.length > 3 ? w.replace(/s$/u, '') : w));

export const SIMILAR_WORDS_MAX = 6;
export const SIMILAR_SCORE_MIN = 0.75;

/** The IDs of the reviewed questions that share words with this one, best first.
 * @param {Set<string>} mine @param {[Set<string>, string][]} shapes @returns {[string, number][]} */
export function ranked(mine, shapes) {
  /** @type {Map<string, number>} */
  const best = new Map();
  for (const [set, id] of shapes) {
    let shared = 0;
    for (const w of mine) if (set.has(w)) shared++;
    const score = shared / (mine.size + set.size - shared);
    if (score > (best.get(id) ?? 0)) best.set(id, score);
  }
  return [...best].sort((a, b) => b[1] - a[1]);
}

/** The one reviewed question that is close enough, else undefined. Every extra word lowers the score, so a longer
 * message with a second topic, a personal detail or a plea for help never matches.
 * @param {string} text @param {[Set<string>, string][]} shapes @returns {string | undefined} */
export function closest(text, shapes) {
  if (typeof text !== 'string' || text.length > 120) return;
  const mine = words(text);
  // "Help" alone may be a plea rather than an offer, so it never matches by itself.
  if (!mine.size || mine.size > SIMILAR_WORDS_MAX || (mine.size === 1 && mine.has('help'))) return;
  const [first, second] = ranked(mine, shapes);
  if (!first || first[1] < SIMILAR_SCORE_MIN || (second && second[1] >= first[1])) return;
  return first[0];
}
