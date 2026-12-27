// The balance game of Balanced Family (family.js). Three seats: 0 and 1 are the parents at the two ends of the seesaw,
// 2 is the child, pet or robot in the middle. In the machine group the ends are a person and an AI, and the wishes are
// what a person, an AI and a machine may fairly ask of each other. Hearts move, they are never made or lost. Every heart carries a wish: a small
// request to the one who receives it. Doing a wish takes a heart, so an empty seat waits until somebody gives it one.
// A round is won when the parents hold the same number of hearts, everyone has one, and no wish is waiting.
// No names, dates or player records.
/** @typedef {'child' | 'pet' | 'machine'} Companion */
export const COMPANIONS = /** @type {const} */ (['child', 'pet', 'machine']);
/** @typedef {'car' | 'dinner' | 'walk' | 'tidy' | 'story' | 'play' | 'ball' | 'paw' | 'throw' | 'ears' | 'charge' | 'teach' | 'carry' | 'check' | 'ask' | 'explain' | 'back'} Kind */
/** `from` asks, `to` does it. @typedef {{ from: number, to: number, kind: Kind }} Wish */
/** @typedef {{ companion: Companion, level: number, hearts: number[], wishes: Wish[], moves: number }} Round */
/** The next step Pip would take: a wish to do (its place in the list), or a heart to give. @typedef {{ wish: number } | { from: number, to: number }} Step */

/** How each round starts. The second is the first real knot: the child has a wish to do and no heart left.
 * @type {{ hearts: number[], wishes: [number, number][] }[]} */
const STARTS = [
  { hearts: [2, 1, 0], wishes: [] },
  { hearts: [1, 2, 0], wishes: [[0, 2]] },
  { hearts: [0, 1, 3], wishes: [[2, 0]] },
  { hearts: [4, 0, 1], wishes: [[2, 1]] },
  { hearts: [0, 0, 5], wishes: [[2, 0], [2, 1]] },
  { hearts: [5, 1, 0], wishes: [[0, 2], [1, 2]] },
];
export const ROUNDS = STARTS.length;

/** What one seat may wish from another. `back` asks for a heart in return. @param {Companion} companion @param {number} from @param {number} to @returns {Kind[]} */
export function wishesFor(companion, from, to) {
  if (companion === 'machine') return from === 2 ? ['charge', 'teach', 'back'] : to === 2 ? ['carry', 'check', 'back'] : ['ask', 'explain', 'back'];
  if (from === 2) return companion === 'pet' ? ['throw', 'ears', 'back'] : ['story', 'play', 'back'];
  if (to === 2) return companion === 'pet' ? ['ball', 'paw', 'back'] : ['car', 'dinner', 'back'];
  return ['walk', 'tidy', 'back'];
}

/** @param {Companion} [companion] @param {number} [level] @returns {Round} */
export function newRound(companion = 'child', level = 0) {
  if (!COMPANIONS.includes(companion)) throw new RangeError('Choose a child, a pet or a machine.');
  const start = STARTS[level];
  if (!start) throw new RangeError('No such round.');
  const wishes = start.wishes.map(([from, to], i) => ({ from, to, kind: wishesFor(companion, from, to)[i % 2] }));
  return { companion, level, hearts: [...start.hearts], wishes, moves: 0 };
}

/** The place of the wish for a heart back that a gift would answer, or -1. @param {Round} round @param {number} from @param {number} to */
export const answers = (round, from, to) => round.wishes.findIndex((wish) => wish.kind === 'back' && wish.to === from && wish.from === to);

/** A heart goes over with a wish. A heart that was asked back answers that wish and carries no new one.
 * @param {Round} round @param {number} from @param {number} to @param {Kind} kind @returns {Round} */
export function giveHeart(round, from, to, kind) {
  if (from === to || ![0, 1, 2].includes(from) || ![0, 1, 2].includes(to)) throw new RangeError('Choose two different seats.');
  if (!round.hearts[from]) throw new RangeError('This seat has no heart to give.');
  if (!wishesFor(round.companion, from, to).includes(kind)) throw new RangeError('Choose one of the wishes.');
  const asked = answers(round, from, to);
  return {
    ...round,
    hearts: round.hearts.map((count, i) => count - Number(i === from) + Number(i === to)),
    wishes: asked < 0 ? [...round.wishes, { from, to, kind }] : round.wishes.filter((_, i) => i !== asked),
    moves: round.moves + 1,
  };
}

/** @param {Round} round @param {number} place @returns {Round} */
export function doWish(round, place) {
  const wish = round.wishes[place];
  if (!wish) throw new RangeError('No such wish.');
  if (!round.hearts[wish.to]) throw new RangeError('This seat needs a heart first.');
  if (wish.kind === 'back') return giveHeart(round, wish.to, wish.from, 'back');
  return { ...round, wishes: round.wishes.filter((_, i) => i !== place), moves: round.moves + 1 };
}

/** `lean` is above 0 when the seesaw leans to the first parent, below 0 when it leans to the second.
 * @param {Round} round @returns {{ lean: number, balanced: boolean, next: Step | null }} */
export function balance({ hearts, wishes }) {
  const lean = hearts[0] - hearts[1];
  if (!lean && !wishes.length && hearts.every(Boolean)) return { lean, balanced: true, next: null };
  const wish = wishes.findIndex((one) => hearts[one.to]);
  if (wish >= 0) return { lean, balanced: false, next: { wish } };
  const richer = lean >= 0 ? 0 : 1;
  if (!hearts[2]) return { lean, balanced: false, next: { from: richer, to: 2 } };
  const empty = hearts.indexOf(0);
  if (empty >= 0) return { lean, balanced: false, next: { from: hearts[2] > hearts[1 - empty] ? 2 : 1 - empty, to: empty } };
  return { lean, balanced: false, next: { from: richer, to: Math.abs(lean) > 1 ? 1 - richer : 2 } };
}
