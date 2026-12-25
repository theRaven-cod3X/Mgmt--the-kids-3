// The small pictures of the world, and the vases painted with them.
import { el } from './keplr.js';

const INK = { k: '#24130A', w: '#FFFFFF', g: '#3E9B5F', G: '#8FD07A', b: '#8A5A33', B: '#C98F55', y: '#FFC857', o: '#F2A33A', r: '#D9434A', R: '#7E1F2B', s: '#9AA3AD', S: '#5C6670', v: '#7B4FC9', V: '#B9C8F0', p: '#F0B7A4', t: '#1F8A96', u: '#2B2A3A' };
export const ART = {
  player: ['..rrrr..', '.rykkyr.', '..kppk..', '..pppp..', '.wwwwww.', '.pwyywp.', '..wwww..', '..b..b..'],
  satyr: ['.y....y.', '.bbbbbb.', '.bpkpkb.', '..pppp..', '.pppppp.', '.pppppp.', '..bbbb..', '..b..b..'],
  centaur: ['.bbb....', '.pkp....', '.ppp....', '.rrr....', '.BBBBBBb', '.BBBBBB.', '.B.BB.B.', '.k.kk.k.'],
  minotaur: ['w......w', 'ww.bb.ww', '.bbbbbb.', '.brbbrb.', '..bppb..', 'bbbkkbbb', '.bbbbbb.', '.bb..bb.'],
  cyclops: ['..BBBB..', '.BBBBBB.', '.BwwwwB.', '.BwkkwB.', '.BBBBBB.', 'BBBrrBBB', 'B.bbbb.B', '..B..B..'],
  harpy: ['...uu...', '..uppu..', 'v.pkkp.v', 'vv.pp.vv', 'VvvVVvvV', 'VVvVVvVV', '...VV...', '..y..y..'],
  hoplite: ['..rrr...', '..yyy..y', '..ykk..y', '.rrpp..y', 'ryyyrppy', 'ryryr..y', 'ryyyr..y', '.rr.b..y'],
  gate: ['...ww...', '..wwww..', '.wwyyww.', 'wwwwwwww', '.w.ww.w.', '.w.ww.w.', '.w.ww.w.', 'ssssssss'],
  camp: ['....r...', '....rr..', '...ww...', '..wwww..', '.wwwwww.', '..w..w..', '..wyyw..', '.ssssss.'],
  cypress: ['...g....', '..ggg...', '..gGg...', '.ggggg..', '.gGggg..', '.ggggg..', '...b....', '...b....'],
  olive: ['..GGG...', '.GgGGG..', 'GGGGgGG.', 'GgGGGGg.', '.GGbGG..', '...b....', '..bb....', '........'],
  ruin: ['........', '.www....', '..w.....', '..w..ww.', '..w...w.', '..w...w.', '.sss.sss', '........'],
  stone: ['........', '........', '...ss...', '..ssSs..', '.sssSSs.', '.sSSSSS.', '........', '........'],
  wave: ['........', '........', '.V......', 'V.V..V..', '...VV.V.', '........', '........', '........'],
  reed: ['........', '.y...y..', '.g.y.g..', '.g.g.g..', '.ggg.g..', '..g.gg..', '..g.g...', '........'],
  farm: ['........', 'y.y.y.y.', 'yyyyyyyy', '.g.g.g.g', 'y.y.y.y.', 'yyyyyyyy', '.g.g.g.g', '........'],
  workshop: ['.....ss.', '.rrrrss.', 'rrrrrrr.', '.wwwwww.', '.wkkwyw.', '.wkkwyw.', '.wkkwww.', '........'],
  wall: ['........', '........', 's.ss.ss.', 'ssssssss', 'sSssSssS', 'ssssssss', 'SssSssSs', '........'],
  watchtower: ['..rrr...', '.rrrrr..', '..wkw...', '..www...', '..wsw...', '..www...', '..wsw...', '.sssss..'],
  shrine: ['........', '...yy...', '..wwww..', '.wwwwww.', '..w..w..', '..w..w..', '.ssssss.', '........'],
  asleep: ['........', '........', '...ss...', '..ssss..', '.ssSSss.', 'tttttttt', '.tttttt.', 'tttttttt'],
  Tortoise: ['........', '..gggg..', '.gGgGgg.', 'ggGgGgGG', 'gGgGgGGk', '.BBBBBGG', '.B...B..', '........'],
  Bee: ['..ss.ss.', '..sssss.', '...sss..', '.ykykyy.', 'kykykykk', '.ykykyy.', '..k.k...', '........'],
  Hare: ['.w..w...', '.wp.wp..', '.ww.ww..', '.wwwww..', '.wkwkw..', '.wwpww..', '.wwwwwww', '.ww..ww.'],
  Seal: ['........', '.ss.....', 'skss....', '.Ssss..S', '..sssssS', '.Sssss.S', 'SS..SS..', '........'],
  Goat: ['s....s..', '.s..s...', '.wwww...', '.kwwk...', '.wwwwwww', '..wwwwww', '..w.w.ww', '..k.k.kk'],
  Frog: ['........', '.G....G.', 'GkG..GkG', 'GGGGGGGG', 'GrrrrrrG', '.GGGGGG.', 'GG.GG.GG', '........'],
  Ant: ['.k......', '..kk....', '.krrk...', '.rrrrkrr', '..rr.rrr', '.k.kk.rr', 'k..k.k..', '........'],
  Owl: ['.b....b.', '.bbbbbb.', '.ykyyky.', '.yyooyy.', '.bBBBBb.', '.bBBBBb.', '..bbbb..', '..o..o..'],
  Raven: ['........', '..uuu...', '.uuwku..', 'ooouuuu.', '..uuuuuu', '...uuuSu', '....o.o.', '........'],
  hind: ['.y..y...', '.yy.y...', '..yyy...', '.ykyy...', '.yyyy...', '...yyyyy', '...yyyyw', '...o...o'],
  lion: ['.bbbb...', 'bbyybb..', 'bykykb..', 'byyyyb.b', 'bbwwbbyb', '.byyyyy.', '..yyyyy.', '..y.y.y.'],
  hydra: ['.G..G..G', 'GkGGkGGk', 'gg.gg.gg', '.g..g..g', '.gg.g.gg', '..ggggg.', '.gGgGgG.', 'gggggggg'],
  boar: ['........', '..kkkk..', '.bbbbbbk', 'bkbbbbbb', 'bbbbbbbb', 'wrbbbbb.', '.wb.b.b.', '..k.k.k.'],
  bird: ['...oo...', 's.oook.s', 'ss.oo.ss', 'sSsoosSs', 'SsSooSsS', 's.SooS.s', '...SS...', '..y..y..'],
  bull: ['y......y', 'yy.ww.yy', '.wwwwww.', '.wkwwkw.', '..wwww..', '..pkkp..', '.wwwwww.', '.ww..ww.'],
  cerberus: ['u..uu..u', 'ruuruuru', 'uuuuuuuu', 'w.uwwu.w', '.uuuuuu.', '.uuuuuu.', '.uu..uu.', '.u....u.'],
  lair: ['........', '...ss...', '..ssss..', '.sskkss.', '.skkkks.', 'sskkkkSs', 'sSkkkkSs', 'SSkkkkSS'],
};
/** The faces of the patron gods. Only this page draws them, so they are not among the pictures that the Godot world shares. */
const FACES = {
  Athena: ['..rrr...', '.ryyyr..', '.yyyyyr.', '.ykppkr.', '.yppppy.', '..pppp..', '.wwwwww.', 'wwwwwwww'],
  Artemis: ['..V..V..', '..bVVb..', '.bbbbbb.', '.bkppkb.', '.bppppb.', '.b.pp.b.', '.gggggg.', 'gggggggg'],
  Hermes: ['w..yy..w', 'wwyyyyww', '.yyyyyy.', '..kppk..', '..pppp..', '...pp...', '.oooooo.', 'oooooooo'],
  Demeter: ['.y.yy.y.', '.yyyyyy.', '.oooooo.', '.okppko.', '.oppppo.', '.o.pp.o.', '.GGGGGG.', 'GGGGGGGG'],
  Asclepius: ['..ssss.g', '.ssssssg', '.skppks.', '.spppps.', '.ssrrss.', '..ssss.g', '.wwwwwwg', 'wwwwwwgg'],
  Poseidon: ['.y.yy.y.', '.yyyyyy.', '.tttttt.', '.tkppkt.', '.tppppt.', '.tttttt.', '..tttt..', 'bbbbbbbb'],
  Hephaestus: ['..SSSS..', '.SSSSSS.', '.rkppkr.', '.rppppr.', '.rrkkrr.', '..rrrr..', '.bbbbbb.', 'bbbbbbbb'],
  Pan: ['y......y', 'yy.bb.yy', '.bbbbbb.', '.bkppkb.', 'bbppppbb', '..bkkb..', '..bbbb..', '.gggggg.'],
};
// The great monsters among them, in the chain's order.
export const BEASTS = ['lion', 'hydra', 'boar', 'bird', 'bull', 'cerberus'];
const pictures = new Map();
export function art(name) {
  if (!pictures.has(name)) {
    const c = el('canvas', { width: 8, height: 8 }), ctx = c.getContext('2d');
    (ART[name] || FACES[name]).forEach((row, y) => [...row].forEach((ink, x) => { if (ink !== '.') { ctx.fillStyle = INK[ink]; ctx.fillRect(x, y, 1, 1); } }));
    pictures.set(name, c);
  }
  return pictures.get(name);
}
export function portrait(name, back) {
  const c = el('canvas', { width: 10, height: 10 }), ctx = c.getContext('2d');
  c.setAttribute('aria-hidden', 'true');
  if (back) { ctx.fillStyle = back; ctx.fillRect(0, 0, 10, 10); }
  ctx.drawImage(art(name), 1, 1);
  return c;
}


// ---------- vases ----------

const CLAY = '#C8622D', LIGHT = '#E08A4A', DARK = '#24130A';
const WIDE = 48, HIGH = 64;
/** How far the vase reaches from its middle, row by row: lip, neck, belly and foot. */
const half = (y) => (y < 3 ? 11 : y < 6 ? 9 : y < 13 ? 7 : y < 57 ? Math.round(7 + 15 * Math.sin(Math.PI * Math.min(1, (y - 12) / 46) ** 0.72)) : y < 60 ? 6 : 10);
const MEANDER = ['oooooo', 'o....o', 'o.oo.o', 'o..o.o', 'oooo.o'];

/** Paints a trip on a vase, black on red clay as in old Athens. */
export function vase(v) {
  const c = el('canvas', { width: WIDE, height: HIGH }), p = c.getContext('2d');
  const dot = (x, y, colour) => { p.fillStyle = colour; p.fillRect(x, y, 1, 1); };
  const on = (x, y) => y >= 0 && y < HIGH && Math.abs(x - WIDE / 2 + 0.5) < half(y);
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) if (on(x, y)) dot(x, y, y < 6 || y >= 53 || x - WIDE / 2 > half(y) - 3 && y > 13 ? DARK : x - WIDE / 2 < 4 - half(y) ? LIGHT : CLAY);
  for (const side of [-1, 1]) for (let y = 4; y < 20; y++) { // its handles
    const out = Math.round(9 + 8 * Math.sin(Math.PI * (y - 4) / 17));
    for (const thick of [0, 1]) dot(WIDE / 2 - (side < 0 ? 1 : 0) + side * (out + thick), y, DARK);
  }
  for (let x = 0; x < WIDE; x++) for (let y = 0; y < 5; y++) if (MEANDER[y][x % 6] === 'o' && on(x, 14 + y) && y + 14 > 13) dot(x, 14 + y, DARK);
  for (let x = 0; x < WIDE; x++) for (const y of [21, 35, 48]) if (on(x, y)) dot(x, y, DARK);
  const figure = (name, x, y, lies) => ART[name].forEach((row, dy) => [...row].forEach((ink, dx) => {
    if (ink === '.') return;
    const [a, b] = lies ? [7 - dy, dx] : [dx, dy];
    if (on(x + a, y + b)) dot(x + a, y + b, 'wyVB'.includes(ink) ? LIGHT : DARK); // light lines are scratched into the black
  }));
  const row = (names, y) => names.forEach((name, i) => figure(name, Math.round(WIDE / 2 - names.length * 9 / 2 + i * 9), y, name === 'player' && !v.home));
  row(['player', ...(v.hind ? ['hind'] : []), ...v.foes, ...(v.won ? ['hoplite'] : v.camps ? ['camp'] : [])].slice(0, 4), 25);
  const below = v.animals.slice(0, 3);
  if (below.length) row(below, 38);
  else for (let x = 0; x < WIDE; x++) if (on(x, 42)) dot(x, 41 + (x % 6 < 3 ? x % 3 : 2 - x % 3), DARK); // waves
  return c;
}
