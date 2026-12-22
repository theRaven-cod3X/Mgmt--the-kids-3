// Pip's lands: writes the pictures and colours of each place, with the look every page shares (scripts/lands.css), into
// crossroads/shell.css and playground/shell.css (malign.io, .me, .tech, .shop) and public/lands.css (gameoflife.digital).
// and raven/common/raven.css (the Raven sites, night only; their policy allows no data pictures, so these are files).
// It also writes the land and colours of the live forum and wiki (deploy/forum-theme, deploy/wiki/Common.css).
// The pictures are 288 x 64 squares, one pixel each, drawn by tools/lands.py and kept inside the stylesheets as data.
// Run `node scripts/lands.mjs` after a change; `--check` fails when a written file is out of date.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ path) => readFileSync(new URL(path, root), 'utf8');

/** What each colour is for: raise a card, well a hollow in it (press: a button on a card), rule a line, quiet small words, hue the place's own accent.
 * sky is the top of the picture, dusk and glow the two colours under it, ground its foot. rows is the land's height.
 * @typedef {{ sky: string, dusk: string, glow: string, ground: string, raise: string, well: string, rule: string, quiet: string, hue: string }} Look */
/** @type {Record<string, { rows: number, night: Look, day: Look }>} */
export const PLACES = {
  garden: { rows: 40,
    night: { sky: '#0A2230', dusk: '#0C3340', glow: '#12564F', ground: '#0B2F2C', raise: '#164A3F', well: '#08231F', rule: '#3E8F6B', quiet: '#BFE3CD', hue: '#8CF0B4' },
    day: { sky: '#CDEBE3', dusk: '#DDF0DC', glow: '#F3F0CF', ground: '#EAF3DC', raise: '#D3EBCB', well: '#DDECD0', rule: '#8CC48F', quiet: '#3F5F4B', hue: '#1D6B45' } },
  workshop: { rows: 48,
    night: { sky: '#0A1A33', dusk: '#0D2A4A', glow: '#125069', ground: '#0A1C34', raise: '#153B5A', well: '#071527', rule: '#3A86A6', quiet: '#B9DCE8', hue: '#7FE9D8' },
    day: { sky: '#CFE6EE', dusk: '#DDEDEC', glow: '#F4EBD2', ground: '#E9F1EE', raise: '#CDE5EA', well: '#DCEBEB', rule: '#7FB3C2', quiet: '#3C5866', hue: '#1C6679' } },
  shop: { rows: 52,
    night: { sky: '#251036', dusk: '#43174F', glow: '#7A2560', ground: '#1F0E30', raise: '#45204F', well: '#150821', rule: '#9A4A78', quiet: '#E9C6D8', hue: '#FFB199' },
    day: { sky: '#FFDCD6', dusk: '#FFE3CF', glow: '#FFEBCB', ground: '#FFF3E4', raise: '#FFDCCB', well: '#FBE2D2', rule: '#DDA396', quiet: '#6B4152', hue: '#A82F45' } },
  books: { rows: 42,
    night: { sky: '#14123A', dusk: '#241C5C', glow: '#43318A', ground: '#120F33', raise: '#2B2468', well: '#0B0924', rule: '#6656B4', quiet: '#CFC8F2', hue: '#C9B8FF' },
    day: { sky: '#E4DCF4', dusk: '#EFE3EE', glow: '#FBEAD6', ground: '#F7F0E4', raise: '#E6DCF0', well: '#ECE3EE', rule: '#B9A6D6', quiet: '#574A72', hue: '#61419A' } },
  music: { rows: 53,
    night: { sky: '#1C0C2C', dusk: '#3A1145', glow: '#73195A', ground: '#1A0B29', raise: '#4A1650', well: '#12061D', rule: '#A83A72', quiet: '#F0C2D6', hue: '#FF9DB4' },
    day: { sky: '#FFD9DE', dusk: '#FFE0D3', glow: '#FFE9C9', ground: '#FFF1E8', raise: '#FFD6D0', well: '#FBDDD6', rule: '#E3A2A6', quiet: '#70404F', hue: '#A8264D' } },
  heroes: { rows: 46,
    night: { sky: '#0A1130', dusk: '#0F1C49', glow: '#1B3570', ground: '#0B1433', raise: '#1B3068', well: '#070D25', rule: '#4E72B8', quiet: '#C3D3F2', hue: '#A9C6FF' },
    day: { sky: '#CBDDF4', dusk: '#DDE6F1', glow: '#F3ECD9', ground: '#EEF1F6', raise: '#D5E1F3', well: '#DDE6F2', rule: '#9DB7DD', quiet: '#435673', hue: '#2C5A9E' } },
  village: { rows: 50,
    night: { sky: '#20143F', dusk: '#432058', glow: '#8C3C63', ground: '#1B1136', raise: '#45265F', well: '#120A26', rule: '#8F5590', quiet: '#E2C8E4', hue: '#FFB48A' },
    day: { sky: '#FFDCC8', dusk: '#FFE4C6', glow: '#FFEBC4', ground: '#FFF2E0', raise: '#FFDFC4', well: '#FAE5CF', rule: '#DDB08E', quiet: '#69495C', hue: '#A13E34' } },
  temple: { rows: 46,
    night: { sky: '#0B1330', dusk: '#16224C', glow: '#33406E', ground: '#0C1230', raise: '#27305C', well: '#070B1E', rule: '#7E7257', quiet: '#D8D3C4', hue: '#F2C66B' },
    day: { sky: '#DCE3F1', dusk: '#ECE8E4', glow: '#FBEBCF', ground: '#FAF3E3', raise: '#EFE2C2', well: '#F1E8D2', rule: '#CDB586', quiet: '#5C523F', hue: '#80560E' } },
  ideas: { rows: 45,
    night: { sky: '#1A1540', dusk: '#33205F', glow: '#6B3A86', ground: '#17112F', raise: '#3B2465', well: '#0F0A21', rule: '#7B52B0', quiet: '#DBC9F0', hue: '#E3B8FF' },
    day: { sky: '#F1DDF0', dusk: '#F9E2E2', glow: '#FFEBCF', ground: '#FBF1EE', raise: '#F3DCEB', well: '#F3E3EA', rule: '#D1A9CC', quiet: '#614669', hue: '#84409C' } },
  mint: { rows: 55,
    night: { sky: '#1A0F0B', dusk: '#3A1E10', glow: '#7A4316', ground: '#1C110B', raise: '#3A2415', well: '#110A06', rule: '#94693A', quiet: '#E8D3B4', hue: '#FFC857' },
    day: { sky: '#F9E6C2', dusk: '#FBEBCB', glow: '#FDE9BE', ground: '#FFF6E4', raise: '#F8E3B9', well: '#F6E9CF', rule: '#CFA35A', quiet: '#5F4529', hue: '#8A4A08' } },
  mars: { rows: 42,
    night: { sky: '#1E1038', dusk: '#3F1848', glow: '#8A2F4C', ground: '#2A0F2A', raise: '#582040', well: '#1B081C', rule: '#A94A52', quiet: '#F2C8BE', hue: '#FFB07C' },
    day: { sky: '#FFD8C2', dusk: '#FFE6BA', glow: '#FFC07A', ground: '#FFF0DE', raise: '#FFD9BA', well: '#FCE3CB', rule: '#E3A77F', quiet: '#70463A', hue: '#A53A1D' } },
};
/** The dukát's place is only on gameoflife.digital, for adults: the other sites never load it. */
const GAME_ONLY = ['mint'];
PLACES.nightsky = PLACES.heroes; // The heroes' own pages: the same night with nobody in it, so the emblem stands alone.

const picture = (/** @type {string} */ name, /** @type {string} */ look) =>
  `url("data:image/png;base64,${readFileSync(new URL(`brand/lands/${name}-${look}.png`, root)).toString('base64')}")`;
/** @param {Look} c @param {boolean} day */
const colours = (c, day) => `--pl-sky: ${c.sky}; --pl-dusk: ${c.dusk}; --pl-glow: ${c.glow}; --pl-ground: ${c.ground}; --pl-raise: ${c.raise}; --pl-well: ${c.well}; --pl-rule: ${c.rule}; --pl-quiet: ${c.quiet}; --pl-hue: ${c.hue}; --pl-press: ${day ? c.ground : c.well}; `
  + (day ? '--pl-word: #2B1638; --pl-dock: #2B1638; --pl-grid: #FFFFFF40;' : `--pl-word: #FBF6FF; --pl-dock: ${c.well}; --pl-grid: #0000001C;`);

/** Every place's rules. `day` lists the selectors that mean daylight on that site; {} stands for the place.
 * @param {string[]} day @param {boolean} [auto] pages with no theme of their own follow the device */
function places(day, auto = false) {
  const names = Object.keys(PLACES).filter((n) => auto || !GAME_ONLY.includes(n)), at = (/** @type {string} */ n) => `[data-place="${n}"]`;
  const light = names.map((n) => [n, `--pl-land: var(--land-${n}-day); ${colours(PLACES[n].day, true)}`]);
  return [
    `:root {\n${names.flatMap((n) => [`  --land-${n}: ${picture(n, 'night')};`, `  --land-${n}-day: ${picture(n, 'day')};`]).join('\n')}\n}`,
    ...names.map((n) => `${at(n)} { --pl-rows: ${PLACES[n].rows}; --pl-land: var(--land-${n}); ${colours(PLACES[n].night, false)} }`),
    ...light.map(([n, css]) => `${day.map((s) => s.replace('{}', at(n))).join(', ')} { ${css} }`),
    ...(auto ? [`@media (prefers-color-scheme: light) {\n${light.map(([n, css]) => `  :root:not([data-theme]) ${at(n)} { ${css} }`).join('\n')}\n}`] : []),
  ].join('\n');
}

/** Christmas on every land: snow on the hills, a pine sky, and Pip in his hat. Written into christmas.css by themes.mjs,
 * so only a visitor who sees Christmas downloads it. @param {string[]} when the selectors that mean Christmas, with {} @param {boolean} [game] the game's own sheet */
export function christmasLands(when, game = false) {
  const names = Object.keys(PLACES).filter((n) => game || !GAME_ONLY.includes(n));
  const sel = (/** @type {string} */ to) => when.map((s) => s.replace('{}', to)).join(', ');
  return `/* Pip's lands at Christmas (scripts/lands.mjs): snow, a pine sky and Pip's hat. */
:root {\n${names.map((n) => `  --land-${n}-xmas: ${picture(n, 'xmas')};`).join('\n')}\n}
${sel('[data-place]')} { --pl-sky: #0C2419; --pl-dusk: #123524; --pl-glow: #1D4A33; --pl-ground: #0E2A1D; --pl-raise: #1D4631; --pl-well: #071A11; --pl-rule: #3E7A5C; --pl-quiet: #CFE3D6; --pl-hue: #FFCC73; --pl-press: #071A11; --pl-word: #F4F1E6; --pl-dock: #071A11; --pl-grid: #0000001C; }
${names.map((n) => `${sel(`[data-place="${n}"]`)} { --pl-land: var(--land-${n}-xmas); }`).join('\n')}
`;
}

// The scripts Berkshire Swash cannot draw: their titles are set in Nunito, a little smaller.
const LANGS = 'ar bn el fa he hi ja ko ro ru th uk ur vi zh'.split(' ').map((l) => `:lang(${l})`).join(', ');
/** @param {string} body @param {string} calm */
const core = (body, calm) => read('scripts/lands.css').trimEnd().replace(/\bLANGS\b/g, LANGS).replace(/\bBODY\b/g, body).replace(/\bCALM\b/g, calm);

/** The land behind each Raven edition. The adults' and the large-print edition share the temple. @type {Record<string, string>} */
export const RAVEN_PLACES = { crossroads: 'mars', garden: 'garden', workshop: 'workshop', ideas: 'ideas', adults: 'temple', seniors: 'temple' };
const ravenLands = [...new Set(Object.values(RAVEN_PLACES))];
/** Files the Raven sites serve themselves, copied as they are. @type {[string, string][]} */
export const RAVEN_FILES = [
  ...ravenLands.map((n) => /** @type {[string, string]} */ ([`brand/lands/${n}-night.png`, `raven/common/land-${n}.png`])),
  ['public/berkshire.woff2', 'raven/common/berkshire.woff2'], ['public/nunito.woff2', 'raven/common/nunito.woff2'],
];

const start = "/* Pip's lands · written by scripts/lands.mjs */", end = "/* End of Pip's lands */";
/** The live forum (Discourse) stands in the village and the live wiki (MediaWiki) in the library, like their guides in public/.
 * They cannot fetch this site's files, so their land and the title's letters travel inside their own stylesheets. */
const titleFont = () => `@font-face { font-family: 'Berkshire Swash'; src: url("data:font/woff2;base64,${readFileSync(new URL('public/berkshire.woff2', root)).toString('base64')}") format('woff2'); font-weight: 400; font-display: swap; }`;
/** @param {string} place @param {boolean} day */
const landOf = (place, day) => `--pl-land: ${picture(place, day ? 'day' : 'night')}; ${colours(PLACES[place][day ? 'day' : 'night'], day)}`;
/** Discourse compiles this file once for each colour scheme, so the land follows the reader's day or night. */
const forumColours = () => `// Pip's lands for the forum · written by scripts/lands.mjs. Do not edit by hand.
@if schemeType() == "dark" {
  :root { ${landOf('village', false)} }
} @else {
  :root { ${landOf('village', true)} }
}
`;
/** Night only when the wiki's night mode is on (Vector's own switch), or when the reader leaves it to a device that asks for dark. */
const wikiLand = () => `${titleFont()}
:root { ${landOf('books', true)} }
html.skin-theme-clientpref-night { ${landOf('books', false)} }
@media ( prefers-color-scheme: dark ) { html.skin-theme-clientpref-os { ${landOf('books', false)} } }`;

/** @returns {Record<string, string>} */
export function files() {
  /** @type {Record<string, string>} */
  const out = {};
  const block = [start, core('body.rv.rv[data-place]', 'body.rv.rv:not(.vn-larger)'), places(['.vn-cream{}', '.vn-cream {}']), end].join('\n');
  for (const path of ['crossroads/shell.css', 'playground/shell.css']) {
    const css = read(path), a = css.indexOf(start), b = css.indexOf(end);
    if (a < 0 || b < a) throw Error(`Missing the markers of Pip's lands in ${path}`);
    out[path] = css.slice(0, a) + block + css.slice(b + end.length);
  }
  out['public/lands.css'] = [start, core('body[data-place][data-place]', ':root:not(.slow, .calm) body[data-place][data-place]'), places([':root[data-theme="day"] {}'], true), end, ''].join('\n');
  const raven = read('raven/common/raven.css'), a = raven.indexOf(start), b = raven.indexOf(end);
  if (a < 0 || b < a) throw Error('Missing the markers of Pip\'s lands in raven/common/raven.css');
  out['raven/common/raven.css'] = raven.slice(0, a) + [start, core('body[data-place][data-place]', 'html:not(.large) body[data-place][data-place]'),
    ...ravenLands.map((n) => `[data-place="${n}"] { --pl-rows: ${PLACES[n].rows}; --pl-land: url("land-${n}.png"); ${colours(PLACES[n].night, false)} }`), end].join('\n') + raven.slice(b + end.length);
  out['deploy/forum-theme/common/color_definitions.scss'] = forumColours();
  for (const [path, from, to, text] of /** @type {[string, string, string, string][]} */ ([
    ['deploy/forum-theme/common/common.scss', '// Pip\'s title letters · written by scripts/lands.mjs', '// End of Pip\'s title letters', titleFont()],
    ['deploy/wiki/Common.css', start, end, wikiLand()],
  ])) {
    const css = read(path), a = css.indexOf(from), b = css.indexOf(to);
    if (a < 0 || b < a) throw Error(`Missing the markers of Pip's lands in ${path}`);
    out[path] = css.slice(0, a) + from + '\n' + text + '\n' + css.slice(b);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [path, text] of Object.entries(files())) {
    if (read(path) === text) continue;
    if (check) { stale++; console.error(`${path} is out of date: run node scripts/lands.mjs`); }
    else { writeFileSync(new URL(path, root), text); console.log(`wrote ${path} (${text.length} bytes)`); }
  }
  for (const [from, to] of RAVEN_FILES) {
    const source = readFileSync(new URL(from, root)), target = new URL(to, root);
    if (existsSync(target) && source.equals(readFileSync(target))) continue;
    if (check) { stale++; console.error(`${to} is out of date: run node scripts/lands.mjs`); }
    else { writeFileSync(target, source); console.log(`wrote ${to}`); }
  }
  process.exit(stale ? 1 : 0);
}
