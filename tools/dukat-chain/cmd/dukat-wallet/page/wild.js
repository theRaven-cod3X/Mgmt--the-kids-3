// The creatures and the small things of the wide world, in the same small cubes as the city: who guards a land, the great
// monsters, the animals that the city does not have, and what stands and lies around. All of them look at +x. Shapes only.
import { Blocks, luck, mixed } from './blocks.js';
import { goat, bee, hare, otter, owl, raven } from './slavic-works.js';

const DARK = '#24130A', WHITE = '#FFFAEE', RED = '#C8352F', GOLD = '#F0B63A', SKIN = '#EDBB94', WOOD = '#8A5C34', STRAW = '#E3C06C', BONE = '#E9DFC8', IRON = '#8C939C';
/** Four legs, a body and a neck, for everything that walks on hooves or paws. */
function beast(m, { x = 1, long = 8, wide = 4, leg = 3, high = 4, fur, belly = fur }) {
  for (const a of [x, x + long - 2]) for (const y of [1, wide]) m.box(a, y, 0, 2, 1, leg, belly);
  m.box(x, 1, leg, long, wide, high, fur); m.box(x + 1, 1, leg, long - 2, wide, 1, belly);
}
const eyes = (m, x, z, a, b, c = DARK) => { m.set(x, a, z, c); m.set(x, b, z, c); };

// ---------- who guards a land ----------

/** Škriatok, a house spirit without a house: a red cap, a long beard and a broom. */
function skriatok() {
  const m = new Blocks(8, 7, 15); for (const y of [2, 4]) m.box(2, y, 0, 3, 1, 1, DARK);
  m.box(1, 1, 1, 4, 5, 4, '#4F7A3E'); m.box(1, 1, 3, 4, 5, 1, WOOD); m.box(2, 1, 5, 3, 5, 3, SKIN); m.box(4, 1, 2, 1, 5, 4, WHITE); m.box(4, 2, 1, 1, 3, 2, WHITE); m.set(5, 3, 6, '#D98A6A'); eyes(m, 4, 7, 2, 4);
  m.box(1, 0, 8, 4, 7, 1, RED); m.box(1, 1, 9, 4, 5, 2, RED); m.box(1, 2, 11, 3, 3, 2, RED); m.box(0, 3, 13, 2, 1, 1, RED); m.box(5, 6, 0, 1, 1, 10, WOOD); m.box(4, 5, 0, 3, 2, 2, STRAW); return m;
}
/** Polkan, half man and half horse, with a club. */
function polkan() {
  const m = new Blocks(14, 7, 20), fur = '#8A4F2C'; beast(m, { x: 1, long: 9, wide: 5, leg: 4, high: 4, fur, belly: '#6E3D22' }); m.box(0, 3, 3, 1, 1, 5, DARK);
  m.box(7, 1, 7, 4, 5, 5, SKIN); m.box(7, 1, 7, 4, 5, 1, RED); m.box(7, 1, 10, 4, 1, 2, WHITE); m.box(8, 2, 12, 3, 3, 4, SKIN); m.box(7, 2, 13, 1, 3, 4, DARK); m.box(8, 2, 15, 3, 3, 1, DARK); m.box(10, 2, 12, 1, 3, 1, DARK); eyes(m, 10, 14, 2, 4);
  m.box(10, 6, 8, 2, 1, 2, SKIN); m.box(12, 6, 8, 1, 1, 8, WOOD); m.box(11, 5, 14, 3, 2, 4, '#6B4526'); return m;
}
/** Turoň, the horned mask of carnival: a shaggy coat, ribbons and a jaw that snaps. */
function turon() {
  const m = new Blocks(12, 9, 20), hair = mixed('#5B4030', '#6E4E38', '#4A3326', '#7D5B42'); for (const y of [2, 5]) m.box(3, y, 0, 3, 2, 2, DARK);
  m.box(1, 1, 2, 7, 7, 9, hair); m.box(2, 0, 4, 5, 9, 6, hair); m.box(5, 2, 10, 5, 5, 5, '#3B2A22'); m.box(9, 2, 11, 2, 5, 1, RED); m.box(9, 2, 10, 2, 5, 1, WHITE); eyes(m, 10, 13, 2, 6, GOLD);
  for (const y of [1, 7]) { m.box(6, y, 14, 2, 1, 2, BONE); m.box(6, y === 1 ? 0 : 8, 15, 2, 1, 4, BONE); } for (let k = 0; k < 4; k++) m.box(8, 2 + k, 5 + k % 2, 1, 1, 4, [RED, GOLD, '#2C62B4', WHITE][k]); return m;
}
/** Licho, tall and thin, with one eye. */
function licho() {
  const m = new Blocks(9, 9, 26), rag = mixed('#4B4A5C', '#3F3E4E', '#5A586C'), skin = '#A9B29B'; for (const y of [3, 5]) m.box(3, y, 0, 2, 1, 7, skin);
  m.box(2, 2, 5, 4, 5, 11, rag); for (const y of [1, 7]) { m.box(3, y, 7, 2, 1, 9, rag); m.box(4, y, 4, 2, 1, 4, skin); } m.box(2, 2, 16, 5, 5, 6, skin); m.box(6, 3, 18, 1, 3, 3, WHITE); m.set(6, 4, 19, RED); m.set(6, 4, 20, DARK); m.box(6, 3, 16, 1, 3, 1, DARK);
  for (let y = 2; y < 7; y++) m.box(1, y, 17 + y % 2, 1, 1, 6, '#2B2B33'); m.box(2, 2, 22, 5, 5, 1, '#2B2B33'); for (const y of [2, 4, 6]) m.set(4, y, 23, '#2B2B33'); return m;
}
/** Poludnica, the white woman in the whirl of dust at noon. */
function poludnica() {
  const m = new Blocks(13, 13, 21); for (let z = 0; z < 7; z++) { const r = 5.6 - z * 0.55; for (let k = 0; k < 20; k++) { const a = k / 20 * 6.283 + z * 0.8; if (luck(k, z, 4) < 0.62) m.set(Math.round(6 + Math.cos(a) * r), Math.round(6 + Math.sin(a) * r), z, STRAW); } }
  m.box(4, 4, 2, 5, 5, 3, WHITE); m.box(5, 4, 5, 3, 5, 6, WHITE); for (const y of [3, 9]) m.box(6, y, 7, 2, 1, 4, WHITE); m.box(5, 4, 11, 4, 5, 4, SKIN); m.box(4, 3, 9, 1, 7, 7, '#F0D27A'); m.box(5, 4, 15, 4, 5, 1, '#F0D27A'); eyes(m, 8, 13, 5, 7, '#2C62B4');
  for (const [x, y] of [[5, 3], [8, 4], [8, 8], [5, 9]]) m.set(x, y, 16, RED); m.box(9, 3, 8, 1, 1, 8, WOOD); m.box(9, 3, 15, 4, 1, 1, IRON); return m; // a sickle
}
/** A sworn guard with a painted shield. */
function guard() {
  const m = new Blocks(8, 8, 20); for (const y of [2, 4]) m.box(2, y, 0, 3, 1, 5, '#5A4632'); m.box(1, 1, 5, 4, 5, 6, IRON); m.box(1, 1, 5, 4, 5, 1, WOOD); m.box(1, 1, 11, 4, 5, 4, SKIN); eyes(m, 4, 13, 2, 4); m.box(4, 1, 11, 1, 5, 1, '#C98A4A');
  m.box(1, 1, 14, 4, 5, 2, IRON); m.box(2, 2, 16, 2, 3, 1, IRON); m.set(3, 3, 17, IRON); m.box(5, 0, 5, 1, 5, 7, '#2C62B4'); m.box(5, 2, 6, 1, 1, 5, GOLD); m.box(5, 0, 8, 1, 5, 1, GOLD); m.box(4, 7, 0, 1, 1, 18, WOOD); m.box(4, 7, 18, 1, 1, 2, '#D9DEE4'); return m;
}

// ---------- the great monsters ----------

function vlkolak() {
  const m = new Blocks(18, 10, 24), fur = mixed('#5C5F69', '#6B6E79', '#4D505A'), light = '#A9ADB8'; for (const y of [1, 6]) { m.box(4, y, 0, 4, 3, 7, fur); m.box(6, y, 0, 4, 3, 1, light); }
  m.box(3, 1, 7, 7, 8, 9, fur); m.box(9, 3, 8, 1, 4, 7, light); for (const y of [0, 9]) { m.box(7, y, 9, 6, 1, 3, fur); m.box(12, y, 8, 2, 1, 2, BONE); }
  m.box(7, 2, 15, 6, 6, 5, fur); m.box(13, 3, 15, 4, 4, 3, light); m.box(16, 4, 17, 1, 2, 1, DARK); m.box(13, 3, 15, 4, 1, 1, WHITE); eyes(m, 12, 18, 2, 7, GOLD); for (const y of [2, 6]) m.box(8, y, 20, 2, 2, 3, fur); m.box(0, 4, 7, 3, 2, 2, fur); return m;
}
function boar() {
  const m = new Blocks(22, 11, 17), fur = mixed('#6B3F2A', '#5A3322', '#7B4B33'); for (const x of [3, 11]) for (const y of [2, 7]) m.box(x, y, 0, 3, 2, 4, DARK);
  m.box(2, 1, 4, 14, 9, 8, fur); m.box(3, 3, 12, 12, 5, 1, fur); for (let x = 3; x < 16; x++) m.box(x, 5, 13, 1, 1, 1 + x % 2, GOLD); m.box(14, 2, 4, 5, 7, 7, fur); m.box(18, 3, 4, 3, 5, 4, '#8A5A45'); eyes(m, 20, 6, 4, 6); eyes(m, 18, 9, 3, 7, RED);
  for (const y of [2, 8]) { m.box(18, y, 4, 2, 1, 2, WHITE); m.box(19, y, 6, 1, 1, 3, WHITE); m.box(14, y, 11, 2, 1, 3, fur); } m.box(1, 5, 9, 1, 1, 3, DARK); return m;
}
function raroh() {
  const m = new Blocks(22, 28, 22), fire = mixed('#F0902C', '#F6B23A', '#E2562A', '#FFD25C'); for (const [ox, oy, oz] of [[8, 2, 9], [2, 13, 3], [11, 17, 6]]) {
    m.ball(ox + 3, oy + 4, oz + 2, 2, fire); m.box(ox + 5, oy + 3, oz + 3, 3, 3, 3, '#FFD25C'); m.box(ox + 8, oy + 4, oz + 4, 2, 1, 1, DARK); eyes(m, ox + 7, oz + 5, oy + 3, oy + 5);
    for (let k = 0; k < 4; k++) { m.box(ox + 2 - (k >> 1), oy - k + 1, oz + 3 + k, 3, 1, 1, '#E2562A'); m.box(ox + 2 - (k >> 1), oy + 7 + k, oz + 3 + k, 3, 1, 1, '#E2562A'); } m.box(Math.max(0, ox - 2), oy + 3, oz + 1, 3, 3, 1, RED);
  } return m;
}
function tur() {
  const m = new Blocks(26, 13, 22), fur = mixed('#2F2522', '#3A2E29', '#261D1A'); for (const x of [3, 13]) for (const y of [2, 8]) m.box(x, y, 0, 3, 3, 6, '#4A3A33');
  m.box(2, 1, 6, 16, 11, 9, fur); m.box(10, 2, 14, 7, 9, 3, fur); m.box(3, 6, 14, 14, 1, 1, '#C9A57A'); m.box(17, 3, 7, 5, 7, 7, fur); m.box(21, 4, 6, 3, 5, 4, '#C9B8A0'); eyes(m, 23, 8, 5, 7); eyes(m, 21, 11, 3, 9, RED); m.box(1, 6, 5, 1, 1, 8, DARK);
  for (const y of [1, 11]) { m.box(18, y, 13, 2, 1, 2, BONE); m.box(19, y === 1 ? 0 : 12, 14, 3, 1, 3, BONE); m.box(22, y === 1 ? 0 : 12, 16, 2, 1, 4, BONE); } return m;
}
/** A dragon with as many heads as it needs: nine for the Drak, three for the Čudo-Judo. */
function dragon(heads, colour, belly) {
  const wide = heads > 3 ? 27 : 17, m = new Blocks(30, wide, 30), mid = wide >> 1, scale = mixed(...colour); for (const x of [6, 14]) for (const y of [mid - 5, mid + 3]) m.box(x, y, 0, 4, 3, 5, scale);
  m.box(4, mid - 5, 4, 15, 11, 9, scale); m.box(6, mid - 3, 3, 11, 7, 2, belly); for (let x = 5; x < 18; x += 3) m.box(x, mid, 13, 2, 1, 2, RED); for (let k = 0; k < 5; k++) m.box(Math.max(0, 3 - k), mid - 1, 5 + k, 2, 3, 2, scale);
  for (let h = 0; h < heads; h++) {
    const y = heads > 3 ? 1 + h * 3 : 2 + h * 6, up = 14 + (h * 5) % 9, out = 19 + (h * 3) % 5; for (let k = 0; k <= 10; k++) m.box(Math.round(16 + (out - 16) * k / 10), Math.round(mid + (y - mid) * k / 10), Math.round(11 + (up - 11) * k / 10), 2, 2, 2, scale);
    m.box(out, y, up, 3, 2, 4, scale); m.box(out + 3, y, up, 3, 2, 2, scale); m.box(out + 3, y, up + (h % 2), 3, 2, 1, h % 2 ? RED : belly); eyes(m, out + 2, up + 3, y, y + 1, GOLD); m.box(out, y, up + 4, 1, 2, 2, RED);
  } return m;
}

// ---------- animals that the city does not have ----------

function hedgehog() {
  const m = new Blocks(10, 7, 7), spine = mixed('#5B4636', '#C9B79A', '#6E5542'); m.ball(4, 3, 1, 3, spine); for (let k = 0; k < 18; k++) m.set(Math.floor(luck(k, 1) * 7) + 1, Math.floor(luck(k, 2) * 7), 4 + k % 2, BONE);
  m.box(7, 2, 0, 2, 3, 2, '#D9B48A'); m.set(9, 3, 1, DARK); eyes(m, 8, 2, 2, 4); m.box(3, 2, 5, 2, 2, 1, RED); return m; // it carries an apple
}
function frog() { const m = new Blocks(8, 8, 9), c = '#5FA544'; m.box(1, 1, 0, 2, 6, 2, c); m.box(1, 2, 1, 5, 4, 3, c); m.box(5, 1, 0, 1, 6, 1, c); m.box(4, 2, 2, 3, 4, 2, c); m.box(6, 2, 2, 1, 4, 1, '#D9E8A8'); for (const y of [2, 5]) m.box(5, y, 4, 1, 1, 1, WHITE); m.box(3, 3, 5, 3, 2, 1, GOLD); for (const [x, y] of [[3, 3], [5, 3], [3, 4], [5, 4]]) m.set(x, y, 6, GOLD); return m; }
function ant() { const m = new Blocks(12, 8, 8), c = '#7A2F22'; m.ball(2, 4, 3, 2, c); m.box(5, 3, 2, 2, 2, 2, c); m.box(7, 2, 2, 3, 4, 3, c); eyes(m, 9, 4, 2, 5, WHITE); for (const x of [4, 6, 8]) for (const y of [1, 6]) m.box(x, y, 0, 1, 1, 3, DARK); m.box(10, 2, 5, 1, 1, 2, DARK); m.box(10, 5, 5, 1, 1, 2, DARK); m.box(9, 3, 6, 2, 2, 2, STRAW); return m; }
/** The deer with golden antlers. */
function deer() {
  const m = new Blocks(17, 9, 25), fur = '#C98A4A'; beast(m, { x: 1, long: 10, wide: 5, leg: 6, high: 5, fur, belly: '#F3E3C3' }); m.box(0, 3, 10, 1, 1, 2, WHITE); m.box(9, 2, 9, 3, 3, 7, fur); m.box(10, 2, 15, 4, 3, 3, fur); m.box(13, 2, 15, 2, 3, 2, '#F3E3C3'); m.set(14, 3, 16, DARK); eyes(m, 12, 17, 2, 4);
  for (const [y, s] of [[1, -1], [5, 1]]) { m.box(10, y, 18, 1, 1, 3, GOLD); m.box(10, y + s, 20, 1, 1, 4, GOLD); m.box(8, y + s, 21, 2, 1, 1, GOLD); m.box(8, y + s, 21, 1, 1, 3, GOLD); m.box(11, y + s, 22, 2, 1, 1, GOLD); m.box(12, y + s, 22, 1, 1, 3, GOLD); } return m;
}

// ---------- things ----------

/** A glowing square of a shape from the Game of Life. */
function glow(dim) { const m = new Blocks(9, 9, 2), c = dim ? '#5E9BA3' : '#19C6D8'; m.box(1, 1, 0, 7, 7, 1, c); m.box(2, 2, 1, 5, 5, 1, dim ? '#7FB3B9' : '#7DEBF6'); m.set(4, 4, 1, dim ? '#7FB3B9' : '#FFFFFF'); return m; }
function reeds() { const m = new Blocks(9, 9, 13); for (let k = 0; k < 12; k++) { const x = Math.floor(luck(k, 1) * 9), y = Math.floor(luck(k, 2) * 9), h = 6 + Math.floor(luck(k, 3) * 5); m.box(x, y, 0, 1, 1, h, k % 3 ? '#6F9A4A' : '#86AC58'); if (k % 3 === 0) m.box(x, y, h, 1, 1, 2, '#7A4F2B'); } return m; }
/** What the flood has left of the old empire: a wall, a pillar and a carved stone. */
function ruin() { const m = new Blocks(18, 18, 20), stone = mixed('#C7BFB0', '#B9B0A0', '#A79D8C', '#9FB08A'); m.box(1, 1, 0, 14, 3, 6, stone); m.box(1, 1, 6, 8, 3, 4, stone); m.box(1, 1, 10, 4, 3, 5, stone); m.box(5, 1, 1, 3, 3, 5, null); m.box(12, 11, 0, 4, 4, 14, stone); m.box(11, 10, 14, 6, 6, 2, stone); m.box(3, 11, 0, 5, 5, 3, stone); m.ball(5, 13, 4, 1, GOLD); return m; }
/** The cave of a great monster. */
/** Eight logs, tied together, with a stick and a piece of cloth. One is three squares wide. */
function raft() { const m = new Blocks(27, 27, 22), log = mixed('#9A6A3C', '#8A5C32', '#A97848'); for (let i = 0; i < 9; i++) m.box(i % 2, i * 3, 0, 26 - (i % 3), 2, 3, log); for (const x of [4, 21]) m.box(x, 0, 3, 2, 26, 1, '#D9C08C'); m.box(24, 13, 3, 1, 1, 18, '#6B4526'); m.box(24, 14, 13, 1, 7, 7, '#F1E7D2'); m.box(24, 14, 16, 1, 7, 1, RED); return m; }
function lair() { const m = new Blocks(36, 36, 24), rock = mixed('#6E6A72', '#5E5A63', '#7D7982', '#86807A'); m.ball(17, 15, 0, 15, rock, 1.1); m.ball(9, 20, 0, 9, rock); m.ball(27, 18, 0, 8, rock); m.box(12, 20, 0, 11, 16, 11, null); m.box(12, 20, 0, 11, 2, 11, '#1B1418'); m.box(12, 22, 11, 11, 3, 2, rock); for (const [x, y] of [[8, 32], [26, 31], [20, 33]]) { m.box(x, y, 0, 4, 1, 1, BONE); m.box(x + 1, y - 1, 0, 1, 3, 1, BONE); } for (const x of [14, 20]) m.set(x, 21, 7, RED); return m; }
/** A camp that sleeps under water: only its roof looks out. */
function asleep() { const m = new Blocks(24, 20, 12), roof = mixed('#8E9A8C', '#7D8A7E', '#9AA697'); for (let k = 0; k < 9; k++) m.box(k >> 1, k, k, 24 - (k >> 1) * 2, 20 - k * 2, 1, roof); m.box(4, 9, 9, 16, 2, 1, '#6B7A6E'); return m; }
/** A flag on a pole, red for a banner and golden for an own camp. */
function flag(colour) { const m = new Blocks(12, 3, 34); m.box(1, 1, 0, 1, 1, 33, WOOD); m.set(1, 1, 33, GOLD); m.box(2, 1, 22, 9, 1, 9, colour); m.box(8, 1, 25, 3, 1, 3, null); m.box(3, 1, 25, 3, 1, 3, WHITE); return m; }

/** All of them by the names that the pictures of the world have had since its first day (names.js). */
export const WILD = {
  satyr: skriatok, centaur: polkan, minotaur: turon, cyclops: licho, harpy: poludnica, hoplite: guard,
  lion: vlkolak, hydra: () => dragon(9, ['#4F7D4A', '#5E8E55', '#426B40'], '#D9C77A'), boar, bird: raroh, bull: tur, cerberus: () => dragon(3, ['#5B4A78', '#6C5A8C', '#4C3E66'], '#C9A57A'),
  Tortoise: hedgehog, Bee: bee, Hare: hare, Seal: otter, Goat: goat, Frog: frog, Ant: ant, Owl: owl, Raven: raven, hind: deer,
  glow: () => glow(false), dim: () => glow(true), reed: reeds, ruin, raft, lair, asleep, banner: () => flag(RED), flag: () => flag(GOLD),
};
