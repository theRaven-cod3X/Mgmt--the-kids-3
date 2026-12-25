// The twelve animals of the year as models of small cubes, in the look of the city: each wears an embroidered cloth or a
// ribbon. All of them look at +x. Shapes only. They need `Blocks` and `mixed` from page/blocks.js.
import { Blocks, mixed } from './blocks.js';

const DARK = '#24130A', WHITE = '#FFFAEE', RED = '#C8352F', GOLD = '#F0B63A', BLUE = '#2C62B4', PINK = '#EFA3A0', BONE = '#E9DFC8';
const eyes = (m, x, z, a, b, c = DARK) => { m.set(x, a, z, c); m.set(x, b, z, c); };
/** Four legs with hooves or paws. */
const legs = (m, xs, ys, w, d, h, c, foot = c) => { for (const x of xs) for (const y of ys) { m.box(x, y, 0, w, d, h, c); m.box(x, y, 0, w, d, 1, foot); } };
/** A red cloth with a border of white and gold stitches, over a back. */
function cloth(m, x, y, z, w, d, down, c = RED) {
  m.box(x, y, z, w, d, 1, c); for (const s of [y - 1, y + d]) { m.box(x, s, z - down, w, 1, down + 1, c); for (let i = 0; i < w; i++) m.set(x + i, s, z - down, i % 2 ? WHITE : GOLD); }
  for (let j = 0; j < d; j++) { m.set(x, y + j, z, j % 2 ? WHITE : GOLD); m.set(x + w - 1, y + j, z, j % 2 ? WHITE : GOLD); }
}

function rat() {
  const m = new Blocks(22, 11, 14), fur = mixed('#8C8794', '#7F7A88', '#99949F'); legs(m, [5, 11], [2, 7], 2, 2, 2, fur, PINK); m.ball(8, 5, 5, 3, fur); m.ball(11, 5, 5, 3, fur); m.box(5, 3, 2, 9, 5, 2, '#C9C3CC');
  m.box(13, 3, 4, 4, 5, 4, fur); m.box(17, 4, 4, 2, 3, 2, fur); m.set(19, 5, 5, PINK); eyes(m, 16, 7, 3, 7); for (const y of [1, 7]) { m.box(13, y, 8, 1, 3, 3, fur); m.set(14, y + 1, 9, PINK); }
  for (let k = 0; k < 7; k++) m.set(Math.max(0, 5 - k), 5 + (k > 3 ? 1 : 0), 3 + (k > 4 ? k - 4 : 0), PINK); m.box(17, 2, 2, 2, 7, 1, GOLD); m.box(17, 4, 3, 1, 3, 1, '#E3C06C'); return m; // it holds an ear of grain
}
function ox() {
  const m = new Blocks(26, 14, 20), fur = mixed('#B98A5E', '#AD7F55', '#C49668'); legs(m, [4, 14], [3, 9], 3, 3, 6, fur, DARK); m.box(3, 2, 6, 15, 11, 8, fur); m.box(5, 3, 14, 11, 9, 1, fur); m.box(6, 3, 5, 10, 8, 1, '#E4CBA5');
  m.box(18, 4, 8, 4, 7, 7, fur); m.box(22, 5, 7, 2, 5, 4, '#EAD6B6'); eyes(m, 24, 9, 6, 8); eyes(m, 22, 13, 4, 10); m.box(19, 2, 13, 2, 2, 1, fur); m.box(19, 11, 13, 2, 2, 1, fur);
  for (const y of [3, 11]) m.box(20, y, 15, 1, 1, 2, BONE); for (const y of [2, 12]) m.box(20, y, 16, 1, 1, 3, BONE); m.box(2, 7, 6, 1, 1, 7, DARK); cloth(m, 7, 2, 15, 7, 11, 5); return m;
}
function tiger() {
  const m = new Blocks(27, 12, 18), fur = (x, y, z) => ((x * 2 + (z >> 1) + (y >> 2)) % 7 < 2 ? '#3A2418' : x % 2 ? '#E8892F' : '#F09A3E'); legs(m, [4, 14], [2, 7], 3, 3, 5, fur, WHITE); m.box(3, 2, 5, 15, 8, 6, fur); m.box(5, 3, 4, 11, 6, 1, WHITE);
  m.box(17, 1, 8, 6, 10, 7, '#F09A3E'); m.box(18, 1, 15, 4, 10, 1, '#F09A3E'); m.box(22, 3, 8, 3, 6, 3, WHITE); m.box(24, 5, 10, 1, 2, 1, PINK); eyes(m, 22, 12, 3, 8); for (const y of [1, 9]) { m.box(18, y, 16, 2, 2, 1, '#E8892F'); m.set(19, y, 16, WHITE); }
  m.box(22, 4, 14, 1, 4, 1, DARK); m.box(22, 5, 13, 1, 2, 1, DARK); for (const y of [0, 11]) for (const z of [9, 12]) m.box(19, y, z, 3, 1, 1, DARK); for (let k = 0; k < 6; k++) m.box(2 - (k > 2 ? 1 : 0), 5, 8 + k, 1, 2, 1, k % 2 ? DARK : '#F09A3E'); m.box(16, 1, 6, 1, 10, 6, RED); m.box(16, 5, 5, 2, 2, 2, GOLD); return m;
}
function rabbit() {
  const m = new Blocks(17, 9, 20), fur = mixed('#F4EEE6', '#EAE2D8', '#FFFAEE'); m.box(3, 1, 0, 6, 2, 2, fur); m.box(3, 6, 0, 6, 2, 2, fur); m.ball(6, 4, 4, 3, fur); m.box(5, 2, 4, 5, 5, 4, fur); m.box(9, 2, 0, 2, 2, 5, fur); m.box(9, 5, 0, 2, 2, 5, fur); m.box(1, 3, 3, 2, 3, 3, WHITE);
  m.box(8, 2, 8, 5, 5, 5, fur); m.box(13, 3, 8, 1, 3, 2, WHITE); m.set(14, 4, 9, PINK); eyes(m, 12, 11, 2, 6); for (const y of [2, 5]) { m.box(8, y, 13, 2, 2, 6, fur); m.box(9, y + (y > 3 ? 0 : 1), 14, 1, 1, 4, PINK); } m.box(8, 1, 7, 4, 7, 1, RED); m.box(12, 3, 6, 1, 3, 2, GOLD); return m;
}
function dragon() {
  const m = new Blocks(34, 15, 26), scale = mixed('#3F9E63', '#358A55', '#4BB071'), belly = '#F0D27A';
  for (let k = 0; k <= 44; k++) { const x = 1 + Math.round(k * 0.5), y = 7 + Math.round(Math.sin(k / 6) * 4), z = 5 + Math.round(Math.sin(k / 5) * 3 + k / 9), r = k < 8 ? 1 + (k >> 2) : 3; m.ball(x + 1, y, z, r, scale); if (k > 4) m.box(x, y - 1, z - r, 2, 3, 1, belly); if (k % 3 === 0) m.box(x, y, z + r + 1, 1, 1, 2, RED); }
  for (const [x, y] of [[8, 9], [9, 3], [17, 2], [18, 9]]) { m.box(x, y, 0, 2, 2, 6, scale); m.box(x, y, 0, 4, 2, 1, GOLD); }
  m.box(22, 4, 12, 3, 6, 6, scale); m.box(24, 3, 14, 5, 8, 6, scale); m.box(29, 4, 14, 4, 6, 3, scale); m.box(29, 4, 13, 4, 6, 1, belly); m.box(29, 5, 14, 3, 4, 1, RED); eyes(m, 32, 17, 4, 9, GOLD); for (const y of [3, 10]) { m.box(28, y, 18, 1, 1, 2, WHITE); m.set(28, y, 18, DARK); m.box(24, y, 20, 1, 1, 4, GOLD); m.box(22, y, 23, 2, 1, 1, GOLD); }
  for (const y of [2, 11]) m.box(33, y, 13, 1, 2, 1, GOLD); m.box(23, 5, 20, 2, 4, 2, RED); m.box(22, 4, 15, 1, 6, 4, RED); return m;
}
function snake() {
  const m = new Blocks(22, 18, 20), skin = (x, y, z) => ((x + y + z) % 5 < 2 ? '#2F7D6B' : '#48A58C'); for (const [r, z] of [[7, 0], [5, 3], [3, 6]]) for (let k = 0; k < 60; k++) { const a = k / 60 * 6.283; m.box(Math.round(8 + Math.cos(a) * r), Math.round(8 + Math.sin(a) * r), z, 2, 2, 3, skin); }
  for (let k = 0; k < 8; k++) m.box(9 + (k >> 1), 8, 8 + k, 3, 3, 1, skin); for (let k = 2; k < 8; k++) m.box(12 + (k >> 1), 8, 8 + k, 1, 3, 1, '#F0D27A'); m.box(12, 7, 15, 6, 5, 3, '#48A58C'); eyes(m, 16, 17, 7, 11, GOLD); m.box(18, 9, 15, 3, 1, 1, RED); for (const y of [8, 10]) m.set(21, y, 15, RED);
  m.box(12, 8, 18, 4, 3, 1, GOLD); for (const y of [8, 9, 10]) m.set(14, y, 19, y === 9 ? RED : GOLD); return m; // a small crown, as the snake king wears in the tales
}
function horse() {
  const m = new Blocks(27, 11, 25), fur = mixed('#A8562F', '#9B4D29', '#B56237'); legs(m, [4, 14], [2, 7], 2, 2, 8, fur, WHITE); m.box(3, 2, 8, 14, 7, 6, fur); for (let k = 0; k < 8; k++) m.box(14 + (k >> 1), 3, 12 + k, 5, 5, 1, fur); m.box(17, 3, 19, 5, 5, 4, fur); m.box(22, 3, 18, 3, 5, 3, fur); m.box(24, 3, 18, 1, 5, 2, '#D9A98A'); eyes(m, 21, 21, 3, 7); m.box(22, 5, 20, 1, 1, 2, WHITE);
  for (const y of [3, 7]) m.box(18, y, 23, 1, 1, 2, fur); for (let k = 0; k < 10; k++) m.box(13 + (k >> 1), 5, 13 + k, 2, 1, 2, DARK); m.box(1, 4, 5, 2, 3, 8, DARK); m.box(22, 2, 19, 1, 7, 1, RED); cloth(m, 7, 2, 14, 6, 7, 4, BLUE); return m;
}
function goat() {
  const m = new Blocks(22, 11, 21), fur = mixed('#EDE4D3', '#E2D7C3', '#F7F0E2'); legs(m, [4, 11], [2, 7], 2, 2, 6, fur, DARK); m.box(3, 2, 6, 11, 7, 6, fur); m.box(3, 1, 7, 10, 9, 3, fur); m.box(12, 3, 11, 4, 5, 3, fur); m.box(14, 3, 13, 5, 5, 4, fur); m.box(19, 4, 13, 2, 3, 2, '#D9B9A0'); eyes(m, 18, 16, 3, 7); m.box(17, 4, 9, 2, 3, 4, WHITE);
  for (const y of [3, 7]) { m.box(15, y, 17, 1, 1, 2, '#7A6550'); m.box(13, y, 18, 2, 1, 2, '#7A6550'); m.box(11, y, 17, 2, 1, 2, '#7A6550'); m.box(14, y === 3 ? 1 : 8, 15, 1, 2, 1, fur); } m.box(1, 4, 11, 2, 2, 2, fur); m.box(13, 2, 11, 2, 7, 1, RED); m.box(16, 5, 9, 1, 2, 2, GOLD); return m;
}
function monkey() {
  const m = new Blocks(17, 14, 20), fur = mixed('#7A5236', '#6E492F', '#865C3E'), skin = '#E6B78C'; m.box(4, 3, 0, 6, 3, 3, fur); m.box(4, 8, 0, 6, 3, 3, fur); m.box(9, 3, 0, 2, 3, 2, skin); m.box(9, 8, 0, 2, 3, 2, skin); m.box(3, 4, 2, 5, 6, 8, fur); m.box(7, 5, 3, 1, 4, 5, skin); m.box(5, 2, 5, 5, 2, 2, fur); m.box(5, 10, 5, 5, 2, 2, fur); m.box(10, 2, 5, 1, 2, 2, skin); m.box(10, 10, 5, 1, 2, 2, skin);
  m.box(3, 3, 10, 6, 8, 6, fur); m.box(9, 4, 10, 1, 6, 5, skin); m.box(10, 5, 10, 1, 4, 2, skin); m.set(11, 6, 11, DARK); m.set(11, 7, 11, DARK); m.box(10, 5, 10, 1, 4, 1, '#B5523F'); eyes(m, 9, 13, 5, 8); for (const y of [1, 11]) m.box(5, y, 12, 2, 2, 3, skin); for (let k = 0; k < 6; k++) m.box(2 - (k >> 2), 6 + (k >> 1), 3 + k, 1, 1, 1, fur);
  m.box(3, 3, 9, 5, 8, 1, RED); m.box(3, 4, 16, 5, 6, 1, RED); m.box(4, 5, 17, 3, 4, 1, GOLD); m.ball(12, 11, 7, 1, '#D9473A'); m.set(12, 11, 9, '#4F7A3E'); return m; // it holds an apple
}
function rooster() {
  const m = new Blocks(20, 10, 22), body = mixed('#C8552A', '#B94A24', '#D8662F'), tail = ['#1F5F54', '#2C7A6B', '#174A42', BLUE]; for (const y of [3, 6]) { m.box(8, y, 0, 1, 1, 4, GOLD); m.box(8, y, 0, 3, 1, 1, GOLD); m.set(7, y, 0, GOLD); } m.ball(8, 4, 7, 3, body); m.box(5, 2, 5, 8, 6, 4, body); m.box(6, 1, 6, 5, 8, 3, '#8F3218');
  for (let k = 0; k < 6; k++) m.box(10 + (k >> 1), 3, 8 + k, 4 - (k > 3 ? 1 : 0), 4, 1, k > 1 ? GOLD : '#E8892F'); m.box(12, 3, 14, 4, 4, 3, GOLD); m.box(16, 4, 14, 2, 2, 1, '#F6D061'); m.box(15, 4, 12, 1, 2, 2, RED); eyes(m, 15, 16, 3, 6); m.box(12, 4, 17, 4, 2, 1, RED); for (const x of [12, 14]) m.box(x, 4, 18, 1, 2, 1, RED);
  for (let t = 0; t < 4; t++) for (let k = 0; k < 8; k++) m.box(Math.max(0, 5 - (k >> 1) - (t > 1 ? 1 : 0)), 2 + t + (t > 1 ? 1 : 0), 8 + k - (k > 6 ? 2 : 0), 2, 1, 2, tail[t]); return m;
}
function dog() {
  const m = new Blocks(24, 11, 19), fur = mixed('#C98A4A', '#BC7D3F', '#D59857'); legs(m, [4, 13], [2, 7], 2, 2, 5, fur, WHITE); m.box(3, 2, 5, 13, 7, 6, fur); m.box(12, 2, 4, 4, 7, 5, WHITE); m.box(14, 2, 10, 6, 7, 6, fur); m.box(20, 3, 10, 3, 5, 3, WHITE); m.box(22, 4, 12, 1, 3, 1, DARK); m.box(21, 4, 9, 2, 2, 1, PINK); eyes(m, 19, 14, 3, 7); m.box(19, 5, 13, 1, 1, 3, WHITE);
  for (const y of [1, 9]) m.box(14, y, 12, 3, 1, 4, '#7A4A24'); for (let k = 0; k < 6; k++) m.box(k < 4 ? 2 : 3, 5, 9 + k, 1, 2, 1, k > 3 ? WHITE : fur); m.box(13, 1, 9, 6, 9, 1, RED); m.box(19, 4, 8, 1, 3, 2, GOLD); return m;
}
function pig() {
  const m = new Blocks(23, 13, 15), skin = mixed('#EFA9A0', '#E89D94', '#F4B5AC'); legs(m, [4, 13], [2, 8], 3, 3, 3, skin, '#8A5A52'); m.box(3, 2, 3, 14, 9, 8, skin); m.box(4, 1, 4, 12, 11, 6, skin); m.box(5, 3, 11, 10, 7, 1, skin); m.box(16, 2, 4, 4, 9, 7, skin); m.box(20, 4, 4, 2, 5, 4, '#E08A82'); eyes(m, 22, 6, 5, 7); eyes(m, 20, 8, 3, 9); for (const y of [2, 9]) { m.box(17, y, 11, 2, 2, 2, '#E08A82'); m.set(18, y, 13, '#E08A82'); }
  m.set(2, 6, 8, skin); m.set(1, 7, 8, skin); m.set(1, 7, 9, skin); m.set(1, 6, 10, skin); m.box(9, 5, 12, 3, 3, 1, '#4F7A3E'); for (const [x, y] of [[8, 4], [10, 5], [12, 7], [9, 8]]) m.set(x, y, 12, GOLD); m.box(16, 1, 5, 1, 11, 5, RED); return m; // acorn leaves on its back
}
export const ZODIAC = { rat, ox, tiger, rabbit, dragon, snake, horse, goat, monkey, rooster, dog, pig };
/** Twelve small wooden figures in a ring, once all of them are guests of a city. */
export function ring() {
  const m = new Blocks(27, 27, 9), wood = mixed('#9A6A3C', '#8A5C32', '#A97848');
  Object.keys(ZODIAC).forEach((name, k) => {
    const a = (k / 12) * Math.PI * 2, x = Math.round(12 + Math.cos(a) * 11), y = Math.round(12 + Math.sin(a) * 11), c = { rat: '#99949F', ox: '#7A4A2B', tiger: '#E8892B', rabbit: WHITE, dragon: '#2F8F5B', snake: '#4E9B57', horse: '#A8642F', goat: BONE, monkey: '#7B4A2A', rooster: RED, dog: '#B9793F', pig: PINK }[name];
    m.box(x, y, 0, 3, 3, 1, '#8D8A88'); m.box(x, y, 1, 3, 3, 4, wood); m.box(x, y, 3, 3, 3, 1, k % 2 ? RED : BLUE); m.box(x, y, 5, 3, 3, 3, c); m.set(x + 1, y + 1, 8, k % 3 ? c : GOLD);
  });
  m.disc(13, 13, 0, 3, '#C9B58A'); m.disc(13, 13, 1, 1, GOLD); return m;
}
