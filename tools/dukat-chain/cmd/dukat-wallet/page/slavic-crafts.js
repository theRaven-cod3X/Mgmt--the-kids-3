// Where goods are made in steps, and where the city learns and plays. Leave the last nine by five squares of a work for the animal.
import { Blocks, mixed, luck } from './blocks.js';
import { FINE, GRASS, CLAY, person, tree } from './slavic.js';
import { BARK, BLUE, DARK, GOLD, IRON, LIME, PAINT, PINE, RED, ROPE, SEA, STONE, STRAW, WHITE, WOOD, bale, barrel, beam, flowers, horse, hut, posts, roof, sack, table, trunk, yard } from './slavic-works.js';

const BRICK = mixed('#B4553A', '#C4633F', '#A74B34', '#CB7148'), CRUST = mixed('#D98E3F', '#E7A552', '#C97C32'), SAND = mixed('#EBCB8B', '#F2D79C', '#E2BF7C');
const LOGS = mixed('#7A4B2C', '#865331', '#6E4227');

/** A small person, turned to look along +y or -y. */
const folk = (m, x, y, coat, hat, turn = 0) => m.add(person(coat, hat).turned(turn), x, y, 1);

export function lodge(some = 0) {
  const s = some & 3, m = yard(GRASS, 45);
  for (const [x, y, tall] of [[4, 5, 14 + s], [30, 6, 11 + (s & 1) * 4], [4, 29 - s, 9]]) tree(m, x, y, 0, tall, 4);
  m.box(8, 8, 1, 19, 14, 2, STONE);
  hut(m, 9, 9, 3, 17, 12, s);
  m.box(8, 21, 2, 19, 2, 1, PINE); m.box(8, 23, 1, 19, 1, 1, PINE);
  // Shed antlers, found in the forest, on a post beside the way.
  m.box(26, 27, 1, 1, 1, 12, BARK);
  for (const dir of [-1, 1]) { beam(m, 26, 27, 12, 26 + dir * 4, 27, 15, WHITE); beam(m, 26 + dir * 3, 27, 14, 26 + dir * 3, 27, 18, WHITE); }
  // Skins dry in a frame.
  const x = 10 + s;
  for (const u of [x, x + 11]) m.box(u, 28, 1, 1, 1, 12, BARK);
  m.box(x, 28, 12, 12, 1, 1, BARK); m.box(x, 28, 2, 12, 1, 1, BARK);
  m.box(x + 1, 28, 3, 10, 1, 9, (u, v, z) => ((u + z) % 9 === 0 ? ROPE : z > 9 ? '#A9683D' : '#C68A55'));
  if (s & 1) { m.disc(29, 25, 1, 2, BARK); m.disc(29, 25, 2, 2, PINE); m.box(29, 25, 3, 1, 1, 4, WOOD); m.box(28, 25, 6, 3, 1, 2, IRON); }
  if (s & 2) for (let k = 0; k < 3; k++) trunk(m, 1, 34, 1 + k * 3, 7);
  return m;
}

/** An upright wheel with paddles, seen from the side of +x. */
function wheel(m, x, y, z, r) {
  for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
    const far = Math.hypot(j, k);
    if (far <= r + 0.4 && (far > r - 1.6 || j === 0 || k === 0 || Math.abs(Math.abs(j) - Math.abs(k)) < 2)) m.box(x, y + j, z + k, 3, 1, 1, far > r - 0.6 ? PINE : LOGS);
  }
  for (let a = 0; a < 12; a++) { const j = Math.round(Math.cos(a * Math.PI / 6) * (r + 0.4)), k = Math.round(Math.sin(a * Math.PI / 6) * (r + 0.4)); if (z + k > 0) m.box(x - 1, y + j, z + k, 5, 1, 1, BARK); }
  m.box(x - 3, y, z, 7, 1, 1, IRON);
}

export function mill(some = 0) {
  const s = some & 3, m = yard(GRASS, 45), r = 9 + (s & 1);
  m.box(26, 0, 0, 7, 30, 1, SEA);
  for (let y = 1; y < 30; y += 3) m.set(27 + (y * 5 + s) % 5, y, 0, '#D8F2EC');
  for (const y of [4, 11, 24]) m.box(25, y, 1, 1, 3, 2, STONE);
  m.box(3, 4, 1, 21, 17, 4, STONE);
  const top = hut(m, 4, 5, 5, 19, 15, s);
  for (let k = 0; k < 4; k++) m.box(6, 21 + k, 1, 7, 1, 4 - k, STONE);
  if (s & 2) { m.box(8, 9, top - 3, 4, 4, 8, BRICK); m.box(7, 8, top + 5, 6, 6, 1, STONE); }
  // The water comes along a wooden channel and falls on the wheel.
  wheel(m, 27, 13, r + 1, r);
  for (const y of [1, 7]) m.box(28, y, 1, 1, 1, 2 * r + 3, BARK);
  m.box(27, 0, 2 * r + 4, 3, 11, 1, PINE); m.box(28, 0, 2 * r + 5, 1, 11, 1, SEA); for (const x of [27, 29]) m.box(x, 0, 2 * r + 5, 1, 11, 1, WOOD);
  // An old millstone leans at the wall, and the sacks are ready.
  m.disc(17, 28, 1, 4, STONE); m.disc(17, 28, 2, 4, '#D9D2C2'); m.disc(17, 28, 2, 1, DARK);
  for (let i = 0; i < 2 + s; i++) sack(m, [4, 9, 4, 9, 20][i], [27, 27, 32, 32, 33][i], 1);
  return m;
}

export function bakehouse(some = 0) {
  const s = some & 3, m = yard(CLAY, 45);
  const top = hut(m, 3, 4, 1, 18, 13, s);
  m.box(6, 7, 11, 5, 5, top - 6, BRICK); m.box(5, 6, top + 4, 7, 7, 1, STONE); m.box(7, 8, top + 5, 3, 3, 1, DARK);
  // The great oven: a dome of clay on a stone foot.
  m.box(21, 6, 1, 14, 15, 5, STONE);
  for (let z = 0; z <= 8 + (s & 1); z++) m.disc(28, 12, 6 + z, Math.round(Math.sqrt(Math.max(0, 49 - (z * 6.6 / (8 + (s & 1))) ** 2))), s & 2 ? LIME : BRICK);
  m.box(26, 17, 6, 5, 4, 5, BRICK); m.box(27, 19, 6, 3, 2, 4, DARK); m.box(27, 19, 6, 3, 1, 2, '#FF7A1E'); m.set(28, 19, 8, '#FFD35A');
  m.box(27, 7, 13, 3, 3, 9, BRICK); m.box(26, 6, 22, 5, 5, 1, STONE);
  // Loaves on a long table, and the shovel that brings them out.
  table(m, 4, 24, 17, 6, 5);
  for (let i = 0; i < 6 + s; i++) m.box(5 + (i % 5) * 3, 24 + (i % 5 % 2) * 3, 6 + Math.floor(i / 5) * 2, 2, 2, 2, CRUST);
  beam(m, 24, 23, 1, 24, 23, 15, PINE); m.box(23, 23, 14, 3, 1, 4, WOOD);
  sack(m, 4, 20, 1); if (s & 1) sack(m, 9, 20, 1);
  for (let k = 0; k < 2 + (s >> 1); k++) for (let j = k; j < 4; j++) trunk(m, 5, 34 - j, 1 + k * 2, 8);
  folk(m, 23, 27, '#FFFFFF', '#FFFFFF', 3);
  return m;
}

export function smokehouse(some = 0) {
  const s = some & 3, m = yard(GRASS, 45), tall = 20 + (s & 1) * 4;
  m.box(3, 21, 0, 24, 14, 1, CLAY);
  m.box(5, 4, 1, 15, 15, 3, STONE); m.box(6, 5, 4, 13, 13, tall - 4, (x, y, z) => (z % 3 ? LOGS(x >> 2, y >> 2, z >> 2) : BARK));
  for (const z of [tall - 4, tall - 8]) for (let i = 0; i < 4; i++) { m.box(8 + i * 3, 17, z, 1, 1, 2, DARK); m.box(18, 7 + i * 3, z, 1, 1, 2, DARK); }
  m.box(10, 17, 4, 5, 1, 9, BARK); m.box(11, 17, 4, 3, 1, 8, PAINT[s]); m.set(13, 17, 8, GOLD);
  const top = roof(m, 6, 5, tall + 1, 13, 13, s);
  m.box(10, 9, top - 1, 5, 5, 3, WOOD); m.box(11, 10, top + 2, 3, 3, 1, '#8D8890');
  // What waits for the smoke, on a rack in the wind.
  const x = 22, y = 5 + s;
  for (const v of [y, y + 20]) { m.box(x + 5, v, 1, 1, 1, 16, BARK); m.box(x + 1, v, 1, 1, 1, 16, BARK); m.box(x + 1, v, 16, 5, 1, 1, BARK); }
  for (const u of [x + 1, x + 5]) m.box(u, y, 17, 1, 21, 1, WOOD);
  for (let i = 0; i < 8; i++) {
    const v = y + 2 + i * 2, fish = (i + s) % 3;
    m.box(x + 5, v, 16, 1, 1, 1, ROPE);
    if (fish) { m.box(x + 5, v, 11, 1, 1, 5, '#CB7140'); m.set(x + 5, v, 10, GOLD); m.set(x + 5, v, 15, DARK); }
    else { m.box(x + 5, v, 14, 1, 1, 2, WHITE); m.box(x + 4, v, 10, 3, 1, 4, '#A8412F'); }
  }
  for (let k = 0; k < 3; k++) for (let j = k; j < 4 + (s >> 1); j++) trunk(m, 5, 32 - j * 3 + Math.floor(k * 1.5), 1 + k * 2, 12);
  barrel(m, 22, 31);
  return m;
}

export function sawmill(some = 0) {
  const s = some & 3, m = yard(CLAY, 40);
  posts(m, 3, 5, 30, 13, 17); roof(m, 3, 5, 18, 30, 13, s);
  // A frame with an upright blade stands across a great log on its sledge.
  m.box(2, 8, 1, 32, 1, 2, BARK); m.box(2, 14, 1, 32, 1, 2, BARK);
  for (let x = 4; x < 33; x += 5) m.box(x, 8, 3, 1, 7, 1, WOOD);
  m.box(4 + s, 9, 4, 24, 5, 5, (x, y, z) => (y === 11 && x > 17 ? DARK : z === 8 ? BARK : LOGS(x >> 1, y, z)));
  for (const x of [4 + s, 27 + s]) m.box(x, 10, 5, 1, 3, 3, PINE);
  for (const y of [7, 15]) m.box(17, y, 1, 2, 1, 14, PAINT[s]);
  m.box(17, 7, 14, 2, 9, 1, PAINT[s]); m.box(17, 11, 3, 1, 1, 12, '#D5DDE2'); for (let z = 4; z < 14; z += 2) m.set(18, 11, z, '#AEB9C1');
  // Boards in tidy stacks, sawdust, and the logs that wait.
  for (let k = 0; k < 4 + s; k++) { m.box(3, 21, k * 2 + 1, 1, 8, 1, BARK); m.box(17, 21, k * 2 + 1, 1, 8, 1, BARK); m.box(2, 21, k * 2 + 2, 18, 8, 1, (x, y) => (y % 3 === 2 ? WOOD(x, y, k) : PINE(x >> 2, y, k))); }
  for (let k = 0; k < 2 + (s & 1); k++) trunk(m, 2 + k, 33, 1 + k * 3, 22 - k * 2);
  for (let i = 0; i < 46; i++) m.box(21 + (luck(i, s) * 9 | 0), 19 + (luck(s, i) * 10 | 0), 1, 1, 1, 1, STRAW);
  m.ball(26, 23, 1, 3, STRAW, 0.8);
  if (s & 2) { m.box(24, 20, 1, 1, 1, 9, BARK); m.box(30, 20, 1, 1, 1, 9, BARK); m.box(24, 20, 9, 7, 1, 2, '#BBC6CD'); m.box(23, 20, 8, 1, 1, 4, RED); m.box(31, 20, 8, 1, 1, 4, RED); }
  return m;
}

export function smithy(some = 0) {
  const s = some & 3, m = yard(STONE, 45);
  const top = hut(m, 3, 3, 1, 17, 14, s);
  posts(m, 19, 4, 15, 14, 14); for (let k = 0; k < 6; k++) m.box(18, 3 + k, 15 + Math.floor(k * 0.7), 17, 17 - 2 * k, 1, STRAW);
  // The forge: a brick hearth with its chimney through the roof.
  m.box(22, 5, 1, 9, 7, 6, BRICK); m.box(23, 6, 7, 7, 5, 1, DARK); for (const [x, y] of [[24, 7], [26, 8], [28, 7], [25, 9], [27, 9]]) m.set(x, y, 7, y % 2 ? '#FF7A1E' : '#FFC23D');
  m.box(23, 4, 7, 7, 2, 12, BRICK); m.box(24, 4, 19, 5, 4, 14 + (s & 1) * 3, BRICK); m.box(23, 3, 33 + (s & 1) * 3, 7, 6, 1, STONE); m.box(25, 5, 33 + (s & 1) * 3, 3, 2, 1, DARK);
  // The anvil on its block, a trough of water, and a smith.
  m.disc(24, 24, 1, 3, BARK); m.disc(24, 24, 2, 3, PINE); m.box(23, 23, 3, 3, 3, 3, IRON); m.box(20, 23, 6, 9, 3, 2, IRON); m.box(19, 24, 7, 1, 1, 1, '#868890'); m.box(24, 24, 8, 4, 1, 1, '#FF9A3A');
  folk(m, 23, 19, '#6A4A34', '#3A2A1E');
  m.box(29, 21, 1, 6, 4, 4, WOOD); m.box(30, 22, 4, 4, 2, 1, SEA);
  // What is finished hangs on a bar: axe, pick and sickle.
  for (const x of [3, 17]) m.box(x, 25, 1, 1, 1, 13, BARK); m.box(3, 25, 13, 15, 1, 1, BARK);
  m.box(6, 25, 5, 1, 1, 8, PINE); m.box(4, 25, 10, 3, 1, 3, '#C3CCD2');
  m.box(10, 25, 5, 1, 1, 8, PINE); m.box(8, 25, 11, 5, 1, 1, '#A8B3BB'); m.set(8, 25, 10, '#A8B3BB'); m.set(12, 25, 10, '#A8B3BB');
  m.box(15, 25, 9, 1, 1, 4, PINE); for (const [x, z] of [[15, 8], [16, 7], [16, 6], [16, 5], [15, 5], [14, 5]]) m.box(x, 25, z, 1, 1, 1, '#C3CCD2'); m.set(15, 25, 7, '#C3CCD2'); m.set(16, 25, 8, '#C3CCD2');
  for (let i = 0; i < 2 + s; i++) m.ball(5 + i * 4, 31, 2, 2, mixed('#2D2A30', '#494140', '#363033'));
  if (s & 2) { m.box(7, 6, 11, 4, 4, top - 6, STONE); m.box(6, 5, top + 5, 6, 6, 1, LIME); }
  return m;
}

/** A round shield that hangs on a wall or a rail and looks at +y. */
function shield(m, x, y, z, c, r = 3) {
  for (let k = -r; k <= r; k++) for (let j = -r; j <= r; j++) if (Math.hypot(j, k) <= r + 0.3) m.set(x + j, y, z + k, Math.hypot(j, k) > r - 0.8 ? IRON : j * k > 0 ? WHITE : c);
  m.set(x, y + 1, z, GOLD);
}
const spear = (m, x, y, z = 1, tall = 17) => { m.box(x, y, z, 1, 1, tall, WOOD); m.box(x, y, z + tall, 1, 1, 3, '#D5DDE2'); };

export function armoury(some = 0) {
  const s = some & 3, m = yard(STONE, 45);
  m.box(3, 3, 1, 21, 17, 3, STONE); const top = hut(m, 4, 4, 4, 19, 15, s);
  for (const x of [8, 19]) shield(m, x, 20, 10, PAINT[(s + (x > 9 ? 1 : 0)) % 4]);
  // Spears in a rack, points up, and shields that dry after painting.
  for (const x of [27, 34]) m.box(x, 8, 1, 1, 1, 11, BARK); m.box(27, 8, 10, 8, 1, 1, BARK); m.box(27, 8, 4, 8, 1, 1, BARK);
  for (let i = 0; i < 4; i++) spear(m, 28 + i * 2, 9, 1, 15 + (i + s) % 3);
  m.box(4, 27, 1, 1, 1, 7, BARK); m.box(22, 27, 1, 1, 1, 7, BARK); m.box(4, 27, 7, 19, 1, 1, PINE);
  for (let i = 0; i < 3; i++) shield(m, 7 + i * 6, 28, 5, PAINT[(i + s) % 4], 2 + (i + s & 1));
  table(m, 26, 24, 8, 6, 5); m.box(28, 26, 6, 4, 2, 2, IRON); m.set(29, 25, 6, GOLD);
  folk(m, 28, 20, PAINT[(s + 2) % 4], '#3A2A1E'); if (s & 1) barrel(m, 31, 31); else for (let k = 0; k < 3; k++) m.box(27, 32, 1 + k, 7, 3, 1, PINE);
  if (s & 2) { m.box(12, 9, top - 3, 4, 4, 8, BRICK); m.box(11, 8, top + 5, 6, 6, 1, STONE); }
  return m;
}

export function provisions(some = 0) {
  const s = some & 3, m = yard(CLAY, 45);
  // A store on four feet, so that no mouse gets in, with a ladder.
  for (const x of [5, 21]) for (const y of [5, 17]) { m.box(x, y, 1, 3, 3, 4, BARK); m.box(x - 1, y - 1, 5, 5, 5, 1, STONE); }
  hut(m, 4, 4, 6, 21, 16, s);
  for (const x of [12, 16]) beam(m, x, 27, 1, x, 20, 8, PINE); for (let k = 0; k < 4; k++) m.box(12, 26 - k * 2, 2 + k * 2, 5, 1, 1, WOOD);
  // Strings of dried apples and sausages under the eaves, bags ready to be carried.
  for (let i = 0; i < 5; i++) { m.box(5 + i * 4 + (i > 1 ? 1 : 0), 21, 12, 1, 1, 5, i % 2 ? '#A8412F' : ROPE); if (!(i % 2)) for (const z of [12, 14]) m.set(5 + i * 4 + (i > 1 ? 1 : 0), 21, z, RED); }
  for (let i = 0; i < 4 + s; i++) { const x = 27 + (i % 2) * 5, y = 8 + (i >> 1) * 6; if (y < 28) { m.box(x, y, 1, 4, 4, 4, mixed('#C99E48', '#B98B3C', '#D6AE5C')); m.box(x + 1, y + 1, 5, 2, 2, 1, RED); } }
  table(m, 3, 29, 13, 5, 4); for (let i = 0; i < 4; i++) m.box(4 + i * 3, 30, 5, 2, 2, 2, CRUST);
  barrel(m, 20, 30); if (s & 1) barrel(m, 26, 31); folk(m, 18, 25, '#FFFFFF', '#C99E48', 3);
  return m;
}

export function drill(some = 0) {
  const s = some & 3, m = yard(GRASS, 45, 6), ink = PAINT[s];
  m.box(5, 22, 0, 44, 28, 1, SAND);
  // An open hall with shields along its beam.
  posts(m, 5, 4, 34, 13, 15); roof(m, 5, 4, 16, 34, 13, s);
  for (let x = 9; x < 37; x += 7) shield(m, x, 18, 12, PAINT[((x / 7 | 0) + s) % 4]);
  m.box(6, 7, 1, 32, 3, 3, PINE);
  // Straw men to practise on, a target, and a low fence around the sand.
  for (const [x, y] of [[12, 27], [22 + s, 26]]) { m.box(x + 1, y + 1, 1, 1, 1, 4, BARK); m.box(x, y, 5, 3, 3, 5, STRAW); m.box(x - 2, y + 1, 8, 7, 1, 1, STRAW); m.box(x, y, 10, 3, 3, 3, STRAW); m.box(x, y, 6, 3, 3, 1, ROPE); }
  for (let k = 0; k <= 5; k++) for (let j = -5; j <= 5; j++) for (const z of [8 + k, 8 - k]) if (Math.hypot(j, k) < 5.4) m.set(44 + j, 25, z, [RED, WHITE, BLUE, WHITE, RED, STRAW][Math.round(Math.hypot(j, k))] || STRAW);
  for (const x of [40, 47]) m.box(x, 24, 1, 1, 1, 9, BARK);
  for (let x = 4; x < 50; x += 5) if (x < 22 || x > 30) m.box(x, 50, 1, 1, 1, 4, BARK); m.box(4, 50, 4, 17, 1, 1, PINE); m.box(34, 50, 4, 16, 1, 1, PINE);
  // Three in a row who learn to stand close together, and one who shows them.
  for (let i = 0; i < 3 + (s & 1); i++) { const x = 13 + i * 6; m.add(person(ink, '#AEB9C1'), x, 38, 1); spear(m, x + 4, 39, 1, 13); shield(m, x + 1, 41, 4, ink, 2); }
  folk(m, 26, 46, GOLD, '#3A2A1E', 2);
  for (const y of [6, 14]) m.box(44, y, 1, 1, 1, 9, BARK); m.box(44, 6, 9, 1, 9, 1, PINE); m.add(horse(), 45, 8, 1);
  m.box(51, 22, 1, 1, 1, 24, WOOD); m.box(51, 23, 17, 1, 8, 7, (a, b) => (b % 4 < 2 ? ink : WHITE)); m.set(51, 22, 25, GOLD);
  if (s & 2) bale(m, 46, 34, 1, STRAW); else barrel(m, 46, 34);
  return m;
}

export function academy(some = 0) {
  const s = some & 3, m = yard(GRASS, 45, 6), ink = PAINT[s];
  m.box(5, 27, 0, 42, 25, 1, CLAY);
  // A long white house on a stone foot, with an arcade in front.
  m.box(3, 4, 1, 48, 24, 2, STONE); m.box(5, 6, 3, 44, 15, 13, LIME); m.box(5, 6, 3, 44, 15, 2, ink);
  for (const y of [6, 20]) for (let x = 0; x < 44; x++) m.set(5 + x, y, 14, [ink, GOLD, RED, GOLD][x % 4]);
  for (const x of [9, 16, 33, 40]) { m.box(x, 20, 6, 5, 1, 7, ink); m.box(x + 1, 20, 7, 3, 1, 5, '#26364D'); m.box(x + 2, 20, 7, 1, 1, 5, WHITE); }
  for (const x of [5, 48]) for (const y of [9, 15]) { m.box(x, y, 6, 1, 4, 7, ink); m.box(x, y + 1, 7, 1, 2, 5, '#26364D'); }
  m.box(24, 20, 3, 7, 1, 11, BARK); m.box(25, 20, 3, 5, 1, 10, WOOD); m.set(28, 20, 8, GOLD);
  for (let x = 4; x < 51; x += 9) { m.box(x, 25, 3, 2, 2, 12, LIME); m.box(x, 25, 3, 2, 2, 2, ink); m.box(x, 25, 13, 2, 2, 1, GOLD); }
  m.box(3, 24, 15, 48, 4, 1, WOOD); m.box(3, 21, 16, 48, 5, 1, WOOD);
  const top = roof(m, 5, 6, 17, 44, 15, s);
  // A little tower for the bell, and for looking at the stars.
  const t = 22 + (s - 1) * 2;
  m.box(t, 9, 17, 9, 9, top - 13, LIME); m.box(t - 1, 8, top + 3, 11, 11, 1, WOOD);
  for (const x of [t, t + 8]) for (const y of [9, 17]) m.box(x, y, top + 4, 1, 1, 6, BARK);
  m.box(t + 3, 12, top + 6, 3, 3, 3, GOLD); m.box(t + 4, 13, top + 9, 1, 1, 1, BARK);
  for (let k = 0; k < 6; k++) m.box(t - 1 + k, 8 + k, top + 10 + k, 11 - 2 * k, 11 - 2 * k, 1, ink);
  // Lessons in the open: a board with the five squares that walk, and benches.
  for (const x of [17, 35]) m.box(x, 33, 1, 1, 1, 13, BARK);
  m.box(17, 33, 4, 19, 1, 10, '#2F4A3E'); m.box(17, 33, 14, 19, 1, 1, PINE); m.box(17, 33, 3, 19, 1, 1, PINE);
  for (const [a, b] of [[1, 2], [2, 1], [0, 0], [1, 0], [2, 0]]) m.box(22 + a * 3, 34, 4 + b * 3, 2, 1, 2, WHITE);
  m.box(21, 33, 3, 11, 2, 1, PINE);
  for (const y of [40, 46]) { for (const x of [13, 38]) m.box(x, y, 1, 1, 2, 2, BARK); m.box(12, y, 3, 28, 2, 1, PINE); }
  for (let i = 0; i < 4 + s; i++) folk(m, 14 + i * 4, i % 2 ? 44 : 38, PAINT[(i + s) % 4], i % 3 ? '#3A2A1E' : '#C99E48');
  if (s & 1) { m.disc(7, 40, 1, 4, STONE); m.disc(7, 40, 2, 3, LIME); beam(m, 7, 40, 3, 7, 37, 7, GOLD); } else flowers(m, 5, 38, s);
  tree(m, 48, 47, 0, 9 + (s & 2), 5); if (s & 2) flowers(m, 5, 47, s); else flowers(m, 34, 50, s);
  return m;
}

export function sports(some = 0) {
  const s = some & 3, m = yard(GRASS, 45, 7), n = FINE * 7;
  // A racing track around a ring of sand.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const far = Math.hypot(Math.max(0, Math.abs(x - 31) - 9) / 21, (y - 40) / 21);
    if (far < 1 && far > 0.7) m.set(x, y, 0, Math.abs(far - 0.85) < 0.03 ? WHITE : CLAY);
    if (Math.hypot(x - 31, y - 40) < 11.5) m.set(x, y, 0, SAND);
  }
  for (let a = 0; a < 48; a++) { const x = 31 + Math.round(Math.cos(a * Math.PI / 24) * 12), y = 40 + Math.round(Math.sin(a * Math.PI / 24) * 12); m.box(x, y, 1, 1, 1, 1, a % 4 < 2 ? PAINT[s] : WHITE); }
  // The hall: an open roof on painted posts, with rows of benches under it.
  for (let k = 0; k < 4; k++) m.box(5, 13 - k * 3, 1, 53, 3, 2 + k * 2, k % 2 ? WOOD : PINE);
  for (let x = 5; x < 58; x += 13) { m.box(x, 16, 1, 1, 2, 18, PAINT[s]); m.box(x, 16, 9, 1, 2, 1, GOLD); m.box(x, 4, 1, 1, 2, 18, BARK); }
  roof(m, 5, 4, 19, 53, 14, s);
  for (let x = 6; x < 57; x += 3) { const c = [RED, WHITE, BLUE, GOLD][(x / 3 | 0) % 4]; m.box(x, 18, 15, 2, 1, 2, c); m.set(x, 18, 14, c); }
  m.box(5, 18, 17, 53, 1, 1, ROPE);
  for (let i = 0; i < 9; i++) { const k = i % 3; m.add(person(PAINT[(i + s) % 4], i % 2 ? '#3A2A1E' : '#C99E48'), 8 + i * 5 + (s & 1), 13 - k * 3, 3 + k * 2); }
  // Two wrestlers with their arms around each other, and two runners.
  const u = 27 + s; folk(m, u, 39, RED, '#5A3A22'); folk(m, u + 5, 39, BLUE, '#C98F55'); m.box(u + 2, 40, 6, 4, 1, 2, '#E3A57C');
  const v = s & 1 ? 57 : 58; folk(m, 20 + s * 6, v - 1, GOLD, '#3A2A1E'); folk(m, 13 + s * 6, v, '#378366', '#8A3F1D');
  // Flags at both ends, and a wreath for whoever wins.
  for (const x of [3, 59]) { m.box(x, 40, 1, 1, 1, 24, WOOD); m.box(x, 41, 18, 1, 7, 6, (a, b) => (b % 4 < 2 ? PAINT[s] : WHITE)); m.set(x, 40, 25, GOLD); }
  m.box(29, 24, 1, 5, 3, 4, STONE); m.disc(31, 25, 5, 2, mixed('#5D9C3F', '#75B64F')); m.box(31, 25, 5, 1, 1, 1, GOLD);
  if (s & 2) { bale(m, 48, 23, 1, STRAW); barrel(m, 12, 24); } else barrel(m, 51, 24);
  return m;
}

// ---------- thanks of the council, which stand around the market square: 9 by 9 fine squares ----------
/** A long flag on a pole, with a sun. */
export function banner(n = 0) { const m = new Blocks(9, 9, 32), c = PAINT[n % PAINT.length]; m.box(3, 3, 0, 3, 3, 1, STONE); m.box(4, 4, 1, 1, 1, 28, WOOD); m.set(4, 4, 29, GOLD); m.box(1, 4, 27, 7, 1, 1, WOOD); m.box(1, 5, 11, 7, 1, 16, (x, y, z) => (z === 12 || z === 25 ? GOLD : x === 1 || x === 7 ? WHITE : c)); m.box(3, 5, 17, 3, 1, 5, GOLD); m.box(2, 5, 18, 5, 1, 3, GOLD); m.box(3, 5, 18, 3, 1, 3, RED); for (const x of [1, 3, 5, 7]) m.set(x, 5, 10, GOLD); return m; }
/** A carved post with painted rings and a small roof. */
export function post(n = 0) { const m = new Blocks(9, 9, 28); m.disc(4, 4, 0, 3, STONE); m.box(3, 3, 1, 3, 3, 19, WOOD); for (let z = 4, k = n; z < 18; z += 4, k++) { m.box(2, 2, z, 5, 5, 1, PAINT[k % PAINT.length]); m.box(3, 5, z + 1, 3, 1, 2, k % 2 ? GOLD : WHITE); } m.box(1, 1, 20, 7, 7, 1, DARK); m.box(2, 2, 21, 5, 5, 2, RED); m.box(3, 3, 23, 3, 3, 2, DARK); m.set(4, 4, 25, GOLD); return m; }
/** A lantern of amber glass on a tall post. */
export function lantern() { const m = new Blocks(9, 9, 24); m.box(3, 3, 0, 3, 3, 1, STONE); m.box(4, 4, 1, 1, 1, 14, WOOD); m.box(2, 2, 14, 5, 5, 1, DARK); m.box(3, 3, 15, 3, 3, 4, '#FFC24A'); for (const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]]) m.box(x, y, 15, 1, 1, 4, DARK); m.box(2, 2, 19, 5, 5, 1, DARK); m.box(3, 3, 20, 3, 3, 1, RED); m.set(4, 4, 21, GOLD); return m; }
/** A wreath of flowers on a stand. */
export function wreath(n = 0) { const m = new Blocks(9, 9, 20); m.box(4, 3, 0, 1, 1, 9, WOOD); m.box(2, 3, 0, 1, 1, 3, WOOD); m.box(6, 3, 0, 1, 1, 3, WOOD); for (let a = 0; a < 20; a++) { const x = Math.round(4 + Math.cos(a * 0.314) * 3.6), z = Math.round(11 + Math.sin(a * 0.314) * 3.6); m.box(x, 4, z, 1, 2, 1, a % 3 === 0 ? PAINT[(n + a) % PAINT.length] : a % 3 === 1 ? '#5D9C3F' : WHITE); } m.box(3, 5, 5, 1, 1, 3, RED); m.box(5, 5, 5, 1, 1, 3, RED); return m; }
// ---------- decorations that neighbours leave on market days: 9 by 9 fine squares ----------
/** A crown of ears on a pole, with ribbons. */
export function sheaf(n = 0) { const m = new Blocks(9, 9, 20); m.box(4, 4, 0, 1, 1, 9, WOOD); m.box(3, 3, 9, 3, 3, 4, '#D9A441'); m.box(2, 2, 13, 5, 5, 2, '#F0C75E'); m.box(1, 1, 15, 2, 2, 2, '#F0C75E'); m.box(6, 1, 15, 2, 2, 2, '#F0C75E'); m.box(1, 6, 15, 2, 2, 2, '#F0C75E'); m.box(6, 6, 15, 2, 2, 2, '#F0C75E'); m.box(3, 3, 11, 3, 3, 1, PAINT[n % PAINT.length]); m.box(5, 6, 6, 1, 1, 5, PAINT[n % PAINT.length]); m.box(3, 6, 7, 1, 1, 4, WHITE); return m; }
/** A wooden tub full of flowers. */
export function tub(n = 0) { const m = new Blocks(9, 9, 12); m.box(1, 1, 0, 7, 7, 4, WOOD); m.box(1, 1, 2, 7, 7, 1, WHITE); m.box(1, 1, 4, 7, 7, 2, '#5D9C3F'); for (const [k, [x, y]] of [[1, 1], [4, 1], [7, 2], [2, 4], [5, 4], [7, 6], [1, 7], [4, 7]].entries()) m.box(x, y, 6, 1, 1, 2 + (k % 2), k % 3 ? PAINT[(n + k) % PAINT.length] : WHITE); return m; }
/** A birdhouse on a post. */
export function birds(n = 0) { const m = new Blocks(9, 9, 20); m.box(4, 4, 0, 1, 1, 9, WOOD); m.box(2, 2, 9, 5, 5, 5, WHITE); m.box(4, 6, 11, 1, 1, 2, '#3A2A20'); m.box(4, 7, 10, 1, 1, 1, WOOD); for (let k = 0; k < 4; k++) m.box(1 + k, 1, 14 + k, 7 - 2 * k, 7, 1, PAINT[n % PAINT.length]); return m; }
/** A painted cart wheel that leans on a post. */
export function spokes(n = 0) { const m = new Blocks(9, 9, 14); m.box(4, 3, 0, 1, 1, 10, WOOD); for (let a = 0; a < 24; a++) m.box(Math.round(4 + Math.cos(a * 0.262) * 4), 4, Math.round(5 + Math.sin(a * 0.262) * 4), 1, 1, 1, PAINT[n % PAINT.length]); for (let k = -3; k <= 3; k++) { m.box(4 + k, 4, 5, 1, 1, 1, WHITE); m.box(4, 4, 5 + k, 1, 1, 1, WHITE); } m.box(4, 4, 5, 1, 2, 1, '#F0C75E'); return m; }
