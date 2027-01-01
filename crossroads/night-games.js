// The rules of Family game night (game-night.js): six short games, the picture that everybody makes together, and how it
// is shared out. No clock, no points and no loser: a turn always lights its part of the picture. Nothing is kept or sent.

/** Who may sit at the table. Animals and never names. @type {readonly [string, string][]} */
export const CREW = [['🐯', 'Tiger'], ['🐰', 'Rabbit'], ['🐵', 'Monkey'], ['🐶', 'Dog'], ['🐷', 'Pig'], ['🐴', 'Horse']];
export const FEWEST = 2;

/** @typedef {'act' | 'copy' | 'odd' | 'count' | 'wake' | 'clap'} NightGame */
/** @type {Record<NightGame, { icon: string, name: string, ask: string }>} */
export const NIGHT_GAMES = {
  act: { icon: '🎭', name: 'Animal charades', ask: 'Only you may look. Play this animal without a word. The others guess.' },
  copy: { icon: '✨', name: 'Copy the stars', ask: 'Look at the stars for as long as you like. Then light the same squares.' },
  odd: { icon: '🔎', name: 'One is different', ask: 'Tap the one that is different.' },
  count: { icon: '🔢', name: 'How many stars?', ask: 'Count the stars, then tap the number.' },
  wake: { icon: '🌱', name: 'Wake the square', ask: 'A sleeping square wakes up when exactly three friends touch it. Corners count too. Which one wakes up?' },
  clap: { icon: '👏', name: 'Clap it back', ask: 'Big circle: clap. Small circle: tap your knees. Do it once, and then everybody does it together.' },
};
const KEYS = /** @type {NightGame[]} */ (Object.keys(NIGHT_GAMES));
export const ACTS = ['🐘', '🦀', '🐒', '🐢', '🦘', '🐍', '🦆', '🐇', '🦍', '🐸', '🐝', '🐧', '🦁', '🐟', '🐓', '🦉'];
export const PAIRS = [['🐥', '🐤'], ['🌲', '🎄'], ['🍎', '🍅'], ['🐸', '🐢'], ['😀', '😜'], ['⭐', '🌟'], ['🐭', '🐹'], ['🚗', '🚕'], ['🌻', '🌼'], ['🍋', '🍐']];

/** @template T @param {readonly T[]} list @param {() => number} [random] @returns {T[]} */
export function shuffled(list, random = Math.random) {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all;
}
/** Three games for tonight, others than the last three where that is possible. @param {readonly NightGame[]} [last] @param {() => number} [random] */
export function pickThree(last = [], random = Math.random) {
  const fresh = shuffled(KEYS.filter((key) => !last.includes(key)), random);
  return [...fresh, ...shuffled(last, random)].slice(0, 3);
}
/** Every pilot plays every game once, and the phone goes around. @param {number} players @param {readonly NightGame[]} games */
export const turnsFor = (players, games) => games.flatMap((game, round) => Array.from({ length: players }, (_, player) => ({ game, round, player })));

// ---------- the games ----------
/** Four squares of sixteen, never all in one row. @param {() => number} [random] */
export function starsToCopy(random = Math.random) {
  for (;;) {
    const some = shuffled(Array.from({ length: 16 }, (_, i) => i), random).slice(0, 4).sort((a, b) => a - b);
    if (new Set(some.map((at) => at >> 2)).size > 1) return some;
  }
}
/** Twelve pictures and the place of the different one. @param {() => number} [random] */
export function oddOne(random = Math.random) {
  const [same, other] = shuffled(PAIRS[Math.floor(random() * PAIRS.length)], random), place = Math.floor(random() * 12);
  return { place, pictures: Array.from({ length: 12 }, (_, i) => i === place ? other : same) };
}
/** Five to nine stars on a board of 24 places, and three numbers to choose from. @param {() => number} [random] */
export function starsToCount(random = Math.random) {
  const many = 5 + Math.floor(random() * 5), least = many - Math.floor(random() * 3);
  return { many, places: shuffled(Array.from({ length: 24 }, (_, i) => i), random).slice(0, many), answers: [least, least + 1, least + 2] };
}
/** The living friends of one square on a board of 4 by 4 without a way around its edge. @param {readonly number[]} cells @param {number} at */
export function friendsOf(cells, at) {
  let many = 0;
  for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) {
    const column = at % 4 + x, row = (at >> 2) + y;
    if ((x || y) && column >= 0 && column < 4 && row >= 0 && row < 4) many += cells[row * 4 + column];
  }
  return many;
}
/** A board with three marked sleeping squares, of which exactly one has three friends. @param {() => number} [random] */
export function squareToWake(random = Math.random) {
  for (;;) {
    const cells = Array.from({ length: 16 }, () => random() < .38 ? 1 : 0), asleep = shuffled(cells.flatMap((one, i) => one ? [] : [i]), random);
    const right = asleep.find((at) => friendsOf(cells, at) === 3), wrong = asleep.filter((at) => friendsOf(cells, at) !== 3 && friendsOf(cells, at) > 0).slice(0, 2);
    if (right !== undefined && wrong.length === 2) return { cells, right, marks: shuffled([right, ...wrong], random) };
  }
}
/** Six beats, big and small, both of them there. @param {() => number} [random] */
export function beatsToClap(random = Math.random) {
  for (;;) {
    const beats = Array.from({ length: 6 }, () => random() < .5);
    const big = beats.filter(Boolean).length;
    if (big > 1 && big < 5) return beats;
  }
}

// ---------- the picture ----------
/** @type {Record<string, string>} */
export const PAINT = { r: '#ff6b6b', w: '#fff6e6', b: '#5ed5ed', y: '#ffce63', g: '#5fce8f', p: '#b79bff', o: '#ff9d5c', n: '#a5613f', k: '#4f6fd6' };
export const WIDE = 14;
/** Tonight's pictures, 14 squares wide. A dot is the night sky. */
export const NIGHT_PICTURES = [
  ['..y.........y.', '......rr......', '.....rrrr...y.', '....rrrrrr....', '...rrrrrrrr...', '..rrrrrrrrrr..', '...wwwwwwww...', '...wyywwyyw...', '...wyywwyyw...', '...wwwnnwww...', '...wwwnnwww...', 'gggggggggggggg'],
  ['......rr....y.', '.y...rrrr.....', '.....wwww.....', '....wwbbww....', '....wwbbww..y.', '....wwwwww....', '...rwwwwwwr...', '..rrwwwwwwrr..', '..rr.wwww.rr..', '.....oooo.....', '......yy......', '...y..yy......'],
  ['...b..b.....y.', '....bb........', '....bb........', '..kkkkkkk...k.', '.kkkkkkkkk.kkk', 'kkwkkkkkkkkkk.', 'kkkkkkkkkkkk..', 'kwwwwkkkkkk...', '.wwwwwkkkk....', 'bbbbbbbbbbbbbb', 'bbbwwbbbbwwbbb', 'bbbbbbbbbbbbbb'],
  ['..y..gggg..y..', '....gggggg....', '...ggrggggg...', '..ggggggrggg..', '..grgggggggg..', '..ggggrgggrg..', '..ggggggggrg..', '...grggrggg...', '....gggggg....', '......nn......', '......nn......', 'gggggggggggggg'],
];
/** Which turn lights which square: fair shares, spread over the picture. @param {readonly string[]} rows @param {number} turns @param {() => number} [random] @returns {number[]} one for each square, -1 for the sky */
export function shareOut(rows, turns, random = Math.random) {
  const all = [...rows.join('')], turn = all.map(() => -1);
  shuffled(all.flatMap((letter, i) => PAINT[letter] ? [i] : []), random).forEach((at, i) => { turn[at] = i % turns; });
  return turn;
}
