// Pip's heroes on malign.io: the dedication of the game (PIP_FRIENDS in public/config.js, the same list, a test checks),
// one page each (hero-<key>.html, written by scripts/heroes.mjs) and all of them on heroes.html.
// A hero is a dedication and a goal, never an endorsement: name and office only, never a likeness. Each one's picture is
// that hero's own symbol drawn in square cells, the way Pip draws, and it comes alive cell by cell on the page.
// No DOM here, so the script that writes the pages can read it too.

/** @typedef {{ key: string, icon: string, who: string, title: string, memory?: boolean, office?: boolean, reached?: boolean, art: string, wave?: boolean, drawn: string }} Hero */

// The colours of the cells. Flags keep their own colours; everything else is the game's.
/** @type {Record<string, string>} */
export const INK = {
  y: '#F5D547', w: '#FFFFFF', o: '#F2A33A', r: '#D7263D', b: '#2E73C9', g: '#9FD3FF',
  U: '#0057B7', Y: '#FFD700', // Ukraine
  R: '#B22234', N: '#3C3B6E', // the United States
  u: '#5B92E5', // the blue of the United Nations
  E: '#003399', G: '#FFCC00', // the European Union
  C: '#11457E', c: '#D7141A', // the Czech Republic
  k: '#1E2A44', l: '#3E9B5F', p: '#9B7FD4', P: '#E9E3F7', m: '#E9E3F7', // ink, leaf, the crystal ball and its light, the moon
};

/** @type {readonly Hero[]} */
export const HEROES = Object.freeze([
  { key: 'tesla', icon: '⚡', who: 'Nikola Tesla', title: 'Inventor', memory: true, drawn: 'A bolt of lightning',
    art: `
................
.........yyyy...
........yyyy....
.......yyyy.....
......yyyy......
.....yyyy.......
....yyyyyyyyy...
...yyyyyyyyy....
.........yyy....
........yyy.....
.......yyy......
......yy........
.....yy.........
....yy..........
...y............
................` },
  { key: 'musk', icon: '🚀', who: 'Mr. Elon Musk', title: 'Builder of space rockets and electric cars', drawn: 'A space rocket',
    art: `
.......ww.......
......wwww......
......wwww......
.....wwwwww.....
.....wwggww.....
.....wwggww.....
.....wwwwww.....
.....wwwwww.....
.....wwwwww.....
....rwwwwwwr....
...rrwwwwwwrr...
...rr.wwww.rr...
......oooo......
.......oo.......
......o.yo......
.......yy.......` },
  { key: 'zelenskyy', icon: '🇺🇦', who: 'Mr. Volodymyr Zelenskyy', title: 'President of Ukraine', wave: true, drawn: 'The flag of Ukraine',
    art: `
................
................
................
UUUUUUUUUUUUUUUU
UUUUUUUUUUUUUUUU
UUUUUUUUUUUUUUUU
UUUUUUUUUUUUUUUU
UUUUUUUUUUUUUUUU
YYYYYYYYYYYYYYYY
YYYYYYYYYYYYYYYY
YYYYYYYYYYYYYYYY
YYYYYYYYYYYYYYYY
YYYYYYYYYYYYYYYY
................
................
................` },
  { key: 'trump', icon: '🇺🇸', who: 'Mr. Donald Trump', title: 'President of the United States', wave: true, drawn: 'The flag of the United States',
    art: `
................
................
NwNwNwNRRRRRRRRR
NNwNwNNwwwwwwwww
NwNwNwNRRRRRRRRR
NNwNwNNwwwwwwwww
NwNwNwNRRRRRRRRR
NNNNNNNwwwwwwwww
RRRRRRRRRRRRRRRR
wwwwwwwwwwwwwwww
RRRRRRRRRRRRRRRR
wwwwwwwwwwwwwwww
RRRRRRRRRRRRRRRR
................
................
................` },
  { key: 'un', icon: '🇺🇳', who: 'The Secretary-General', title: 'United Nations', office: true, drawn: 'Our one planet',
    art: `
................
.....uuuuuu.....
...uuuwuuwuuu...
..uuuwuuuuwuuu..
..uuwuuuuuuwuu..
.uuuwuuuuuuwuuu.
.uuwuuuuuuuuwuu.
.wwwwwwwwwwwwww.
.uuwuuuuuuuuwuu.
.uuuwuuuuuuwuuu.
..uuwuuuuuuwuu..
..uuuwuuuuwuuu..
...uuuwuuwuuu...
.....uuuuuu.....
................
................` },
  { key: 'eu', icon: '🇪🇺', who: 'The leaders', title: 'European Union', office: true, wave: true, drawn: 'Twelve gold stars in a circle',
    art: `
................
................
EEEEEEEEEEEEEEEE
EEEEEEEGEEEEEEEE
EEEEEGEEEGEEEEEE
EEEEEEEEEEEEEEEE
EEEEGEEEEEGEEEEE
EEEEEEEEEEEEEEEE
EEEGEEEEEEEGEEEE
EEEEEEEEEEEEEEEE
EEEEGEEEEEGEEEEE
EEEEEEEEEEEEEEEE
EEEEEGEGEGEEEEEE
EEEEEEEEEEEEEEEE
................
................` },
  { key: 'cz', icon: '🇨🇿', who: 'The President', title: 'Czech Republic', office: true, wave: true, drawn: 'The flag of the Czech Republic',
    art: `
................
................
................
Cwwwwwwwwwwwwwww
CCwwwwwwwwwwwwww
CCCwwwwwwwwwwwww
CCCCwwwwwwwwwwww
CCCCCwwwwwwwwwww
CCCCCccccccccccc
CCCCcccccccccccc
CCCccccccccccccc
CCcccccccccccccc
Cccccccccccccccc
................
................
................` },
]);

// The shrine of the music page (music.html): the owner's favourite Slovak artist, the muse of the music. Not one of the
// game's PIP_FRIENDS, but drawn and dedicated the same way: a name and the owner's own words, a symbol, never a likeness.
/** @type {Hero} */
export const SAUL = Object.freeze({ key: 'saul', icon: '🎵', who: 'SAUL', title: 'Slovak artist', drawn: 'A note of music in a little shrine',
  art: `
......yyyy......
....yy....yy....
...y........y...
..y.....ww...y..
..y.....www..y..
.y......w.ww..y.
.y......w..w..y.
.y......w.....y.
.y......w.....y.
.y...www......y.
.y..wwww......y.
.y..wwww......y.
.y...ww.......y.
.y............y.
yyyyyyyyyyyyyyyy
.rr..rr..rr..rr.` });

// The same sentences as the game's heroes page (public/app.js, friends()).
export const NOTE = 'The maker of this game chose these heroes. They don’t know about this page, and they are not part of the game.';
export const LEAD = 'These are the people the maker of this game looks up to. Pip is carrying a heart to each of them.';
/** @param {Hero} h */
export const stateOf = (h) => (h.memory ? 'memory' : h.reached ? 'reached' : 'way');
/** @type {Record<string, string>} */
export const STATE = { memory: '⭐ In memory', way: '🧡 A heart on its way', reached: '💛 Reached' };
/** Who the page is for, as a sentence would say it: an office keeps its country. @param {Hero} h */
const named = (h) => (h.office ? `${h.who.replace(/^The /, 'the ')} of the ${h.title}` : `${h.who}, ${h.title.charAt(0).toLowerCase() + h.title.slice(1)}`);
/** The dedication on a hero's own page, spoken to the child reading it. @param {Hero} h */
export const dedication = (h) => (h.memory
  ? `This page is for ${named(h)}. He isn’t with us any more, so Pip keeps a star for him here. It lights up every time you wake up a world.`
  : `This page is for ${named(h)}. Pip flew all the way from Mars to bring a heart, and keeps it safe here until it arrives. Every world you grow helps it on its way.`);

/**
 * A hero's symbol as an SVG of square cells. Each cell carries its own delay, from the middle outwards with a little
 * chance in it (a fixed recipe, the same at every visit), so the picture comes alive the way a world does.
 * A decorative picture (beside a name that already says who) is hidden from screen readers instead of read twice.
 * @param {Hero} h @param {string} className @param {boolean} decorative
 */
export function artSvg(h, className = 'h-art', decorative = false) {
  const rows = h.art.trim().split('\n');
  let seed = h.key.length * 7919 + h.key.charCodeAt(0);
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cells = [];
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const ink = INK[rows[y][x]];
    if (!ink) continue;
    const delay = (Math.hypot(x - 7.5, y - 7.5) * 0.06 + rand() * 0.35).toFixed(2);
    cells.push(`<rect x="${x * 10 + 1}" y="${y * 10 + 1}" width="8" height="8" rx="1.5" fill="${ink}" style="--d:${delay}s;--x:${x}"/>`);
  }
  const named = decorative ? 'aria-hidden="true"' : `role="img" aria-label="${h.drawn}, drawn in square cells"`;
  return `<svg class="${className}${h.wave ? ' wave' : ''}" viewBox="0 0 160 160" ${named}>${cells.join('')}</svg>`;
}
