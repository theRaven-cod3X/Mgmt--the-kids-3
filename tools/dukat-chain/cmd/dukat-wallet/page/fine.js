// The big world seen from close by. One square of the world is drawn as 9 by 9 fine ones, and whoever lives there as a picture
// with smooth lines that stays sharp at every size. Only pictures: the chain, the walk and the fights count in the big squares.
// The world drawn with Godot shows the same pictures (scripts/godot-pictures.cjs), and art.js has them as 8 by 8 dots. The names
// are the first ones, from the older Greek tables: what each is called now is in names.js.

export const FINE = 9; // fine squares along the side of one square
export const PATCH = 16; // squares along the side of a piece of finely drawn ground
const LINE = '#24130A', SKIN = '#F0B78A', WHITE = '#FFFFFF', STONE = '#B4BAC2', DARK = '#5C6670';

// ---------- the pictures: 48 points each way, feet near the bottom ----------

/** Tools to paint with: `o` an oval, `s` a shape and `l` a line from an SVG path, `e` eyes. */
function brush(p) {
  const outline = (w = 1.7) => { p.lineWidth = w; p.strokeStyle = LINE; p.stroke(); };
  return {
    o: (c, x, y, a, b = a, turn = 0, line = true) => { p.beginPath(); p.ellipse(x, y, a, b, turn, 0, 7); p.fillStyle = c; p.fill(); if (line) outline(); },
    s: (c, d, line = true) => { const path = new Path2D(d); p.fillStyle = c; p.fill(path); if (line) { p.lineWidth = 1.7; p.strokeStyle = LINE; p.stroke(path); } },
    l: (c, w, d) => { p.lineWidth = w; p.strokeStyle = c; p.stroke(new Path2D(d)); },
    e: (...at) => { for (const [x, y, r = 1.5] of at) { p.beginPath(); p.ellipse(x, y, r, r * 1.2, 0, 0, 7); p.fillStyle = LINE; p.fill(); } },
  };
}
const legs = (b, c, ...xs) => { for (const x of xs) b.s(c, `M${x - 2.6} 33 L${x - 2.2} 44 L${x + 2.2} 44 L${x + 2.6} 33 Z`); };
const paws = (b, c, y, ...xs) => { for (const x of xs) b.o(c, x, y, 2.6, 2); };
const heads = (b, c, eye, ...at) => { for (const [x, y] of at) { b.o(c, x, y, 5.6, 5); b.o(c, x + 4.4, y + 1.6, 3.6, 2.8); b.o(eye, x + 0.5, y - 1.4, 1.5, 1.8, 0, false); } };
const pillars = (b, c, top, foot, ...xs) => { for (const x of xs) { b.s(c, `M${x - 2.2} ${top} H${x + 2.2} V${foot} H${x - 2.2} Z`); b.l('#0002', 1, `M${x + 0.8} ${top + 1} V${foot - 1}`); } };
/** Somebody from the shoulders up, for the gods. */
function bust(b, coat, hair, how) {
  if (how === 'long') b.s(hair, 'M12 20 Q10 7 24 7 Q38 7 36 20 L38 38 H10 Z');
  if (how === 'bun') b.o(hair, 24, 6, 6, 4.6);
  b.s(coat, 'M4 48 Q6 35 24 35 Q42 35 44 48 Z'); b.l('#FFC857', 2, 'M15 37 L31 48');
  b.s(SKIN, 'M20 30 H28 V37 Q24 40 20 37 Z'); b.o(SKIN, 24, 21, 10, 11.4);
  if (how === 'beard') b.s(hair, 'M14 20 Q13 40 24 42 Q35 40 34 20 Q31 28 24 26 Q17 28 14 20 Z');
  b.s(hair, 'M13.4 20 Q12 7 24 7.4 Q36 7 34.6 20 Q32 13 24 13.4 Q16 13 13.4 20 Z');
  b.e([20, 20.4], [28, 20.4]); b.l(LINE, 1.4, 'M24 21 L23 24.4 H25 M21 28.6 Q24 30.6 27 28.6');
}
const SHOWS = {
  player(b) {
    b.s('#B8302F', 'M15 22 Q10 34 12 43 L22 42 Z'); // the cloak
    legs(b, '#EFE3D0', 20, 28); b.s('#6E4526', 'M16.6 38 H22.6 V44.4 H15.4 Z M25.4 38 H31.4 L32.6 44.4 H25.4 Z');
    b.s(WHITE, 'M16 22 Q24 19 32 22 L34 37 Q24 40 14 37 Z'); b.l('#D9434A', 2, 'M24 21 V31 M14.6 35.4 Q24 38.4 33.4 35.4');
    b.l('#3B7EA8', 2.8, 'M15.5 31 Q24 33.5 32.5 31');
    b.s(WHITE, 'M32 23 L37 31 L34.5 33 L30 27 Z'); b.o(SKIN, 36, 31.4, 2, 2); b.l('#8A5A33', 2.4, 'M37.5 17 V44');
    b.o(SKIN, 24, 14.5, 8, 8.4); b.e([21.4, 15], [27, 15]); b.l(LINE, 1.3, 'M22 19 Q24 20.4 26 19');
    b.s('#6E4526', 'M15 15 Q14 9 18 9 H30 Q34 9 33 15 L31 11 H17 Z'); b.s('#D9434A', 'M16 10 Q17 0 25 0 Q32 1 32 10 Z'); b.s('#8A5A33', 'M14.6 11.6 Q24 7 33.4 11.6 L33 7.6 Q24 4 15 7.6 Z');
  },
  satyr(b) {
    // the Škriatok: a small house spirit with a red hat and too much hair
    legs(b, '#7A5B3A', 20, 28); b.s('#6E8F4A', 'M13 27 Q24 22 35 27 L37 40 Q24 44 11 40 Z'); b.l('#D9A13A', 2, 'M12 35 Q24 38 36 35');
    b.s('#6E8F4A', 'M33 27 L42 22 L43.6 26 L35 33 Z'); b.o(SKIN, 43, 23.6, 2.4, 2.4); b.l('#8A5A33', 2.6, 'M43 10 V42'); b.s('#D9A13A', 'M39 42 L43 34 L47 42 Q43 45 39 42 Z');
    b.o(SKIN, 24, 18, 9, 8.4); b.s(SKIN, 'M15.6 16 L7 13 L14 21 Z M32.4 16 L41 13 L34 21 Z'); b.s('#F6F1E7', 'M14.4 19 Q14 33 24 36 Q34 33 33.6 19 Q29 24 24 22.6 Q19 24 14.4 19 Z');
    b.s('#D9434A', 'M13 13.6 Q17 6 22 -1 Q31 -2 37 4 Q31 3 30.4 6 Q34 9 35 13.6 Q24 9.6 13 13.6 Z'); b.o('#E98A6A', 24, 19.6, 2.6, 2.2); b.e([20.4, 16.6], [27.6, 16.6]); b.l(LINE, 1.6, 'M18 13.8 L22 15 M30 13.8 L26 15');
  },
  centaur(b) {
    b.l('#5A3A22', 4, 'M43 26 Q47 32 45 40'); for (const x of [16, 22, 36, 41]) { b.s('#B27A45', `M${x - 2.4} 32 L${x - 1.8} 44 H${x + 1.8} L${x + 2.4} 32 Z`); b.l('#5A3A22', 3, `M${x - 1.6} 43.4 H${x + 1.6}`); }
    b.o('#C98F55', 30, 29, 14, 7.4); b.s(SKIN, 'M13 14 Q19 12 24 15 L26 28 Q19 32 14 28 Z'); b.l('#D9434A', 2.6, 'M14 17 L25 26');
    b.l('#8A5A33', 2.2, 'M5 6 Q0 18 5 30'); b.l('#FFF2D8', 1, 'M5 6 V30'); b.s(SKIN, 'M14 16 L5 17.4 L5 20.4 L15 21 Z');
    b.o(SKIN, 18.5, 8.6, 6.4, 6.8); b.s('#5A3A22', 'M12 9 Q11 1 19 1 Q27 1 26 12 L23.5 6.5 Q17 7 12 9 Z'); b.s('#5A3A22', 'M12.6 11 Q14 18 18 17.6 Q22 17 24 11 Q18 14 12.6 11 Z'); b.e([16, 9], [21, 9]);
  },
  minotaur(b) {
    // the Turoň: a carnival mask of wood with a snapping jaw, under a shaggy coat
    legs(b, '#5A3A22', 18, 30); b.s('#8A6A45', 'M9 22 Q24 12 39 22 L42 40 L37 37 L34 42 L29 38 L24 43 L19 38 L14 42 L11 37 L6 40 Z');
    for (const [x, c] of [[13, '#D9434A'], [18, '#FFC857'], [24, '#3B7EA8'], [30, '#FFC857'], [35, '#D9434A']]) b.l(c, 2, `M${x} 24 Q${x + 1} 30 ${x - 1} 36`);
    b.s('#EFE3D0', 'M15 9 Q3 10 4 -1 Q9 5 18 4 Z M33 9 Q45 10 44 -1 Q39 5 30 4 Z'); b.s('#A8431F', 'M14 5 Q24 0 34 5 L31 20 Q24 23 17 20 Z'); b.s('#7E1F2B', 'M17.6 21 Q24 25 30.4 21 L29 28 Q24 30.6 19 28 Z');
    b.l(WHITE, 2, 'M18.6 21.6 L20 23.4 L21.6 21.8 L23.2 23.8 L24.8 21.8 L26.4 23.6 L29.4 21.4'); b.o('#FFD23F', 19.8, 10.4, 2.6, 2.6); b.o('#FFD23F', 28.2, 10.4, 2.6, 2.6); b.e([20, 10.6, 1.2], [28, 10.6, 1.2]); b.o('#FFC857', 24, 32.6, 3, 3); b.l(LINE, 1.4, 'M24 33 V36');
  },
  cyclops(b) {
    // Licho: tall, thin and one-eyed
    legs(b, '#7E8A78', 20, 28); b.s('#4B4760', 'M16 20 Q24 15 32 20 L37 41 L32 37.6 L28 42 L24 38 L19 42 L16 37.6 L11 41 Z'); b.l('#6A6588', 1.6, 'M20 24 L18 36 M28 24 L30 36');
    b.s('#7E8A78', 'M17 20 Q7 26 5 38 L2 42 L6 41.6 L8 44 L10 39 Q12 30 19 27 Z M31 20 Q41 26 43 38 L46 42 L42 41.6 L40 44 L38 39 Q36 30 29 27 Z');
    b.o('#97A48E', 24, 11.6, 9, 11); b.s('#33304A', 'M14 14 Q12 -1 24 -1 Q36 -1 34 14 L38 24 L32 19 Q34 8 24 6 Q14 8 16 19 L10 24 Z'); b.o(WHITE, 24, 11, 5, 4.6); b.o('#C9A227', 24, 11.4, 2.8, 2.8); b.e([24, 11.4, 1.4]); b.l(LINE, 2, 'M18.4 6.6 Q24 4.6 29.6 6.6 M20.6 19 Q24 17.4 27.4 19');
  },
  harpy(b) {
    // the Poludnica: a woman in white in a whirl of dust, with a sickle
    b.l('#C9A66B', 3, 'M8 42 Q24 48 40 42 M4 36 Q24 43 44 36'); b.s('#F6F1E7', 'M18 21 Q24 18 30 21 L37 34 Q34 42 24 43 Q14 42 11 34 Z'); b.l('#E3C184', 2.4, 'M9 31 Q22 38 41 29 M13 38 Q26 43 38 36'); b.l('#D9434A', 2, 'M18.4 27 Q24 29 29.6 27');
    b.s('#F6F1E7', 'M29 21 L39 15 L41 18.4 L31 27 Z M19 21 L8 26 L9.6 29.4 L18 27 Z'); b.o(SKIN, 40.4, 16, 2, 2); b.l(LINE, 4.4, 'M41 16 Q47 11 43 3 Q38 -1 33 3'); b.l('#D7DCE2', 2.4, 'M41 16 Q47 11 43 3 Q38 -1 33 3');
    b.s('#E9B23C', 'M15 13 Q14 3 24 3 Q34 3 33 13 L36 25 L31 21 H17 L10 25 Z'); b.o(SKIN, 24, 13.6, 7, 7.6); b.s('#E9B23C', 'M17 12 Q18 5 24 5.6 Q30 5 31 12 Q24 8.6 17 12 Z'); b.e([21.4, 14], [26.6, 14]); b.l(LINE, 1.4, 'M21.5 18.6 Q24 17.4 26.5 18.6 M19.6 11.6 L22.6 12.6 M28.4 11.6 L25.4 12.6');
    for (const [x, y, t] of [[15, 6, -0.8], [20, 2, -0.3], [28, 2, 0.3], [33, 6, 0.8]]) b.o('#FFC857', x, y, 1.6, 3.4, t);
  },
  hoplite(b) {
    // a sworn guard of the lord's retinue: pointed helmet, mail and a long round-topped shield
    legs(b, '#6E4526', 20, 29); b.s('#B8302F', 'M15 31 H34 L36 39 H13 Z'); b.s('#9AA3AD', 'M16 20 Q24 17 33 20 L33 34 Q24 36 16 34 Z'); b.l('#6B737D', 1, 'M17 23.6 Q24 26 32 23.6 M17 27 Q24 29.4 32 27 M17 30.4 Q24 32.8 32 30.4');
    b.l('#8A5A33', 2.4, 'M40 6 V44'); b.s(STONE, 'M40 -1 L43 6 L40 10 L37 6 Z'); b.s('#9AA3AD', 'M32 21 L41 25 L40 28.4 L31 27 Z'); b.o(SKIN, 40, 26.6, 2, 2);
    b.o(SKIN, 24.5, 15, 6.8, 7.4); b.s('#6E4526', 'M18 17 Q18 25 24.5 25.4 Q31 25 31 17 Q24.5 20.6 18 17 Z'); b.s('#AEB6C4', 'M16.6 12.6 Q18 3 24.5 -2 Q31 3 32.4 12.6 Z'); b.s('#D9A13A', 'M16 14 V11 Q24.5 8 33 11 V14 Q24.5 11 16 14 Z'); b.l('#D9A13A', 2, 'M24.5 12 V17'); b.e([21.6, 15.4], [27.4, 15.4]);
    b.s('#B8302F', 'M4 21 Q12 15 20 21 Q20 34 12 42 Q4 34 4 21 Z'); b.l('#FFC857', 1.8, 'M12 18.6 V40 M5 27 H19'); b.o('#D7DCE2', 12, 27, 3, 3);
  },
  gate(b) {
    // a wooden temple with a steep roof and crossed beams at its ends
    b.s('#B9B2A5', 'M3 44 V40.6 H45 V44 Z'); b.s('#A8713F', 'M9 21 H39 V40.6 H9 Z'); b.l('#7A4E2C', 1.2, 'M9 25 H39 M9 29 H39 M9 33 H39 M9 37 H39'); b.s('#5A3A22', 'M18.6 40.6 V29 Q24 23 29.4 29 V40.6 Z'); b.s('#FFC857', 'M20.6 40.6 V30 Q24 26 27.4 30 V40.6 Z', false);
    b.s('#7A4E2C', 'M9 20 H12.4 V41 H9 Z M35.6 20 H39 V41 H35.6 Z'); b.s('#8E3B26', 'M3 23 L24 3 L45 23 L40 24.4 L24 10 L8 24.4 Z'); b.s('#C98F55', 'M11 22 L24 10 L37 22 Z'); b.l(LINE, 4.6, 'M20 -1 L28 8 M28 -1 L20 8'); b.l('#C98F55', 2.4, 'M20 -1 L28 8 M28 -1 L20 8'); b.o('#FFC857', 24, 17, 2.6, 2.6);
  },
  camp(b) {
    b.l('#8A5A33', 2, 'M24 12 V0.5'); b.s('#D9434A', 'M24 1 Q30 -1 36 3 Q30 5 24 7 Z'); b.s('#F6E9CF', 'M24 8 L45 41 Q24 46 3 41 Z'); b.s('#E2CFA6', 'M24 8 L45 41 Q38 43.4 31 44 Z', false);
    b.l('#D9434A', 2.6, 'M17.4 19 Q24 21.6 30.6 19 M10.6 29.6 Q14 31 17 31.4 M31 31.4 Q34 31 37.4 29.6'); b.s('#5A3A22', 'M24 21 L31.4 44 Q24 45 16.6 44 Z'); b.s('#FFC857', 'M24 28 L27.6 44 H20.4 Z', false); b.l(LINE, 1.7, 'M24 8 L45 41 M24 8 L3 41');
  },
  asleep(b) {
    b.o('#3B7EA8', 24, 38, 22, 7); b.s('#8FA3AD', 'M10 38 L24 15 L38 38 Q24 42 10 38 Z'); b.s('#5C7683', 'M24 24 L29 39.4 H19 Z'); b.l('#BFE3EA', 1.8, 'M5 38 Q10 35 15 38 T25 38 T35 38 T44 38 M12 42.4 Q17 40 22 42.4 T33 42.4'); b.o('#BFE3EA', 33, 14, 2, 2); b.o('#BFE3EA', 36, 8, 1.4, 1.4);
  },
  cypress(b) { b.s('#7A4E2C', 'M22 38 H26 V45 H22 Z'); b.s('#2C7A49', 'M24 0 Q35 20 33 34 Q30 41 24 41 Q18 41 15 34 Q13 20 24 0 Z'); b.s('#3E9B5F', 'M23 5 Q17 20 18 33 Q21 37 24 36 Q20 22 23 5 Z', false); b.l('#7CC78A', 1.2, 'M21 16 Q19.6 22 20 28 M27 20 Q29 26 28 33'); },
  olive(b) { b.s('#8A6A45', 'M21 28 Q19 38 15 44.6 H31 Q27 38 28 28 Z'); b.s('#6E8F4A', 'M24 6 Q34 3 38 11 Q46 14 42 23 Q42 32 32 31 Q24 36 16 31 Q6 32 6 23 Q2 14 11 11 Q14 4 24 6 Z'); b.s('#93B25F', 'M22 9 Q13 7 12 14 Q6 17 9 22 Q16 25 20 20 Q28 20 28 14 Q27 9 22 9 Z', false); for (const [x, y] of [[15, 26], [31, 25], [36, 17], [25, 27], [19, 12]]) b.o('#4A5530', x, y, 1.5, 2, 0, false); },
  ruin(b) { // a lone gatepost and a broken wall of the lost empire
    b.o('#CFC8BA', 24, 41, 20, 4.6); b.s('#B9B2A5', 'M4 41 V29 L8 27 L11 30 L15 28.6 V41 Z M28 41 V33 L32 31 L36 34 L41 32 L43 41 Z'); b.l('#857D70', 1.2, 'M4 35 H15 M9 30 V35 M29 37 H42 M35 34 V37'); b.s('#9A6B3F', 'M18 41 V9 L21 5 L24.6 10 V41 Z'); b.l('#6E4526', 1.3, 'M18.6 15 L24 20 M24 15 L18.6 20 M18.6 24 L24 29 M24 24 L18.6 29'); b.l('#5F8F45', 2, 'M16 40 Q17 34 19 31 M38 40 Q36 35 37 31');},
  stone(b) { b.s('#A8A196', 'M5 40 Q4 28 14 23 Q24 17 31 25 Q43 27 43 40 Q24 46 5 40 Z'); b.s('#CFC8BA', 'M10 31 Q14 24 22 24 Q26 24 28 27 Q20 28 17 34 Q12 35 10 31 Z', false); b.l('#7D766B', 1.4, 'M30 28 Q27 34 30 41 M36 33 L40 36'); },
  wave(b) { b.l('#D8EEF6', 2, 'M5 22 Q11 16 17 22 T29 22'); b.l('#A9D2E4', 1.8, 'M20 33 Q26 28 32 33 T44 33'); },
  reed(b) { b.l('#5F8F45', 2, 'M12 44 Q12 30 8 20 M17 44 V16 M24 44 Q26 30 31 22 M31 44 Q31 34 37 30 M21 44 Q20 36 22 30'); for (const [x, y, t] of [[8, 17, -0.3], [17, 12, 0], [32, 18, 0.4]]) b.o('#8A5A33', x, y, 2.2, 5, t); },
  farm(b) { b.s('#A8794B', 'M3 14 L45 14 L47 42 L1 42 Z'); b.l('#8A5F38', 1.4, 'M3 21 H46 M2.4 28 H46.6 M2 35 H47'); for (const y of [19, 26, 33, 40]) for (let x = 6; x < 45; x += 5.4) { b.l('#7D8F35', 1.4, `M${x} ${y} V${y - 6}`); b.o('#FFC857', x, y - 7.4, 1.7, 3, 0.15, false); } b.l('#7A4E2C', 2, 'M24 36 V8 M17 14 H31'); b.o('#E9B23C', 24, 8, 3.4, 3); },
  workshop(b) { b.s(DARK, 'M33 4 H40 V18 H33 Z'); b.o('#E8E4DC', 38, 0.5, 3, 2.4, 0, false); b.s('#F6E9CF', 'M7 20 H41 V43 H7 Z'); b.s('#D8733A', 'M3 21 L11 8 H37 L45 21 Z'); b.l('#A64E22', 1.3, 'M12 20 L17 9 M20 20 L22 9 M28 20 L27 9 M36 20 L32 9'); b.s('#5A3A22', 'M11 43 V29 Q16 24 21 29 V43 Z'); b.s('#FF9A3C', 'M13.6 43 V33 Q16 30 18.4 33 V43 Z', false); b.s('#FFC857', 'M27 27 H36 V34 H27 Z'); b.l(LINE, 1.4, 'M31.5 27 V34'); b.s(DARK, 'M25 38 H37 L34 41 V43 H28 V41 Z'); },
  wall(b) { b.s('#B9B2A5', 'M1 18 H8 V22 H14 V18 H21 V22 H27 V18 H34 V22 H40 V18 H47 V42 H1 Z'); b.l('#857D70', 1.3, 'M1 27 H47 M1 32 H47 M1 37 H47 M9 22 V27 M20 27 V32 M31 22 V27 M42 27 V32 M9 32 V37 M31 32 V37 M20 37 V42 M42 37 V42'); b.s('#D9434A', 'M20 28 H28 V37 L24 34 L20 37 Z'); },
  watchtower(b) { b.s('#CFC8BA', 'M15 20 H33 L36 44 H12 Z'); b.l('#978F82', 1.3, 'M14.6 27 H33.8 M14 33 H34.6 M13 39 H35.4 M21 20 V27 M28 27 V33 M20 33 V39'); b.s('#8A5A33', 'M11 13 H37 V20 H11 Z'); b.s('#FFC857', 'M16 8 H32 V13 H16 Z'); b.s('#D9434A', 'M10 9 L24 -0.5 L38 9 Z'); b.s('#3A2A1C', 'M21.6 44 V36 Q24 33 26.4 36 V44 Z'); },
  shrine(b) { b.s('#B9B2A5', 'M9 44 V40.6 H39 V44 Z'); b.s('#A8713F', 'M21 22 H27 V40.6 H21 Z'); b.s('#C98F55', 'M12 9 H36 V25 H12 Z'); b.s('#5A3A22', 'M16 12 H32 V24 H16 Z'); b.o('#FFC857', 24, 18, 4, 4); b.s('#8E3B26', 'M7 11 L24 -1 L41 11 L37 13 L24 4 L11 13 Z'); b.l('#5F8F45', 2, 'M12 40 Q13 35 16 32 M36 40 Q35 35 32 33'); b.o('#D9434A', 16, 31, 2, 2, 0, false); b.o('#7FA6DE', 32, 32, 2, 2, 0, false);},
  lair(b) { b.s('#8B8377', 'M2 44 Q1 26 11 19 Q14 6 25 7 Q36 6 38 18 Q48 26 46 44 Z'); b.s('#B3AB9E', 'M9 27 Q13 20 16 19 Q17 11 25 11 Q19 16 18 22 Q12 25 9 27 Z', false); b.s('#1A0F18', 'M13 44 Q11 22 24 21 Q37 22 35 44 Z'); b.s('#E8E4DC', 'M17 24.6 L19 31 L21.4 22.6 Z M27 22.6 L29.4 31 L31.4 24.6 Z'); b.o('#FFD23F', 20, 34, 2, 1.5, 0.3, false); b.o('#FFD23F', 28, 34, 2, 1.5, -0.3, false); b.o('#EDE8DE', 9, 43, 3, 2); b.l('#EDE8DE', 2.2, 'M36 43 L43 41'); },
  // the animals
  Tortoise(b) { // the hedgehog
    paws(b, '#C98F55', 41.6, 14, 24, 33); b.s('#6E4526', 'M5 38 L1 33 L6 32 L2 26 L8 26 L6 19 L12 21 L13 14 L18 18 L22 11 L25 17 L31 13 L32 19 L38 19 L36 25 L41 28 Q40 38 34 40 Q18 43 5 38 Z'); b.l('#B27A45', 1.6, 'M12 32 L9 28 M18 34 L15 28 M18 26 L16 21 M25 33 L22 27 M26 25 L24 20 M31 29 L30 23'); b.s('#E3BE8C', 'M31 28 Q38 24 42 31 L47 34.6 Q45 38 38 39.6 Q30 40 29 35 Q29 30 31 28 Z'); b.o(LINE, 46.4, 34.4, 1.6, 1.5, 0, false); b.e([39, 31.4]); b.o('#E3BE8C', 32.4, 28, 2.6, 2.6); b.o('#D9434A', 19, 12, 3.6, 3.4); b.l('#5F8F45', 1.4, 'M19 9 Q20 6 22 5.6');},
  Bee(b) { b.o('#D8EEF6', 17, 13, 6.4, 10, -0.5); b.o('#D8EEF6', 29, 13, 6.4, 10, 0.4); b.o('#FFC857', 24, 28, 15, 10.4); b.s(LINE, 'M18 18.8 Q15.6 28 18 37.4 L22.6 38.2 Q20.4 28 22.6 17.8 Z M28 18 Q25.8 28 28 38 L32.6 36.4 Q31 28 32.6 19.4 Z', false); b.s(LINE, 'M8.6 26 L2 29 L9 31 Z'); b.o('#FFC857', 38, 26, 6.4, 6.4); b.e([40, 25, 1.7]); b.l(LINE, 1.6, 'M40 20 Q42 14 46 14 M37 20 Q38 14 41 12'); },
  Hare(b) { b.s('#EFE3D0', 'M27 16 Q22 2 26 0 Q31 2 31 15 Z M34 15 Q36 1 40 1 Q43 5 38 17 Z'); b.l(SKIN, 2.4, 'M28 12 Q26 6 27 4 M36.6 12 Q38 6 39.4 5'); b.o(WHITE, 6.6, 32, 4, 4); b.o('#EFE3D0', 20, 33, 13.4, 10); b.o('#EFE3D0', 13.4, 37, 7.4, 6.4); paws(b, '#EFE3D0', 43, 15, 29); b.o('#EFE3D0', 33, 21, 8, 7.4); b.e([35, 20]); b.o('#E98A8A', 40.4, 22, 1.5, 1.2, 0, false); b.l(LINE, 1, 'M38 24.4 L45 23.6 M38 25.4 L44 27'); },
  Seal(b) { // the otter
    b.s('#6B4A30', 'M12 32 Q2 34 0 44 Q8 44 17 39 Z'); paws(b, '#6B4A30', 43, 16, 22, 34, 39); b.s('#8A6241', 'M11 36 Q13 26 25 25 Q30 24 32 16 L43 18 Q45 30 41 39 Q30 44 16 42 Q10 41 11 36 Z'); b.s('#E3C9A2', 'M35 23 L42 23 Q43 32 38 38 Q32 39 30 36 Q35 31 35 23 Z', false); b.o('#8A6241', 30, 8, 2.4, 2.4); b.o('#8A6241', 37, 13, 8.6, 7.6); b.o('#E3C9A2', 41, 16, 5, 4); b.o(LINE, 44, 13.8, 2, 1.5, 0, false); b.e([37.6, 11.4]); b.l(LINE, 1, 'M40 17 L34 18 M40 18.4 L35 21'); b.l('#8FB9CE', 2, 'M4 46 Q9 43 14 46 T24 46 T34 46 T44 46');},
  Goat(b) { for (const x of [15, 20, 32, 37]) { b.s('#E8E0D2', `M${x - 1.9} 32 L${x - 1.5} 44 H${x + 1.5} L${x + 1.9} 32 Z`); b.l(LINE, 2.4, `M${x - 1.2} 43.6 H${x + 1.2}`); } b.s('#F6F1E7', 'M12 24 Q26 17 40 24 Q44 34 36 36 Q24 39 14 35 Q9 31 12 24 Z'); b.s('#F6F1E7', 'M40 24 L45 19 L43 28 Z'); b.s('#A8946F', 'M12 9 Q15 0 25 3 Q19 5 17 11 Z M8.6 9 Q9 0 18 0 Q13 4 13 10 Z'); b.s('#F6F1E7', 'M5 17 Q6 9 13 9 Q20 10 20 19 L18 27 L12 25 Q6 23 5 17 Z'); b.s('#D9CDB8', 'M8 22.6 L9.6 31 L13 24.6 Z'); b.e([12, 15], [6.4, 18.6, 1]); b.s('#E8E0D2', 'M17 12 L24 13 L18.6 17 Z'); },
  Frog(b) { b.s('#3E9B5F', 'M9 30 Q0 36 5 43 L15 43 Z M39 30 Q48 36 43 43 L33 43 Z'); b.s('#5DB56A', 'M8 24 Q24 10 40 24 Q45 38 36 42 Q24 45 12 42 Q3 38 8 24 Z'); b.s('#D6EFB4', 'M13 32 Q24 38 35 32 Q36 41 24 42 Q12 41 13 32 Z', false); b.o('#5DB56A', 14, 17, 6, 6); b.o('#5DB56A', 34, 17, 6, 6); b.o(WHITE, 14, 16.6, 3.6, 3.6); b.o(WHITE, 34, 16.6, 3.6, 3.6); b.e([14.6, 16.8, 1.8], [33.4, 16.8, 1.8]); b.l(LINE, 1.8, 'M12 29 Q24 36 36 29'); b.l('#3E9B5F', 1.6, 'M9 44 L13 41 L16 44 M32 44 L35 41 L39 44'); },
  Ant(b) { b.l(LINE, 2, 'M22 28 L14 38 L11 44 M25 29 L24 44 M28 28 L35 37 L37 44 M22 24 L14 17 L9 19 M28 24 L33 16 L37 14 M41 18 Q43 9 47 9 M38 17 Q38 8 42 5'); b.o('#8E2F2A', 11, 27, 9.4, 7.6, -0.2); b.o('#B8473C', 25, 27, 6, 5); b.o('#B8473C', 38, 23, 7, 6.6); b.o('#E88A78', 8.6, 24, 3.4, 1.8, -0.3, false); b.o(WHITE, 40.4, 21, 2.2, 2.4); b.e([41, 21.4, 1.2]); b.l(LINE, 1.6, 'M43 27 L47 29 M41.6 28.4 L44 32'); },
  Owl(b) { b.s('#8A5A33', 'M11 12 L11 1 L19 7 H29 L37 1 V12 Q42 26 36 38 Q24 46 12 38 Q6 26 11 12 Z'); b.s('#F0D9B0', 'M17 25 Q24 21 31 25 Q34 36 24 41 Q14 36 17 25 Z'); b.l('#A8764A', 1.5, 'M20 29 L22 31 L24 29 L26 31 L28 29 M21 34 L24 36.4 L27 34'); b.s('#6E4526', 'M11 19 Q4 30 11 37 Q15 30 14 21 Z M37 19 Q44 30 37 37 Q33 30 34 21 Z'); b.o('#FFE08A', 17.6, 15, 6, 6); b.o('#FFE08A', 30.4, 15, 6, 6); b.e([18, 15, 2.8], [30, 15, 2.8]); b.s('#F2A33A', 'M22 18 H26 L24 23.4 Z'); b.l('#F2A33A', 2.4, 'M18 42.6 V45 M21 43 V45.4 M27 43 V45.4 M30 42.6 V45'); },
  Raven(b) { b.l('#F2A33A', 2, 'M24 37 V44 M29 36 V44 M21 45 L24 43.6 L27 45 M27 45 L29 43.6 L33 45'); b.s('#2B2A40', 'M46 36 L36 23 Q34 13 26 10 Q24 4 17 5 Q10 6 10 13 Q10 22 15 30 Q20 38 30 37 Z'); b.s('#454466', 'M22 20 Q34 19 40 32 Q30 35 24 30 Q20 26 22 20 Z'); b.l('#6C6B94', 1.3, 'M26 24 L33 30 M25 28 L30 32'); b.s('#F2A33A', 'M11 9 L1 13 L11 15 Z'); b.o(WHITE, 15.4, 10.6, 2.2, 2.2); b.e([15, 10.8, 1.2]); },
  hind(b) { b.l(LINE, 4, 'M12 9 Q3 7 4 -1 M6.4 5 L0 5 M9 8 L8 1 M18 8 Q27 6 26 -1 M23.6 5 L30 4 M20.6 7 L20 0'); b.l('#FFC857', 2.2, 'M12 9 Q3 7 4 -1 M6.4 5 L0 5 M9 8 L8 1 M18 8 Q27 6 26 -1 M23.6 5 L30 4 M20.6 7 L20 0'); for (const x of [18, 23, 36, 40]) { b.s('#A8683A', `M${x - 1.8} 30 L${x - 1.2} 44 H${x + 1.2} L${x + 1.8} 30 Z`); b.l('#5A3A22', 2.4, `M${x - 1} 43.6 H${x + 1}`); } b.s('#C4834A', 'M12 16 L20 15 Q20 22 27 23 Q38 21 43 26 Q45 35 36 35 Q24 37 17 33 Q12 25 12 16 Z'); b.s(WHITE, 'M43 25 L47 27 L43 31 Z'); b.s('#C4834A', 'M20 13 L28 11 L22 17 Z'); b.s('#C4834A', 'M4 18 Q8 9 16 9 Q22 11 20 19 Q13 22 5 21 Z'); b.e([13, 14.4], [5, 19, 1.1]);},
  // the great monsters
  lion(b) { // the Vlkolak: a wolf that stands up like a man
    b.s('#4A4F5C', 'M34 34 Q46 34 45 22 Q49 32 43 40 Q38 43 33 40 Z'); for (const x of [18, 30]) b.s('#5C6270', `M${x - 4} 32 Q${x - 5} 38 ${x - 1} 40 L${x - 4} 44 H${x + 4} L${x + 3} 32 Z`); b.s('#7A4B2A', 'M14 30 H34 L36 37 L31 35 L27 39 L23 35 L18 39 L12 36 Z'); b.s('#6F7686', 'M10 20 Q24 13 38 20 L35 32 Q24 35 13 32 Z'); b.s('#B9BFCA', 'M18 20 L24 24 L30 20 L28 31 H20 Z', false); b.s('#6F7686', 'M11 20 Q2 25 4 35 L2 38 L5 38 L7 41 L9 36 Q9 28 15 26 Z M37 20 Q46 25 44 35 L46 38 L43 38 L41 41 L39 36 Q39 28 33 26 Z'); b.s('#5C6270', 'M14 9 L13 -2 L20 4 H28 L35 -2 L34 9 L37 15 L32 17 L28 24 H20 L16 17 L11 15 Z'); b.s('#B9BFCA', 'M20 13 H28 L27 22 Q24 24.4 21 22 Z'); b.s(LINE, 'M21.6 14.6 H26.4 L24 17.4 Z', false); b.o('#FFD23F', 18.6, 9.6, 2, 1.6, 0.4, false); b.o('#FFD23F', 29.4, 9.6, 2, 1.6, -0.4, false); b.s(WHITE, 'M21.4 19.6 L22.4 22.6 L23.4 19.8 Z M24.6 19.8 L25.6 22.6 L26.6 19.6 Z');},
  hydra(b) { // the Drak: nine heads on nine necks
    b.s('#B8302F', 'M12 30 Q2 24 1 36 L6 34 L8 40 L13 36 Z M36 30 Q46 24 47 36 L42 34 L40 40 L35 36 Z'); const necks = [[4, 17], [44, 17], [9, 10], [39, 10], [15, 5], [33, 5], [24, 2], [18, 13], [30, 13]]; necks.forEach(([x, y], i) => { const d = `M${24 + (x - 24) * 0.3} 34 Q${24 + (x - 24) * 0.9} 26 ${x} ${y + 2}`; b.l(LINE, 6, d); b.l(i % 2 ? '#2F8F5A' : '#3BA56B', 3.8, d); }); b.s('#2F8F5A', 'M9 44 Q6 32 17 29 H31 Q42 32 39 44 Z'); b.l('#BFE8A8', 1.5, 'M16 35 H32 M14 39 H34 M13 42.6 H35'); for (const [x, y] of necks) { const way = x < 24 ? -1 : 1; b.o('#3BA56B', x, y, 3.6, 3.1); b.o('#3BA56B', x + way * 2.6, y + 1, 2.2, 1.7); b.o('#FFD23F', x, y - 0.8, 1.2, 1.2, 0, false); }},
  boar(b) { b.l('#8FB9CE', 2.2, 'M2 44 Q8 40 14 44 T26 44 T38 44 T47 44'); for (const x of [16, 22, 34, 40]) b.s('#3A2A22', `M${x - 2.4} 33 V42 H${x + 2.4} V33 Z`); b.s('#54402F', 'M7 28 Q8 17 20 15 Q42 12 45 28 Q45 38 34 38 H18 Q9 38 7 28 Z'); b.s('#241812', 'M13 18 L15 9 L19 14 L22 5 L26 12 L30 5 L33 12 L38 8 L39 16 Q28 12 13 18 Z'); b.s('#54402F', 'M15 17 L18 11 L22 18 Z'); b.o('#D08A72', 7, 30, 4.6, 5.4); b.e([5.6, 29, 1], [8, 29, 1]); b.s(WHITE, 'M10 36 Q19 34 17 22 Q24 34 14 40 Z'); b.o('#FF5A4A', 15, 23.4, 1.9, 1.7); b.l('#BFE3EA', 1.8, 'M26 38 V41 M31 38 V42 M43 34 V37'); b.l('#54402F', 2.4, 'M45 25 Q49 22 46 19');},
  bird(b) { // the Raroh: a falcon of fire
    b.s('#D9434A', 'M20 21 Q8 3 0 5 L4 11 L-1 15 L5 19 L1 25 L9 26 L7 33 L19 32 Z M28 21 Q40 3 48 5 L44 11 L49 15 L43 19 L47 25 L39 26 L41 33 L29 32 Z'); b.s('#F2A33A', 'M20 23 Q11 10 5 10 L9 15 L6 19 L11 22 L10 27 L19 30 Z M28 23 Q37 10 43 10 L39 15 L42 19 L37 22 L38 27 L29 30 Z', false); b.s('#D9434A', 'M19 35 L14 46 L20 42 L24 48 L28 42 L34 46 L29 35 Z'); b.s('#FFC857', 'M21 36 L20 42 L24 46 L28 42 L27 36 Z', false); b.o('#F2A33A', 24, 27, 7, 10.6); b.l('#FFE9A8', 1.5, 'M20 25 L24 27.4 L28 25 M20 30 L24 32.4 L28 30'); b.o('#F2A33A', 24, 13, 6.6, 6.4); b.s('#D9434A', 'M19 8 L20 0 L23 5 L26 -2 L27 5 L31 2 L29 9 Z'); b.s('#5C4030', 'M21.6 14 H26.4 L24 20 Z'); b.e([20.8, 12], [27.2, 12]);},
  bull(b) { // the Tur, the wild ox
    b.l('#3A2A22', 2.6, 'M43 24 Q48 30 46 37'); b.o('#241812', 46, 38, 1.8, 2.8); for (const x of [18, 24, 36, 41]) { b.s('#3A2A22', `M${x - 2.4} 32 V43 H${x + 2.4} V32 Z`); b.l(LINE, 3, `M${x - 1.8} 43 H${x + 1.8}`); } b.s('#4A352A', 'M12 21 Q20 7 31 15 Q45 17 45 28 Q44 37 34 37 H18 Q12 32 12 21 Z'); b.l('#C9A98A', 2, 'M20 15 Q32 15 43 22'); b.s('#F6EBD6', 'M7 14 Q-3 11 1 0 Q4 7 12 9 Z M20 13 Q31 11 27 0 Q24 7 15 9 Z'); b.s(LINE, 'M1 0 Q0 3 1.6 5.4 L3.6 4.4 Z M27 0 Q28 3 26.4 5.4 L24.4 4.4 Z', false); b.s('#4A352A', 'M5 15 Q13 8 22 15 Q22 25 18 30 Q13 33 9 30 Q5 25 5 15 Z'); b.s('#241812', 'M8 13 Q10 5 13.6 9 Q17 5 19 13 Q13.6 18 8 13 Z'); b.o('#E8DCC8', 13.4, 27.4, 5.4, 4); b.e([11.4, 27, 1], [15.4, 27, 1]); b.o('#FF5A4A', 9.4, 19, 1.6, 1.5, 0, false); b.o('#FF5A4A', 17.6, 19, 1.6, 1.5, 0, false);},
  cerberus(b) { // the Čudo-Judo: three heads on one horseman's body, and the bridge burns under it
    b.l('#8A5A33', 4, 'M1 44 Q24 38 47 44'); b.s('#F2A33A', 'M3 42 Q3 37 6 33 Q9 38 8 42 Z M40 42 Q39 37 43 32 Q46 38 45 42 Z M21 40 Q21 36 24 33 Q27 36 27 40 Z'); b.s('#4A2F5E', 'M9 24 Q24 16 39 24 L43 42 L36 38 L30 42 L24 38 L18 42 L12 38 L5 42 Z'); b.l('#8A6BA8', 1.6, 'M16 26 L13 36 M32 26 L35 36 M24 26 V36'); for (const [x, y, c] of [[9, 13, '#5E7F52'], [39, 13, '#5E7F52'], [24, 10, '#6E9460']]) { b.l(LINE, 8, `M24 28 Q${x} 26 ${x} ${y + 4}`); b.l(c, 5.6, `M24 28 Q${x} 26 ${x} ${y + 4}`); b.s('#F6EBD6', `M${x - 5} ${y - 4} L${x - 7} ${y - 12} L${x - 1.6} ${y - 6} Z M${x + 5} ${y - 4} L${x + 7} ${y - 12} L${x + 1.6} ${y - 6} Z`); b.o(c, x, y, 7.4, 7); b.o('#FFD23F', x - 2.8, y - 1.6, 1.7, 1.6, 0, false); b.o('#FFD23F', x + 2.8, y - 1.6, 1.7, 1.6, 0, false); b.s('#7E1F2B', `M${x - 4.4} ${y + 2} H${x + 4.4} Q${x} ${y + 7.4} ${x - 4.4} ${y + 2} Z`); b.s(WHITE, `M${x - 3} ${y + 2} L${x - 2} ${y + 4.4} L${x - 1} ${y + 2} Z M${x + 1} ${y + 2} L${x + 2} ${y + 4.4} L${x + 3} ${y + 2} Z`); }},
  // the patron gods, from the shoulders up
  // (Mokoš, Devana, Veles, Živa, the Bohyňa, Vodník, Svarog and Leší: names.js)
  Athena(b) { bust(b, WHITE, '#6E4526', 'long'); for (const x of [13, 18, 30, 35]) b.s('#D9434A', `M${x} 39 L${x + 2.4} 42 L${x} 45 L${x - 2.4} 42 Z`, false); b.s('#D9434A', 'M11 18 Q10 2 24 2 Q38 2 37 18 L41 34 L35 31 Q36 13 24 11.4 Q12 13 13 31 L7 34 Z'); b.l('#FFC857', 1.6, 'M13.6 15 Q16 8 24 8 Q32 8 34.4 15'); b.l('#8A5A33', 2.2, 'M42 18 V47'); b.s('#F6F1E7', 'M42 24 Q48 32 42 41 Q36 32 42 24 Z'); b.l('#C9BBA0', 1.1, 'M39.4 30 L44.8 28.6 M39 33.4 L45 32 M40 37 L44.4 35.6'); },
  Artemis(b) { bust(b, '#3E7A4B', '#8A5A33', 'bun'); b.s('#8A6A45', 'M12 12 Q13 1 24 1 Q35 1 36 12 Q24 6.6 12 12 Z'); b.s('#8A6A45', 'M13 6 L11 -2 L18 2 Z M35 6 L37 -2 L30 2 Z'); b.s('#F6EBD6', 'M11.6 13 Q24 7 36.4 13 L36 9.6 Q24 4 12 9.6 Z'); b.l('#8A5A33', 2.4, 'M39 20 Q48 32 39 46'); b.l('#FFF2D8', 1, 'M39 20 V46'); },
  Hermes(b) { bust(b, '#4F6B3A', '#5A3A22', 'beard'); b.s('#F6EBD6', 'M14 11 Q1 11 3 -2 Q8 5 18 5 Z M34 11 Q47 11 45 -2 Q40 5 30 5 Z'); b.s('#6E4526', 'M12 13 Q12 2 24 2 Q36 2 36 13 Q24 8 12 13 Z'); b.s('#A8713F', 'M11.6 14 Q24 8 36.4 14 L36 10 Q24 4.6 12 10 Z'); b.o('#FFC857', 40, 40, 3.4, 3.4); b.o('#FFC857', 44, 44, 3.4, 3.4); },
  Demeter(b) { bust(b, '#5DA05A', '#D9A13A', 'long'); b.l('#4E8A3C', 3, 'M12 13 Q15 4 24 4 Q33 4 36 13'); for (const [x, y, c] of [[12, 12, '#D9434A'], [16, 6.6, WHITE], [24, 3.6, '#D9434A'], [32, 6.6, WHITE], [36, 12, '#D9434A']]) { b.o(c, x, y, 3, 3); b.o('#FFC857', x, y, 1.1, 1.1, 0, false); } b.l('#D9A13A', 1.6, 'M41 47 V32 M37 46 Q38 38 37 33 M45 46 Q44 38 45 33'); for (const [x, y] of [[41, 29], [37, 30], [45, 30]]) b.o('#FFC857', x, y, 1.8, 3.8); },
  Asclepius(b) { bust(b, '#EFE3D0', '#C4CCD4', 'long'); b.s('#F6F1E7', 'M11 18 Q10 3 24 3 Q38 3 37 18 L39 33 L34 34 Q36 13 24 12 Q12 13 14 34 L9 33 Z'); b.l('#3B7EA8', 1.4, 'M13 16 Q15 8.6 24 8.6 Q33 8.6 35 16'); b.l('#5F8F45', 1.8, 'M40 47 V33 M40 42 L36 38 M40 40 L44 36'); for (const [x, y, c] of [[40, 31, '#FFC857'], [35, 36, '#7B4FC9'], [45, 34, WHITE]]) b.o(c, x, y, 2.4, 2.4); b.l(LINE, 4, 'M8 47 Q4 42 9 39 T8 32'); b.l('#A8B26A', 2.2, 'M8 47 Q4 42 9 39 T8 32'); b.o('#FFC857', 8, 31, 1.6, 1.4); },
  Poseidon(b) { bust(b, '#3E8F5A', '#3E7F73', 'beard'); b.s('#2F6B45', 'M9 13 Q24 5 39 13 L37 16 Q24 9.6 11 16 Z'); b.s('#3E8F5A', 'M15 11 L16.6 0 H31.4 L33 11 Q24 6.6 15 11 Z'); b.l('#D9434A', 2, 'M15.4 8.6 Q24 5 32.6 8.6'); b.o('#F0A0B0', 36, 9.6, 2.6, 2.6); b.l('#8FD07A', 1.6, 'M17 33 Q15 37 18 40 M31 33 Q33 38 30 41'); b.o('#8FB9CE', 7, 43, 1.8, 2.6); b.o('#8FB9CE', 41, 45, 1.8, 2.6); },
  Hephaestus(b) { bust(b, '#8A5A33', '#A8431F', 'beard'); b.l('#5C6670', 3, 'M12.6 13 Q24 7 35.4 13'); b.l('#7A4E2C', 3, 'M40 26 V48'); b.s('#AEB6C4', 'M33 19 H47 V28 H33 Z'); b.s('#F2A33A', 'M5 42 Q3 36 7 32 Q8 35 10 34 Q13 39 10 43 Z'); b.s('#FFE08A', 'M6.6 42 Q6 38 8 36 Q10 39 9 42 Z', false); },
  Pan(b) { bust(b, '#6E8F4A', '#5F8F45', 'beard'); b.l(LINE, 5, 'M17 8 Q9 4 10 -3 M12 3 L5 2 M31 8 Q39 4 38 -3 M36 3 L43 2'); b.l('#8A5A33', 2.8, 'M17 8 Q9 4 10 -3 M12 3 L5 2 M31 8 Q39 4 38 -3 M36 3 L43 2'); for (const [x, y, t] of [[14, 10, -0.8], [19, 6, -0.3], [24, 5, 0], [29, 6, 0.3], [34, 10, 0.8]]) b.o('#8FBF5A', x, y, 2.6, 4.2, t); b.s('#D9434A', 'M36 41 Q41 34 46 41 Z'); b.s('#F6F1E7', 'M39.6 41 H42.6 V47 H39.6 Z'); b.o(WHITE, 40, 39, 1, 1, 0, false); b.o(WHITE, 43, 39.4, 1, 1, 0, false); },
};
export const DRAWN = Object.keys(SHOWS);
const FLAT = new Set(['wave', 'farm', 'asleep', 'Athena', 'Artemis', 'Hermes', 'Demeter', 'Asclepius', 'Poseidon', 'Hephaestus', 'Pan']); // these throw no shadow
const kept = new Map();
/** A picture so many points wide. It is painted once for each size. */
export function sharp(name, size) {
  const n = Math.max(8, Math.min(512, Math.round(size))), key = name + n;
  let c = kept.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = n;
    paint(c.getContext('2d'), name, 0, 0, n);
    if (kept.size > 400) kept.clear(); // after many sizes
    kept.set(key, c);
  }
  return c;
}
/** Paints a picture into a square of a canvas. Small ones have no room for thin lines. */
function paint(p, name, x, y, size) {
  p.save(); p.translate(x, y); p.scale(size / 52, size / 52); p.translate(2, 4); p.lineJoin = p.lineCap = 'round';
  if (!FLAT.has(name)) { p.beginPath(); p.ellipse(24, 44, name === 'cypress' ? 10 : 18, 3.4, 0, 0, 7); p.fillStyle = '#10203044'; p.fill(); }
  SHOWS[name](brush(p));
  p.restore();
}

/** A picture on a coloured card, for the lists. */
export function portrait(name, back) {
  const c = document.createElement('canvas'), p = c.getContext('2d');
  c.width = c.height = 192; c.setAttribute('aria-hidden', 'true');
  if (back) { p.fillStyle = back; p.fillRect(0, 0, 192, 192); }
  paint(p, name, 8, 8, 176);
  return c;
}

// ---------- the ground, 9 by 9 ----------

const GROUND = [[24, 52, 98], [45, 104, 158], [232, 213, 158], [124, 172, 88], [58, 116, 66], [92, 122, 92], [139, 131, 119], [240, 243, 245]];
const luck = (x, y, k = 0) => { let h = Math.imul(x + 7, 0x9E3779B1) ^ Math.imul(y + 13, 0x85EBCA77) ^ Math.imul(k + 1, 0xC2B2AE3D); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); return (h ^ (h >>> 13)) >>> 0; };
const part = (x, y, k) => luck(x, y, k) / 4294967296;
/** Soft hills of chance: a value for every fine square that changes slowly. */
function soft(x, y, wide, k) { const a = x / wide, b = y / wide, u = Math.floor(a), v = Math.floor(b), s = a - u, t = b - v, i = s * s * (3 - 2 * s), j = t * t * (3 - 2 * t); return (part(u, v, k) * (1 - i) + part(u + 1, v, k) * i) * (1 - j) + (part(u, v + 1, k) * (1 - i) + part(u + 1, v + 1, k) * i) * j; }

/** What grows or lies on a square. It is only to look at. */
export function grows(tile, x, y) {
  const n = (Math.imul(x + 7, 0x9E3779B1) ^ Math.imul(y + 13, 0x85EBCA77)) >>> 8;
  return tile === 4 ? (n % 5 < 2 ? 'cypress' : n % 5 === 2 ? 'olive' : null) : tile === 3 ? (n % 700 === 0 ? 'ruin' : n % 90 === 1 ? 'olive' : null)
    : tile === 6 ? (n % 6 === 0 ? 'stone' : null) : tile === 2 ? (n % 23 === 0 ? 'stone' : null) : tile < 2 ? (n % 19 === 0 ? 'wave' : null) : tile === 5 ? (n % 7 === 0 ? 'reed' : null) : null;
}
/** How big a thing is, in squares, and how much it differs from the next one of its kind. */
export const measure = (name, x, y) => ({ cypress: 1.9, olive: 1.75, ruin: 2.4, stone: 1.05, wave: 1.1, reed: 1.2 })[name] * (0.85 + Math.floor(part(x, y, 5) * 4) * 0.1);

/** The colours of a piece of ground, `n` squares wide, as dots for a canvas of 9 times that. `look(x, y)` gives [what it is, how high]. */
export function ground(x0, y0, n, look) {
  const wide = n * FINE, out = new Uint8ClampedArray(wide * wide * 4), row = n + 4, near = new Array(row * row);
  for (let y = 0; y < row; y++) for (let x = 0; x < row; x++) near[y * row + x] = look(x0 + x - 2, y0 + y - 2);
  const at = (x, y) => near[(y - y0 + 2) * row + x - x0 + 2];
  for (let v = 0; v < wide; v++) for (let u = 0; u < wide; u++) {
    const X = x0 * FINE + u, Y = y0 * FINE + v;
    // The edges of the squares wander, so that a coast is no staircase. They never go so far that it looks wrong to stand there.
    const gx = (X + 0.5) / FINE + (soft(X, Y, 7, 1) - 0.5) * 0.8 + (part(X, Y, 2) - 0.5) * 0.12, gy = (Y + 0.5) / FINE + (soft(X, Y, 7, 3) - 0.5) * 0.8 + (part(X, Y, 4) - 0.5) * 0.12;
    const sx = Math.max(x0 - 1, Math.min(x0 + n, Math.floor(gx))), sy = Math.max(y0 - 1, Math.min(y0 + n, Math.floor(gy)));
    const [tile, high] = at(sx, sy), a = X / FINE - 0.5, b = Y / FINE - 0.5, i = Math.max(x0 - 2, Math.floor(a)), j = Math.max(y0 - 2, Math.floor(b)), s = a - i, t = b - j;
    const level = (at(i, j)[1] * (1 - s) + at(i + 1, j)[1] * s) * (1 - t) + (at(i, j + 1)[1] * (1 - s) + at(i + 1, j + 1)[1] * s) * t;
    const slope = tile < 2 ? 0 : (at(sx, sy)[1] - at(sx - 1, sy - 1)[1]) * 0.018;
    const patch = soft(X, Y, 24, 6), grain = part(X, Y, 7);
    let [r, g, c] = GROUND[tile], light = tile < 2 ? 0.8 + level / 430 : 0.93 + patch * 0.14 + Math.max(-0.12, Math.min(0.12, slope)) + (grain - 0.5) * 0.05;
    if (tile < 2) { const swell = Math.sin(Y * 0.55 + soft(X, Y, 18, 8) * 9); if (swell > 0.93) light += 0.09; light += (grain - 0.5) * 0.02; }
    if (tile === 3) { if (patch > 0.66) { r += 26; g += 10; c -= 8; } if (grain > 0.965) light -= 0.16; else if (grain > 0.94) light += 0.1; if (luck(X, Y, 9) % 420 === 0) [r, g, c] = [[255, 240, 150], [250, 250, 250], [236, 130, 150]][luck(X, Y, 10) % 3]; }
    if (tile === 4) light += grain > 0.9 ? 0.16 : grain < 0.1 ? -0.14 : 0;
    if (tile === 2) { light += Math.sin(X * 0.4 + Y * 0.7 + soft(X, Y, 14, 11) * 8) * 0.02; if (grain > 0.985) light -= 0.2; }
    if (tile === 5 && soft(X, Y, 8, 12) > 0.62) { r = 62; g = 108; c = 128; }
    if (tile === 6) { const crack = Math.abs(soft(X, Y, 9, 13) - 0.5); light += crack < 0.025 ? -0.24 : (Math.floor(soft(X, Y, 13, 14) * 5) - 2) * 0.05; }
    if (tile === 7) { light = 0.97 + patch * 0.05 + slope; if (grain > 0.98) c += 12; }
    if (tile === 1 || tile === 0) { // foam along the coast, and lighter water before it
      let dry = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const [o] = near[(Math.max(-2, Math.min(n + 1, sy - y0 + q)) + 2) * row + Math.max(-2, Math.min(n + 1, sx - x0 + p)) + 2]; if (o > 1) dry = Math.min(dry, Math.hypot(Math.max(0, p > 0 ? sx + 1 - gx : p < 0 ? gx - sx : 0), Math.max(0, q > 0 ? sy + 1 - gy : q < 0 ? gy - sy : 0))); }
      if (dry < 0.16) { r = 226; g = 240; c = 240; light = 1; } else if (dry < 1) { const m = (1 - dry) * 0.4; r += (110 - r) * m; g += (186 - g) * m; c += (196 - c) * m; }
    }
    const o = (v * wide + u) * 4;
    out[o] = r * light; out[o + 1] = g * light; out[o + 2] = c * light; out[o + 3] = 255;
  }
  return out;
}
