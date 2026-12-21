// Private totals for an unlocked adult: computed on this device, with no
// identities, drawings or network lookup. A duel belongs to two people.

/** @typedef {{ games: number, wins: number, generations: number, badges: Record<string, number> }} Totals */

/** Older boards can contribute a score even if they have no measured facts.
 * @param {readonly { versus?: unknown, right?: unknown, generations?: unknown, worldFacts?: { generations?: number, badges?: string[] } | null }[]} history
 * @param {(facts: unknown) => boolean} isFacts @returns {Totals} */
export function deviceTotals(history, isFacts) {
  let games = 0, wins = 0, generations = 0;
  /** @type {Record<string, number>} */
  const badges = {};
  for (const game of history.slice(0, 50)) {
    const g = game.generations;
    if (game.versus || typeof game.right !== 'boolean' || typeof g !== 'number' || !Number.isSafeInteger(g) || g < 0 || g > 132) continue;
    games++;
    if (game.right) wins++;
    generations += g;
    const facts = game.worldFacts;
    if (!facts || !isFacts(facts) || facts.generations !== g) continue;
    for (const badge of new Set(facts.badges)) badges[badge] = (badges[badge] || 0) + 1;
  }
  return { games, wins, generations, badges };
}
