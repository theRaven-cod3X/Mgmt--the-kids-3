// The big world seen from close by. One square of the world is drawn as 9 by 9 fine ones, and whoever lives there as a picture
// with smooth lines that stays sharp at every size. Only pictures: the chain, the walk and the fights count in the big squares.
// The same names are in art.js as pictures of 8 by 8 dots, for the vases and for the world drawn with Godot.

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
    b.s('#D9434A', 'M15 22 Q10 34 12 43 L22 42 Z'); // the cloak
    legs(b, SKIN, 20, 28);
    b.l('#8A5A33', 2.4, 'M17.5 43.6 H22.5 M25.5 43.6 H30.5 M18 39.5 H22 M26 39.5 H30');
    b.s(WHITE, 'M16 22 Q24 19 32 22 L34 37 Q24 40 14 37 Z');
    b.l('#FFC857', 2.2, 'M15.5 31 Q24 33.5 32.5 31'); b.l('#D9434A', 2.4, 'M17 23 L30 30');
    b.s(SKIN, 'M32 23 L37 31 L34.5 33 L30 27 Z'); b.l('#8A5A33', 2.4, 'M37.5 17 V44');
    b.o(SKIN, 24, 14.5, 8, 8.4); b.e([21.4, 15], [27, 15]); b.l(LINE, 1.3, 'M22 19 Q24 20.4 26 19');
    b.s('#D9434A', 'M14.5 12 Q24 1 33.5 12 Q24 8.5 14.5 12 Z'); b.s('#FFC857', 'M13 12.4 Q24 7.6 35 12.4 Q24 15 13 12.4 Z');
  },
  satyr(b) {
    for (const x of [19, 29]) { b.s('#8A5A33', `M${x - 4} 30 Q${x - 5} 38 ${x - 1} 40 L${x - 3} 44 H${x + 3} L${x + 2} 38 Q${x + 5} 34 ${x + 3} 30 Z`); }
    b.l('#8A5A33', 3, 'M33 32 Q40 30 39 24'); b.o(SKIN, 24, 26, 8, 8); b.s('#8A5A33', 'M15.5 30 Q24 35 32.5 30 Q32 37 24 37 Q16 37 15.5 30 Z');
    b.s(SKIN, 'M31 22 L39 17 L41 20 L33 27 Z'); b.l('#8A5A33', 3.2, 'M40 9 V30'); b.o('#8A5A33', 40, 9, 3, 4);
    b.s('#FFC857', 'M17 9 Q11 5 13 0 Q17 3 21 7 Z M31 9 Q37 5 35 0 Q31 3 27 7 Z');
    b.s(SKIN, 'M16 13 L9 11 L15 18 Z M32 13 L39 11 L33 18 Z'); b.o(SKIN, 24, 14, 8, 8); b.s('#8A5A33', 'M17 15 Q18 26 24 27 Q30 26 31 15 Q24 20 17 15 Z'); b.s('#8A5A33', 'M16 12 Q18 4 24 5 Q30 4 32 12 Q24 8 16 12 Z'); b.e([21, 13.5], [27, 13.5]);
  },
  centaur(b) {
    b.l('#5A3A22', 4, 'M43 26 Q47 32 45 40'); for (const x of [16, 22, 36, 41]) { b.s('#B27A45', `M${x - 2.4} 32 L${x - 1.8} 44 H${x + 1.8} L${x + 2.4} 32 Z`); b.l('#5A3A22', 3, `M${x - 1.6} 43.4 H${x + 1.6}`); }
    b.o('#C98F55', 30, 29, 14, 7.4); b.s(SKIN, 'M13 14 Q19 12 24 15 L26 28 Q19 32 14 28 Z'); b.l('#D9434A', 2.6, 'M14 17 L25 26');
    b.l('#8A5A33', 2.2, 'M5 6 Q0 18 5 30'); b.l('#FFF2D8', 1, 'M5 6 V30'); b.s(SKIN, 'M14 16 L5 17.4 L5 20.4 L15 21 Z');
    b.o(SKIN, 18.5, 8.6, 6.4, 6.8); b.s('#5A3A22', 'M12 9 Q11 1 19 1 Q27 1 26 12 L23.5 6.5 Q17 7 12 9 Z'); b.s('#5A3A22', 'M12.6 11 Q14 18 18 17.6 Q22 17 24 11 Q18 14 12.6 11 Z'); b.e([16, 9], [21, 9]);
  },
  minotaur(b) {
    legs(b, '#7A4B2A', 18, 30); b.s('#D9434A', 'M14 30 H34 L35 38 H13 Z'); b.s('#A56A3C', 'M10 19 Q24 13 38 19 L36 32 Q24 35 12 32 Z');
    b.s('#A56A3C', 'M11 19 Q3 23 6 33 L10 33 Q10 27 14 25 Z M37 19 Q45 23 42 33 L38 33 Q38 27 34 25 Z'); b.l('#8A5A33', 2.6, 'M42 12 V42'); b.s(STONE, 'M42 12 Q49 13 47 23 Q44 20 42 21 Q40 20 37 23 Q35 13 42 12 Z');
    b.s('#FFF2D8', 'M15 9 Q5 9 6 0 Q10 4 18 4 Z M33 9 Q43 9 42 0 Q38 4 30 4 Z'); b.o('#7A4B2A', 24, 12, 9.4, 9); b.o('#D9A67A', 24, 17.4, 6, 4.4); b.e([22, 17.4, 1], [26, 17.4, 1]); b.l('#FFC857', 1.6, 'M22 20.5 Q24 24 26 20.5');
    b.o('#FF5A4A', 20, 11, 1.8, 1.6, 0, false); b.o('#FF5A4A', 28, 11, 1.8, 1.6, 0, false); b.l(LINE, 1.8, 'M17 8.6 L22 10 M31 8.6 L26 10');
  },
  cyclops(b) {
    legs(b, '#C98F55', 17, 31); b.s('#7E1F2B', 'M12 30 H36 L38 40 L31 37 L24 41 L17 37 L10 40 Z'); b.s('#C98F55', 'M8 20 Q24 12 40 20 L36 33 Q24 36 12 33 Z');
    b.s('#C98F55', 'M9 19 Q0 25 4 36 L9 36 Q9 28 14 26 Z M39 19 Q48 25 44 34 L39 34 Q39 28 34 26 Z'); b.s('#8A5A33', 'M41 36 L39 10 Q44 4 48 10 L45 36 Z'); b.e([43, 13, 1], [45, 18, 1]);
    b.o('#C98F55', 24, 13, 11, 11); b.o(WHITE, 24, 11.5, 5.6, 5); b.o('#3B7EA8', 24, 12, 2.8, 2.8); b.e([24, 12, 1.4]); b.l(LINE, 2.4, 'M17 6 Q24 3 31 6'); b.l(LINE, 1.6, 'M18 19.4 Q24 17.4 30 19.4'); b.s(WHITE, 'M20 18.6 L21.5 15.6 L23 18.2 Z');
  },
  harpy(b) {
    b.s('#7B4FC9', 'M19 21 Q6 6 0 13 Q3 18 2 22 Q6 24 6 29 Q12 28 14 33 L21 31 Z M29 21 Q42 6 48 13 Q45 18 46 22 Q42 24 42 29 Q36 28 34 33 L27 31 Z');
    b.l('#B9C8F0', 1.6, 'M5 16 Q12 18 18 26 M43 16 Q36 18 30 26'); b.l('#FFC857', 2.4, 'M21 37 V43 M27 37 V43 M18 44 L21 42 L24 44 M24 44 L27 42 L30 44');
    b.s('#5D3AA0', 'M18 22 Q24 19 30 22 Q33 34 24 41 Q15 34 18 22 Z'); b.l('#B9C8F0', 1.4, 'M21 29 L24 31 L27 29 M21 34 L24 36 L27 34');
    b.s('#3A2A66', 'M14 14 Q14 3 24 3 Q34 3 34 14 L36 22 L30 19 H18 L12 22 Z'); b.o(SKIN, 24, 14, 7, 7.6); b.s('#3A2A66', 'M17 12 Q19 5 24 6 Q30 5 31 12 Q24 9 17 12 Z'); b.e([21.4, 14.5], [26.6, 14.5]); b.l(LINE, 1.4, 'M21.5 19 Q24 17.6 26.5 19');
  },
  hoplite(b) {
    legs(b, SKIN, 20, 29); b.s('#C58A2B', 'M17.6 36 H22.4 V43 H17.6 Z M26.6 36 H31.4 V43 H26.6 Z'); b.s('#D9434A', 'M16 29 H33 L35 37 H14 Z'); b.s('#D9A13A', 'M16 20 Q24 17 33 20 L32 31 Q24 33 17 31 Z');
    b.l('#8A5A33', 2.4, 'M40 6 V44'); b.s(STONE, 'M40 0 L43 7 L40 10 L37 7 Z'); b.s(SKIN, 'M32 21 L41 25 L40 28.4 L31 27 Z');
    b.s('#D9434A', 'M15 9 Q16 -2 30 1 Q37 3 36 13 L32 9 Q26 3 18 9 Z'); b.o(SKIN, 24.5, 14, 6.6, 7); b.s('#D9A13A', 'M16.6 14 Q16 5 24.5 5 Q33 5 32.4 14 L32 21 L27.6 18 V12.6 H25.8 V17 H23.4 V12.6 H21.4 V18 L17 21 Z');
    b.o('#D9A13A', 13, 28, 10, 10); b.o('#D9434A', 13, 28, 7.4, 7.4); b.l(WHITE, 2.4, 'M8.6 32 L13 23 L17.4 32');
  },
  gate(b) {
    b.s('#CFC8BA', 'M3 44 V40 H45 V44 Z M6 40 V36.6 H42 V40 Z'); b.s('#5A4630', 'M12 18 H36 V36.6 H12 Z'); b.s('#FFC857', 'M20.5 36.6 V26 Q24 21 27.5 26 V36.6 Z');
    pillars(b, WHITE, 17, 36.6, 10, 17.4, 30.6, 38); b.s('#EFE8DA', 'M5 17 V13.4 H43 V17 Z'); b.s('#3B7EA8', 'M4 13.6 L24 2.4 L44 13.6 Z'); b.s(WHITE, 'M11.6 12 L24 5.4 L36.4 12 Z'); b.o('#FFC857', 24, 9.6, 2.2, 2.2);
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
  ruin(b) { b.o('#CFC8BA', 24, 41, 20, 4.6); pillars(b, '#EFE8DA', 12, 40, 12); b.s(WHITE, 'M7.6 12 V8.6 H16.4 V12 Z'); b.s('#EFE8DA', 'M31 40 V25 L33 22.6 L34.4 25.4 L36 23.6 V40 Z'); b.s('#D6CDBB', 'M20 41 L22 36.4 L41 40 L40 44.4 Z'); b.l('#5F8F45', 2, 'M9 40 Q11 33 14.4 30 M35 40 Q32 35 33.6 31'); },
  stone(b) { b.s('#A8A196', 'M5 40 Q4 28 14 23 Q24 17 31 25 Q43 27 43 40 Q24 46 5 40 Z'); b.s('#CFC8BA', 'M10 31 Q14 24 22 24 Q26 24 28 27 Q20 28 17 34 Q12 35 10 31 Z', false); b.l('#7D766B', 1.4, 'M30 28 Q27 34 30 41 M36 33 L40 36'); },
  wave(b) { b.l('#D8EEF6', 2, 'M5 22 Q11 16 17 22 T29 22'); b.l('#A9D2E4', 1.8, 'M20 33 Q26 28 32 33 T44 33'); },
  reed(b) { b.l('#5F8F45', 2, 'M12 44 Q12 30 8 20 M17 44 V16 M24 44 Q26 30 31 22 M31 44 Q31 34 37 30 M21 44 Q20 36 22 30'); for (const [x, y, t] of [[8, 17, -0.3], [17, 12, 0], [32, 18, 0.4]]) b.o('#8A5A33', x, y, 2.2, 5, t); },
  farm(b) { b.s('#A8794B', 'M3 14 L45 14 L47 42 L1 42 Z'); b.l('#8A5F38', 1.4, 'M3 21 H46 M2.4 28 H46.6 M2 35 H47'); for (const y of [19, 26, 33, 40]) for (let x = 6; x < 45; x += 5.4) { b.l('#7D8F35', 1.4, `M${x} ${y} V${y - 6}`); b.o('#FFC857', x, y - 7.4, 1.7, 3, 0.15, false); } b.l('#7A4E2C', 2, 'M24 36 V8 M17 14 H31'); b.o('#E9B23C', 24, 8, 3.4, 3); },
  workshop(b) { b.s(DARK, 'M33 4 H40 V18 H33 Z'); b.o('#E8E4DC', 38, 0.5, 3, 2.4, 0, false); b.s('#F6E9CF', 'M7 20 H41 V43 H7 Z'); b.s('#D8733A', 'M3 21 L11 8 H37 L45 21 Z'); b.l('#A64E22', 1.3, 'M12 20 L17 9 M20 20 L22 9 M28 20 L27 9 M36 20 L32 9'); b.s('#5A3A22', 'M11 43 V29 Q16 24 21 29 V43 Z'); b.s('#FF9A3C', 'M13.6 43 V33 Q16 30 18.4 33 V43 Z', false); b.s('#FFC857', 'M27 27 H36 V34 H27 Z'); b.l(LINE, 1.4, 'M31.5 27 V34'); b.s(DARK, 'M25 38 H37 L34 41 V43 H28 V41 Z'); },
  wall(b) { b.s('#B9B2A5', 'M1 18 H8 V22 H14 V18 H21 V22 H27 V18 H34 V22 H40 V18 H47 V42 H1 Z'); b.l('#857D70', 1.3, 'M1 27 H47 M1 32 H47 M1 37 H47 M9 22 V27 M20 27 V32 M31 22 V27 M42 27 V32 M9 32 V37 M31 32 V37 M20 37 V42 M42 37 V42'); b.s('#D9434A', 'M20 28 H28 V37 L24 34 L20 37 Z'); },
  watchtower(b) { b.s('#CFC8BA', 'M15 20 H33 L36 44 H12 Z'); b.l('#978F82', 1.3, 'M14.6 27 H33.8 M14 33 H34.6 M13 39 H35.4 M21 20 V27 M28 27 V33 M20 33 V39'); b.s('#8A5A33', 'M11 13 H37 V20 H11 Z'); b.s('#FFC857', 'M16 8 H32 V13 H16 Z'); b.s('#D9434A', 'M10 9 L24 -0.5 L38 9 Z'); b.s('#3A2A1C', 'M21.6 44 V36 Q24 33 26.4 36 V44 Z'); },
  shrine(b) { b.s('#CFC8BA', 'M5 44 V39.6 H43 V44 Z'); b.s('#5A4630', 'M14 20 H34 V39.6 H14 Z'); b.o('#FFC857', 24, 26, 3, 3); b.s('#FFC857', 'M19 39.6 Q19 29 24 29 Q29 29 29 39.6 Z'); pillars(b, WHITE, 19, 39.6, 11, 37); b.s('#EFE8DA', 'M6 19 V15.4 H42 V19 Z'); b.s('#D8733A', 'M5 15.6 L24 4 L43 15.6 Z'); b.s(WHITE, 'M14 14 L24 8 L34 14 Z'); },
  lair(b) { b.s('#8B8377', 'M2 44 Q1 26 11 19 Q14 6 25 7 Q36 6 38 18 Q48 26 46 44 Z'); b.s('#B3AB9E', 'M9 27 Q13 20 16 19 Q17 11 25 11 Q19 16 18 22 Q12 25 9 27 Z', false); b.s('#1A0F18', 'M13 44 Q11 22 24 21 Q37 22 35 44 Z'); b.s('#E8E4DC', 'M17 24.6 L19 31 L21.4 22.6 Z M27 22.6 L29.4 31 L31.4 24.6 Z'); b.o('#FFD23F', 20, 34, 2, 1.5, 0.3, false); b.o('#FFD23F', 28, 34, 2, 1.5, -0.3, false); b.o('#EDE8DE', 9, 43, 3, 2); b.l('#EDE8DE', 2.2, 'M36 43 L43 41'); },
  // the animals
  Tortoise(b) { paws(b, '#C98F55', 41, 13, 32); b.s('#C98F55', 'M8 36 L2 39 L9 40 Z'); b.s('#C9A06A', 'M36 32 Q38 22 44 24 Q48 27 45 31 Q42 33 41 37 Z'); b.e([43.4, 27.4]); b.s('#3E9B5F', 'M6 38 Q5 16 23 15 Q41 16 40 38 Q23 42 6 38 Z'); b.s('#8FD07A', 'M18 21 H28 L32 28 L28 34 H18 L14 28 Z'); b.l('#24130A', 1.4, 'M18 21 L14 17.6 M28 21 L32 17.6 M32 28 L40 30 M14 28 L6 30 M18 34 L16 39.4 M28 34 L30 39.4'); },
  Bee(b) { b.o('#D8EEF6', 17, 13, 6.4, 10, -0.5); b.o('#D8EEF6', 29, 13, 6.4, 10, 0.4); b.o('#FFC857', 24, 28, 15, 10.4); b.s(LINE, 'M18 18.8 Q15.6 28 18 37.4 L22.6 38.2 Q20.4 28 22.6 17.8 Z M28 18 Q25.8 28 28 38 L32.6 36.4 Q31 28 32.6 19.4 Z', false); b.s(LINE, 'M8.6 26 L2 29 L9 31 Z'); b.o('#FFC857', 38, 26, 6.4, 6.4); b.e([40, 25, 1.7]); b.l(LINE, 1.6, 'M40 20 Q42 14 46 14 M37 20 Q38 14 41 12'); },
  Hare(b) { b.s('#EFE3D0', 'M27 16 Q22 2 26 0 Q31 2 31 15 Z M34 15 Q36 1 40 1 Q43 5 38 17 Z'); b.l(SKIN, 2.4, 'M28 12 Q26 6 27 4 M36.6 12 Q38 6 39.4 5'); b.o(WHITE, 6.6, 32, 4, 4); b.o('#EFE3D0', 20, 33, 13.4, 10); b.o('#EFE3D0', 13.4, 37, 7.4, 6.4); paws(b, '#EFE3D0', 43, 15, 29); b.o('#EFE3D0', 33, 21, 8, 7.4); b.e([35, 20]); b.o('#E98A8A', 40.4, 22, 1.5, 1.2, 0, false); b.l(LINE, 1, 'M38 24.4 L45 23.6 M38 25.4 L44 27'); },
  Seal(b) { b.s('#7D8894', 'M3 33 Q0 26 7 24 L12 31 Q22 24 28 18 Q30 7 38 8 Q47 10 44 20 Q42 36 30 41 Q14 44 9 36 Z'); b.s('#C4CCD4', 'M40 20 Q38 34 28 39 Q20 40 17 38 Q30 34 34 21 Z', false); b.s('#5C6670', 'M26 36 Q22 44 15 45 Q18 38 22 34 Z'); b.e([38, 13.6, 1.8], [44.4, 15.4, 1.5]); b.l(LINE, 1, 'M41.4 18 L47 17.4 M41 19.4 L46.4 21'); },
  Goat(b) { for (const x of [15, 20, 32, 37]) { b.s('#E8E0D2', `M${x - 1.9} 32 L${x - 1.5} 44 H${x + 1.5} L${x + 1.9} 32 Z`); b.l(LINE, 2.4, `M${x - 1.2} 43.6 H${x + 1.2}`); } b.s('#F6F1E7', 'M12 24 Q26 17 40 24 Q44 34 36 36 Q24 39 14 35 Q9 31 12 24 Z'); b.s('#F6F1E7', 'M40 24 L45 19 L43 28 Z'); b.s('#A8946F', 'M12 9 Q15 0 25 3 Q19 5 17 11 Z M8.6 9 Q9 0 18 0 Q13 4 13 10 Z'); b.s('#F6F1E7', 'M5 17 Q6 9 13 9 Q20 10 20 19 L18 27 L12 25 Q6 23 5 17 Z'); b.s('#D9CDB8', 'M8 22.6 L9.6 31 L13 24.6 Z'); b.e([12, 15], [6.4, 18.6, 1]); b.s('#E8E0D2', 'M17 12 L24 13 L18.6 17 Z'); },
  Frog(b) { b.s('#3E9B5F', 'M9 30 Q0 36 5 43 L15 43 Z M39 30 Q48 36 43 43 L33 43 Z'); b.s('#5DB56A', 'M8 24 Q24 10 40 24 Q45 38 36 42 Q24 45 12 42 Q3 38 8 24 Z'); b.s('#D6EFB4', 'M13 32 Q24 38 35 32 Q36 41 24 42 Q12 41 13 32 Z', false); b.o('#5DB56A', 14, 17, 6, 6); b.o('#5DB56A', 34, 17, 6, 6); b.o(WHITE, 14, 16.6, 3.6, 3.6); b.o(WHITE, 34, 16.6, 3.6, 3.6); b.e([14.6, 16.8, 1.8], [33.4, 16.8, 1.8]); b.l(LINE, 1.8, 'M12 29 Q24 36 36 29'); b.l('#3E9B5F', 1.6, 'M9 44 L13 41 L16 44 M32 44 L35 41 L39 44'); },
  Ant(b) { b.l(LINE, 2, 'M22 28 L14 38 L11 44 M25 29 L24 44 M28 28 L35 37 L37 44 M22 24 L14 17 L9 19 M28 24 L33 16 L37 14 M41 18 Q43 9 47 9 M38 17 Q38 8 42 5'); b.o('#8E2F2A', 11, 27, 9.4, 7.6, -0.2); b.o('#B8473C', 25, 27, 6, 5); b.o('#B8473C', 38, 23, 7, 6.6); b.o('#E88A78', 8.6, 24, 3.4, 1.8, -0.3, false); b.o(WHITE, 40.4, 21, 2.2, 2.4); b.e([41, 21.4, 1.2]); b.l(LINE, 1.6, 'M43 27 L47 29 M41.6 28.4 L44 32'); },
  Owl(b) { b.s('#8A5A33', 'M11 12 L11 1 L19 7 H29 L37 1 V12 Q42 26 36 38 Q24 46 12 38 Q6 26 11 12 Z'); b.s('#F0D9B0', 'M17 25 Q24 21 31 25 Q34 36 24 41 Q14 36 17 25 Z'); b.l('#A8764A', 1.5, 'M20 29 L22 31 L24 29 L26 31 L28 29 M21 34 L24 36.4 L27 34'); b.s('#6E4526', 'M11 19 Q4 30 11 37 Q15 30 14 21 Z M37 19 Q44 30 37 37 Q33 30 34 21 Z'); b.o('#FFE08A', 17.6, 15, 6, 6); b.o('#FFE08A', 30.4, 15, 6, 6); b.e([18, 15, 2.8], [30, 15, 2.8]); b.s('#F2A33A', 'M22 18 H26 L24 23.4 Z'); b.l('#F2A33A', 2.4, 'M18 42.6 V45 M21 43 V45.4 M27 43 V45.4 M30 42.6 V45'); },
  Raven(b) { b.l('#F2A33A', 2, 'M24 37 V44 M29 36 V44 M21 45 L24 43.6 L27 45 M27 45 L29 43.6 L33 45'); b.s('#2B2A40', 'M46 36 L36 23 Q34 13 26 10 Q24 4 17 5 Q10 6 10 13 Q10 22 15 30 Q20 38 30 37 Z'); b.s('#454466', 'M22 20 Q34 19 40 32 Q30 35 24 30 Q20 26 22 20 Z'); b.l('#6C6B94', 1.3, 'M26 24 L33 30 M25 28 L30 32'); b.s('#F2A33A', 'M11 9 L1 13 L11 15 Z'); b.o(WHITE, 15.4, 10.6, 2.2, 2.2); b.e([15, 10.8, 1.2]); },
  hind(b) { b.l('#FFC857', 2.4, 'M13 9 Q7 5 8 0 M10 5 L4 4 M18 8 Q21 4 19 0 M20 4 L25 2'); for (const x of [18, 23, 36, 40]) { b.s('#E0A53A', `M${x - 1.8} 30 L${x - 1.2} 44 H${x + 1.2} L${x + 1.8} 30 Z`); b.l('#C58A2B', 2.4, `M${x - 1} 43.6 H${x + 1}`); } b.s('#F2BE4E', 'M13 14 L20 13 Q20 21 27 22 Q38 20 43 25 Q45 34 36 34 Q24 36 17 32 Q13 24 13 14 Z'); b.s(WHITE, 'M43 24 L47 26 L43 30 Z'); b.s('#F2BE4E', 'M20 11 L27 8 L22 15 Z'); b.s('#F2BE4E', 'M4 15 Q8 6 16 7 Q22 9 20 17 Q13 20 5 18.6 Z'); b.e([13, 12], [5, 16.4, 1.1]); for (const [x, y] of [[27, 26], [33, 25], [30, 30], [37, 29]]) b.o('#FFF2C8', x, y, 1.4, 1.2, 0, false); },
  // the great monsters
  lion(b) { b.l('#D9A13A', 2.6, 'M41 30 Q48 26 45 17'); b.o('#7A4B1F', 45, 16, 2.8, 3.2); for (const x of [22, 28, 36, 41]) b.s('#E0A848', `M${x - 2.4} 32 V43 H${x + 2.4} V32 Z`); b.s('#E8B455', 'M18 24 Q32 18 43 26 Q46 36 36 37 H20 Z'); b.s('#8A4F1F', 'M16 2 L20 6 L26 4 L27 10 L33 13 L29 18 L32 24 L26 26 L24 32 L18 29 L12 33 L9 27 L2 27 L4 20 L0 15 L6 12 L6 6 L12 7 Z'); b.o('#E8B455', 16, 17, 8.4, 8.6); b.o('#FFF2D8', 16, 21.4, 5, 3.6); b.e([12.6, 15.4], [19.4, 15.4]); b.s(LINE, 'M14 19 H18 L16 21.4 Z', false); b.s(WHITE, 'M13.4 23.4 L14.6 26.6 L15.6 23.8 Z M16.6 23.8 L17.6 26.6 L18.8 23.4 Z'); b.l(LINE, 1.6, 'M10 12.4 L14 13.8 M22 12.4 L18 13.8'); },
  hydra(b) { b.s('#2F8F5A', 'M10 44 Q4 34 14 30 H34 Q45 33 40 44 Z'); for (const [c, d] of [['#2F8F5A', 'M12 34 Q4 24 8 12'], ['#3BA56B', 'M24 34 Q28 22 21 8'], ['#2F8F5A', 'M35 34 Q42 26 36 13']]) { b.l(LINE, 9.4, d); b.l(c, 6.4, d); } b.l('#BFE8A8', 1.5, 'M14 38 H22 M17 41.4 H29 M27 38 H36'); heads(b, '#3BA56B', '#FFD23F', [7, 10], [20.6, 6], [35, 11]); b.l('#D9434A', 1.6, 'M14.6 12 L18 11 M28.4 8 L32 9.4 M42.8 13 L47 12.4'); b.l('#2F8F5A', 4, 'M40 42 Q47 41 46 34'); },
  boar(b) { for (const x of [16, 22, 34, 40]) b.s('#4A2E1C', `M${x - 2.4} 33 V43 H${x + 2.4} V33 Z`); b.s('#6B4528', 'M7 28 Q8 17 20 15 Q42 12 45 28 Q45 38 34 38 H18 Q9 38 7 28 Z'); b.s('#2E1B10', 'M13 18 L15 11 L19 15 L22 8 L26 13 L30 8 L33 13 L38 10 L39 16 Q28 12 13 18 Z'); b.s('#6B4528', 'M15 17 L18 12 L22 18 Z'); b.o('#D08A72', 7, 30, 4.6, 5.4); b.e([5.6, 29, 1], [8, 29, 1]); b.s(WHITE, 'M10 35 Q15 33 15 26 Q18 34 13 38 Z'); b.o('#FF5A4A', 15, 23.4, 1.9, 1.7); b.l('#6B4528', 2.4, 'M45 25 Q49 22 46 19'); },
  bird(b) { b.s('#7E8894', 'M20 20 Q6 4 1 8 L4 16 L0 19 L5 24 L2 28 L9 30 L8 35 L19 32 Z M28 20 Q42 4 47 8 L44 16 L48 19 L43 24 L46 28 L39 30 L40 35 L29 32 Z'); b.l('#D7DCE2', 1.6, 'M5 11 L19 25 M4 20 L18 28 M43 11 L29 25 M44 20 L30 28'); b.l('#C58A2B', 2.4, 'M21 38 V43 M27 38 V43 M18 45 L21 42.6 L24 45 L27 42.6 L30 45'); b.o('#C58A2B', 24, 28, 7.4, 11); b.l('#8A5A1C', 1.4, 'M20 26 L24 28 L28 26 M20 31 L24 33 L28 31'); b.o('#C58A2B', 24, 13, 6.6, 6.4); b.s('#8A5A1C', 'M20 8 L22 1 L25 6 L29 2 L28 9 Z'); b.s('#5C6670', 'M21 14 H27 L24 23 Z'); b.o('#FF5A4A', 21, 11.6, 1.6, 1.4, 0, false); b.o('#FF5A4A', 27, 11.6, 1.6, 1.4, 0, false); },
  bull(b) { b.l('#E8E0D2', 2.4, 'M43 24 Q48 30 46 37'); b.o('#8A5A33', 46, 38, 1.8, 2.8); for (const x of [18, 24, 36, 41]) { b.s('#E8E0D2', `M${x - 2.4} 32 V43 H${x + 2.4} V32 Z`); b.l(LINE, 3, `M${x - 1.8} 43 H${x + 1.8}`); } b.s('#FBF7EE', 'M13 22 Q22 13 32 18 Q45 18 45 28 Q44 37 34 37 H18 Q12 32 13 22 Z'); b.s('#FFC857', 'M7 14 Q0 12 2 3 Q6 9 11 10 Z M20 13 Q28 12 26 3 Q22 8 16 10 Z'); b.s('#FBF7EE', 'M5 15 Q13 8 22 15 Q22 25 18 30 Q13 33 9 30 Q5 25 5 15 Z'); b.o('#E9B9A0', 13.4, 27.4, 5.4, 4); b.e([11.4, 27, 1], [15.4, 27, 1]); b.e([9.6, 18.4], [17.4, 18.4]); b.l('#D9434A', 2.6, 'M20 29 Q26 33 26 22'); },
  cerberus(b) { b.l('#3A3550', 3, 'M42 30 Q49 26 45 19'); for (const x of [17, 23, 35, 41]) { b.s('#2E2A42', `M${x - 2.6} 32 V43 H${x + 2.6} V32 Z`); } b.s('#3A3550', 'M10 24 Q26 18 43 25 Q46 36 36 37 H16 Q9 34 10 24 Z'); for (const [x, y] of [[33, 14], [8, 15], [20.5, 11]]) { b.s('#3A3550', `M${x - 6.4} ${y - 3} L${x - 6} ${y - 11} L${x - 1.4} ${y - 6} Z M${x + 6.4} ${y - 3} L${x + 6} ${y - 11} L${x + 1.4} ${y - 6} Z`); b.o('#4A4466', x, y, 7, 6.8); b.o('#6A638A', x, y + 4, 4.2, 3.2); b.e([x, y + 2.6, 1.2]); b.o('#FF5A4A', x - 2.8, y - 1.4, 1.5, 1.3, 0, false); b.o('#FF5A4A', x + 2.8, y - 1.4, 1.5, 1.3, 0, false); b.s(WHITE, `M${x - 2.4} ${y + 6} L${x - 1.4} ${y + 8.8} L${x - 0.4} ${y + 6.4} Z M${x + 0.4} ${y + 6.4} L${x + 1.4} ${y + 8.8} L${x + 2.4} ${y + 6} Z`); } b.l('#C58A2B', 2.6, 'M4 24 Q20 29 36 23'); },
  // the patron gods, from the shoulders up
  Athena(b) { bust(b, '#FFFFFF', '#6E4526', 'long'); b.s('#D9434A', 'M13 8 Q14 -4 30 -2 Q41 1 39 16 L34 10 Q27 2 16 8 Z'); b.s('#D9A13A', 'M13 19 Q12 5 24 5 Q36 5 35 19 Q30 12 24 12.6 Q18 12 13 19 Z'); b.o('#8A5A33', 40, 36, 5, 6); b.o('#FFE08A', 38.4, 34.4, 1.7, 1.7); b.o('#FFE08A', 42, 34.4, 1.7, 1.7); },
  Artemis(b) { bust(b, '#3E9B5F', '#8A5A33', 'bun'); b.s('#E8EDF8', 'M17 9 Q24 14 31 9 Q29 17 24 17 Q19 17 17 9 Z'); b.l('#8A5A33', 2.4, 'M39 20 Q48 32 39 46'); b.l('#FFF2D8', 1, 'M39 20 V46'); },
  Hermes(b) { bust(b, '#F2A33A', '#C98F55', 'short'); b.s('#5C6670', 'M10 13 Q24 1 38 13 Q24 8.4 10 13 Z'); b.s('#5C6670', 'M15.6 11 Q16 2 24 2 Q32 2 32.4 11 Q24 8 15.6 11 Z'); b.s('#FFFFFF', 'M13 11 L1 3 L4 9 L1 11 L8 14 Z M35 11 L47 3 L44 9 L47 11 L40 14 Z'); },
  Demeter(b) { bust(b, '#5DA05A', '#D9A13A', 'long'); for (const [x, y, t] of [[13, 11, -0.9], [17, 6, -0.5], [24, 3.6, 0], [31, 6, 0.5], [35, 11, 0.9]]) b.o('#FFC857', x, y, 2.3, 4.4, t); },
  Asclepius(b) { bust(b, '#FFFFFF', '#C4CCD4', 'beard'); b.l('#8A5A33', 3, 'M41 14 V48'); b.l('#24130A', 5, 'M41 18 Q35 22 41 26 T41 34 T41 42'); b.l('#3E9B5F', 3, 'M41 18 Q35 22 41 26 T41 34 T41 42'); b.o('#3E9B5F', 41.6, 16, 3, 2.4); },
  Poseidon(b) { bust(b, '#3B7EA8', '#2F8F83', 'beard'); b.s('#FFC857', 'M14 13 L13 3 L18.6 8 L24 1 L29.4 8 L35 3 L34 13 Q24 8.4 14 13 Z'); b.l('#24130A', 4.4, 'M42 16 V48 M37 13 V20 H47 V13 M42 11 V20'); b.l('#FFC857', 2.2, 'M42 16 V48 M37 13 V20 H47 V13 M42 11 V20'); },
  Hephaestus(b) { bust(b, '#8A5A33', '#A8431F', 'beard'); b.s('#5C6670', 'M13 12 Q15 1 24 1 Q33 1 35 12 Q24 8 13 12 Z'); b.l('#7A4E2C', 3, 'M40 26 V48'); b.s('#AEB6C4', 'M33 19 H47 V28 H33 Z'); },
  Pan(b) { bust(b, '#6E8F4A', '#6E4526', 'beard'); b.s('#FFC857', 'M16 9 Q5 6 8 -3 Q13 3 21 6 Z M32 9 Q43 6 40 -3 Q35 3 27 6 Z'); b.s('#E9B9A0', 'M14 18 L5 14 L13 24 Z M34 18 L43 14 L35 24 Z'); for (const [i, h] of [11, 9.6, 8.2, 6.8].entries()) b.s('#C98F55', `M${30 + i * 3.4} 36 H${33.4 + i * 3.4} V${36 + h} H${30 + i * 3.4} Z`); },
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
