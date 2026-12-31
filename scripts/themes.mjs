// Night, cream and Christmas for every one of Pip's sites, written out as plain stylesheets.
// crossroads/ (malign.io) is written dark-first, playground/ (malign.me, .tech, .shop) cream-first. This script reads
// each site's own stylesheets and writes the other theme next to them, in the UI brief's Day and Night colours:
//   crossroads/cream.css  rules under body.vn-cream  (the shell's theme button adds that class)
//   playground/night.css  rules under body.vn-night  (night is the default: the pages carry that class)
//   */christmas.css       rules under body.vn-xmas   (night with its navy turned pine green; the shell loads it
//                         from 24 December to 1 January, or when the tree button is pressed)
// Only declarations that name a colour are copied, so layout stays in the site's own files.
// Run `node scripts/themes.mjs` after a colour change; `--check` fails when a written file is out of date.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { christmasLands } from './lands.mjs';

/** @typedef {[number, number, number, number]} RGBA */
/** @typedef {'text' | 'line' | 'shadow' | 'var' | 'bg'} Kind */

/** @param {string} h @returns {RGBA} */
const hexRgb = (h) => {
  h = h.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a];
};
/** @param {RGBA} c @returns {[number, number, number]} */
const hsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
};
/** @param {[number, number, number]} c @param {number} [a] */
const hex = ([h, s, l], a = 1) => {
  /** @param {number} n */
  const f = (n) => {
    const k = (n + h * 12) % 12, aa = s * Math.min(l, 1 - l);
    return Math.round((l - aa * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0').toUpperCase();
  };
  return '#' + f(0) + f(8) + f(4) + (a < 1 ? Math.round(a * 255).toString(16).padStart(2, '0').toUpperCase() : '');
};
/** @param {string} h @param {number} a */
const alpha = (h, a) => (a < 1 ? hex(hsl(hexRgb(h)), a) : h);
/** @param {number} a @param {number} b @param {number} t */
const mix = (a, b, t) => a + (b - a) * t;

// The UI brief's Day column, and its Night column with Mars' sky panels.
const CREAM = { page: '#FFF6E6', panel: '#FFFCF4', ink: '#35173F', soft: '#634A62', line: '#DDB78D' };
const NIGHT = { page: '#131A45', panel: '#1C2558', raised: '#28326E', ink: '#F4F1FF', soft: '#C6CDF0', line: '#434F94', shadow: '#0D1136' };

/** @param {string} prop @returns {Kind} */
const kind = (prop) => {
  if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color|accent-color)$/.test(prop)) return 'text';
  if (/border|outline|column-rule/.test(prop)) return 'line';
  if (/shadow/.test(prop)) return 'shadow';
  if (/^--.*(ink|text|soft|faint|muted)/.test(prop)) return 'text'; // a variable named for words is a word colour
  if (/^--.*-card$/.test(prop)) return 'bg'; // the paper of a card, kept in a variable
  if (/^--/.test(prop)) return 'var';
  return 'bg';
};

/** Night to cream, for crossroads/. @param {string} c @param {Kind} k */
function toCream(c, k) {
  const [r, g, b, a] = hexRgb(c);
  const [h, s, l] = hsl([r, g, b, a]);
  const vivid = s > 0.45 && l > 0.38 && l < 0.82;
  if (k === 'shadow') return l < 0.3 ? alpha(CREAM.ink, Math.min(a, 0.9)) : hex([h, s, Math.max(0.3, 1 - l)], a);
  if (k === 'text') {
    if (l < 0.35) return c; // dark words already sit on a light paper card
    if (l > 0.84) return alpha(CREAM.ink, a);
    if (vivid || (s > 0.3 && l > 0.6)) return hex([h, Math.min(1, s * 0.95), Math.min(0.36, 1 - l)], a); // gold words turn amber
    if (l > 0.6) return CREAM.soft;
    return hex([h, s * 0.5, 1 - l], a);
  }
  if (k === 'line') return vivid ? hex([h, s, Math.min(l, 0.5)], a) : alpha(CREAM.line, a);
  if (vivid && a > 0.6) return c; // gold, mint and violet buttons keep their colour
  if (a < 0.6 && l < 0.45) return hex([0.1, 0.5, 0.97], Math.min(0.9, a + 0.35)); // dark glass becomes light glass
  if (l > 0.84 && k !== 'var') return c; // paper cards stay paper
  if (l < 0.18) return alpha(CREAM.page, a);
  if (l < 0.26) return alpha(CREAM.panel, a);
  if (l < 0.42) return hex([0.09, mix(0.6, s, 0.3), 0.9], a);
  if (l > 0.84) return alpha(CREAM.ink, a); // light ink kept in a variable
  return hex([h, s, 1 - l * 0.55], a);
}

/** Cream to night, for playground/. @param {string} c @param {Kind} k */
function toNight(c, k) {
  const [r, g, b, a] = hexRgb(c);
  const [h, s, l] = hsl([r, g, b, a]);
  const vivid = s > 0.4 && l > 0.3 && l < 0.75;
  const ink = l < 0.3 && s < 0.5;
  if (k === 'shadow') return ink ? alpha(NIGHT.shadow, a) : hex([h, s, Math.min(0.2, l)], a);
  if (k === 'text') {
    if (ink) return alpha(NIGHT.ink, a);
    if (l < 0.5 && s < 0.25) return NIGHT.soft;
    if (l > 0.9) return c; // white words on a coloured button stay white
    return hex([h, Math.min(1, s * 0.9 + 0.1), Math.max(0.72, 1 - l)], a);
  }
  if (k === 'line') {
    if (ink) return alpha(NIGHT.line, a);
    return vivid ? hex([h, s, Math.max(l, 0.55)], a) : hex([h, s * 0.6, 0.38], a);
  }
  if (k === 'var' && ink) return NIGHT.ink;
  if (vivid && a > 0.6) return c; // green, wine, gold and violet buttons keep their colour
  if (ink) return NIGHT.line; // ink used as a fill (pressed chips, the board's grout) becomes the sky line
  if (l > 0.965) return alpha(NIGHT.panel, a); // white cards
  if (l > 0.9 && s < 0.6) return alpha(s < 0.35 ? NIGHT.page : NIGHT.raised, a); // marble
  if (l > 0.8 && (h < 0.17 || h > 0.9)) return alpha(NIGHT.raised, a); // warm paper tints become the raised panel
  if (l > 0.8) { // cool pastel tints become navy with a touch of their hue
    const base = hexRgb(NIGHT.panel), tint = hexRgb(hex([h, Math.max(0.5, s), 0.5]));
    /** @param {number} i */
    const at = (i) => Math.round(base[i] + (tint[i] - base[i]) * 0.22);
    return hex(hsl([at(0), at(1), at(2), 1]), a);
  }
  return hex([h, s, 1 - l], a);
}

/** Night to pine, for Christmas: the navy sky and its blue lines turn dark green; gold, mint, red and violet stay.
 * @param {string} c @param {Kind} _k */
function toPine(c, _k) {
  const [r, g, b, a] = hexRgb(c);
  const [h, s, l] = hsl([r, g, b, a]);
  if (h < 0.53 || h > 0.72 || s < 0.08) return c;
  return hex([0.4, s * (l < 0.5 ? 0.62 : 0.5), l], a);
}

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const RGB = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/g;
const NAMED = /(^|[\s,(])(white|black)(?=$|[\s,)])/g;
/** @param {string} r @param {string} g @param {string} b @param {string} [a] */
const rgbHex = (r, g, b, a) => {
  const al = a === undefined ? 1 : a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a);
  return '#' + [r, g, b].map((v) => (+v).toString(16).padStart(2, '0')).join('').toUpperCase() + (al < 1 ? Math.round(al * 255).toString(16).padStart(2, '0').toUpperCase() : '');
};

// Gold is a fill and a word colour at once: as a fill it keeps the brief's gold, as words on cream it darkens to amber.
const WORD_VARS = { 'vn-cream': { 'var(--gold)': '#8A5000' }, 'vn-night': {} };
/** @param {string} prop @param {string} value @param {(c: string, k: Kind) => string} turn @param {Record<string, string>} [words] */
function recolour(prop, value, turn, words = {}) {
  const k0 = kind(prop.toLowerCase());
  if (k0 === 'text' && !prop.startsWith('--') && words[value.trim()]) return words[value.trim()];
  const v = value.replace(RGB, (_, r, g, b, a) => rgbHex(r, g, b, a)).replace(NAMED, (_, pre, name) => pre + (name === 'white' ? '#FFFFFF' : '#000000'));
  if (!/#[0-9a-fA-F]{3}/.test(v) || /^url\(/.test(v.trim())) return null;
  const k = kind(prop.toLowerCase());
  return v.replace(HEX, (c) => turn(c, k));
}

/** Split at a character outside brackets and strings. @param {string} s @param {string} at */
function split(s, at) {
  const out = []; let depth = 0, quote = '', from = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) { if (ch === quote && s[i - 1] !== '\\') quote = ''; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === at && depth === 0) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return out;
}

/** The selector under the theme class. A leading class the site puts on <body> (kids, journey) joins it.
 * @param {string} sel @param {string} theme @param {Map<string, 'body' | 'both'>} bodies */
function scope(sel, theme, bodies) {
  return split(sel, ',').map((one) => {
    const s = one.trim();
    const lead = s.match(/^((?:\.[\w-]+)+)(?=[\s>+~]|$)/);
    const how = lead ? lead[1].split('.').filter(Boolean).map((c) => bodies.get(c)) : [];
    if (how.length && how.every(Boolean)) return how.includes('both') ? `body.${theme}${s}, body.${theme} ${s}` : `body.${theme}${s}`;
    if (/^(:root|html)\b/.test(s)) return s.replace(/^(:root|html)/, `body.${theme}`).replace(new RegExp(`^body\\.${theme}\\s+body\\b`), `body.${theme}`);
    if (/^body\b/.test(s)) return s.replace(/^body/, `body.${theme}`);
    return `body.${theme} ${s}`;
  }).join(', ');
}

/**
 * Walks one stylesheet: rules inside @media, @supports and @container are kept in their block, @font-face and
 * @keyframes are left out. Returns the recoloured rules as text.
 * @param {string} css @param {string} theme @param {(c: string, k: Kind) => string} turn @param {Map<string, 'body' | 'both'>} bodies
 * @param {(sel: string, theme: string, bodies: Map<string, 'body' | 'both'>) => string} [scoper] an empty answer leaves the rule out
 */
function themed(css, theme, turn, bodies, scoper = scope) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  /** @param {string} pad @returns {string[]} */
  const block = (pad) => {
    const out = [];
    while (i < css.length) {
      while (i < css.length && /\s/.test(css[i])) i++;
      if (css[i] === '}') { i++; break; }
      if (i >= css.length) break;
      let j = i, quote = '', depth = 0;
      for (; j < css.length; j++) {
        const ch = css[j];
        if (quote) { if (ch === quote) quote = ''; continue; }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
        else if (depth === 0 && (ch === '{' || ch === ';')) break;
      }
      const prelude = css.slice(i, j).trim();
      i = j + 1;
      if (css[j] === ';') continue; // @import, @charset
      if (/^@(media|supports|container|layer)\b/.test(prelude)) {
        const inner = block(pad + '  ');
        if (inner.length) out.push(`${pad}${prelude} {\n${inner.join('\n')}\n${pad}}`);
        continue;
      }
      let k = i, d = 1; quote = '';
      for (; k < css.length && d; k++) {
        const ch = css[k];
        if (quote) { if (ch === quote) quote = ''; continue; }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '{') d++;
        else if (ch === '}') d--;
      }
      const body = css.slice(i, k - 1);
      i = k;
      if (prelude.startsWith('@') || /(^|,)\s*(from|to|\d+%)\s*($|,)/.test(prelude)) continue;
      const decls = [];
      for (const decl of split(body, ';')) {
        const at = decl.indexOf(':');
        if (at < 0) continue;
        const prop = decl.slice(0, at).trim(), value = decl.slice(at + 1).trim();
        const important = /!important\s*$/.test(value);
        const turned = recolour(prop, value.replace(/\s*!important\s*$/, ''), turn, theme === 'vn-cream' ? WORD_VARS['vn-cream'] : WORD_VARS['vn-night']);
        if (turned !== null) decls.push(`${prop}: ${turned}${important ? ' !important' : ''}`);
      }
      const where = scoper(prelude, theme, bodies);
      if (decls.length && where) out.push(`${pad}${where} { ${decls.join('; ')}; }`);
    }
    return out;
  };
  return block('').join('\n');
}

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (/** @type {string} */ path) => readFileSync(root + path, 'utf8');

// What the colour rules can't guess: the tokens straight from the brief, and drawings that need an outline.
const CREAM_HAND = `
/* By hand: the brief's Day tokens, and white drawings that need an ink outline on paper. */
body.vn-cream { --ink: #35173F; --soft: #634A62; --gold: #E39B1C; --deep: #FFF6E6; color-scheme: light; background: #FFF6E6; color: #35173F; }
body.vn-cream :is(.h-art, .m-pixel-heart, .pip-help-earth) rect { stroke: #35173F; stroke-width: 0.8px; paint-order: stroke; }
body.vn-cream :is(.h-kicker, .m-kicker, .h-from, .stamp.is-verified, .stamp.is-in-progress, .next-animal.is-ask) { color: #8A5000; }
body.vn-cream .stamp.is-blocked { color: #7A1F3D; }
body.vn-cream.rv :is(.a-emblem, .m-dedication .m-shrine) { background: #1B2250; }
body.vn-cream :is(.pip-help-note, .pip-help-group-title, .gift-note) { color: #634A62; }
body.vn-cream .h-start { color: #35173F; }
body.vn-cream :focus-visible { outline-color: #8A2F5C; }
body.vn-cream :is([href="#everyone"], #everyone) { --c: #8F5E00; }
body.vn-cream :is([href="#kids"], #kids) { --c: #B5530F; }
body.vn-cream :is([href="#teens"], #teens) { --c: #12795A; }
body.vn-cream :is([href="#youngadults"], #youngadults) { --c: #A8324A; }
body.vn-cream :is([href="#adults"], #adults) { --c: #8A2F5C; }
body.vn-cream .m-pick [aria-current="true"] .m-label { color: #FFFFFF; }
body.vn-cream .m-label { color: #35173F; }
body.vn-cream :is(.path-place, .path .arrow) { color: color-mix(in srgb, var(--c) 40%, #35173F); }
body.vn-cream .path:is(:hover, :focus-visible, .waiting, .chosen) :is(.path-name, .path-who, .path-place, .arrow) { color: #35173F; }
body.vn-cream.rv.rv[data-page="music"] .m-actions :is(button, #tap-start).busy { background: #A8324A; color: #FFFFFF; }
body.vn-cream.rv.rv.vn-cream[data-page="roadmap"] .z-game .z-error { color: #9C2340; }
/* Bedtime with Pip stays dark on cream pages too: it is there to go to sleep by. */
body.vn-cream.rv.rv.vn-cream .m-bed, body.vn-cream.rv.rv.vn-cream .m-bed::backdrop { background: #0a0e22; color: #9aa3c9; }
body.vn-cream.rv.rv.vn-cream .m-bed-sky i { background: #c9b27a; }
body.vn-cream.rv.rv.vn-cream .m-bed h2 { color: #9aa3c9; }
body.vn-cream.rv.rv.vn-cream .m-bed button { border-color: #39426e; background: #10152f; color: #9aa3c9; }
`;
const NIGHT_HAND = `
/* By hand: the brief's Night tokens on Mars' sky. */
body.vn-night { --paper: #131A45; --card: #1C2558; --ink: #F4F1FF; --soft: #C6CDF0; --line: #C3B1FF; --sand: #28326E; --sea: #C3B1FF; --gold: #FFCC73; --go: #1F7A45; --wine: #7A1F3D; color-scheme: dark; background: radial-gradient(900px 520px at 50% 0%, #2B3F86 0%, #1C2558 45%, #131A45 100%) fixed; color: #F4F1FF; }
body.vn-night .board { background: #434F94; }
body.vn-night :is(.btn[aria-pressed="true"], .map a[aria-current="page"], .station[aria-pressed="true"]) { background: #C3B1FF; color: #131A45; }
body.vn-night .station[aria-pressed="true"] .station-pip { color: #131A45; }
body.vn-night .book b { color: #1E2A44; }
body.vn-night .welcome-arrow { color: #79E8BE; }
body.vn-night :is(.seed .seed-cells, .sticker-slot.is-grown .sticker-cells) { fill: #79E8BE; }
body.vn-night .kept-action summary { color: #F1B5C9; }
`;

// Christmas: the shell's top bar and the snow, the same on every site.
// A string of lights: red, gold, green and ice-blue bulbs on a dark green wire, 18px tall.
const LIGHTS = `
  radial-gradient(ellipse 4px 6px at 12px 11px, #FF5A52 92%, transparent) 0 0 / 96px 18px repeat-x,
  radial-gradient(ellipse 4px 6px at 36px 11px, #FFD54A 92%, transparent) 0 0 / 96px 18px repeat-x,
  radial-gradient(ellipse 4px 6px at 60px 11px, #63E38F 92%, transparent) 0 0 / 96px 18px repeat-x,
  radial-gradient(ellipse 4px 6px at 84px 11px, #8FD0FF 92%, transparent) 0 0 / 96px 18px repeat-x,
  linear-gradient(#3C6B4E, #3C6B4E) 0 4px / 100% 2px no-repeat`;
/** Christmas trimmings, the same on every site: a string of lights where the top bar's dots were, a Santa hat on
 * Pip's ring, and snow (the page scatters the flakes as .xmas-flake in .xmas-snow).
 * @param {{ root: string, wave: string, brand: string, calm: string }} at */
const festive = (at) => `
/* By hand: lights, a hat and snow. */
${at.root} ${at.wave} { height: 18px; margin-top: -4px; background:${LIGHTS};
  animation: xmas-twinkle 1.6s ease-in-out infinite alternate; }
@keyframes xmas-twinkle { from { filter: drop-shadow(0 0 2px rgba(255, 214, 120, 0.5)) brightness(0.85); } to { filter: drop-shadow(0 0 6px rgba(255, 214, 120, 0.95)) brightness(1.15); } }
${at.root} ${at.brand} { position: relative; }
${at.root} ${at.brand}::before { content: ""; position: absolute; z-index: 1; inset-inline-start: -7px; top: -11px; width: 32px; height: 26px; pointer-events: none; transform: rotate(-16deg);
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 32'%3E%3Cpath d='M5 23C10 7 22 1 33 8l-3 14z' fill='%23D7263D'/%3E%3Crect x='2' y='20' width='31' height='8' rx='4' fill='%23FFFFFF'/%3E%3Ccircle cx='34' cy='9' r='5' fill='%23FFFFFF'/%3E%3C/svg%3E") center / contain no-repeat; }
.xmas-snow { position: fixed; z-index: 30; inset: 0; overflow: hidden; pointer-events: none; user-select: none; }
.xmas-flake { position: absolute; top: -24px; left: var(--x); color: #FFFFFF; opacity: var(--o); font-size: var(--s); line-height: 1; text-shadow: 0 0 6px rgba(255, 255, 255, 0.6);
  animation: xmas-snowfall var(--d) linear var(--w) infinite; will-change: transform; }
@keyframes xmas-snowfall { to { transform: translate3d(var(--drift), calc(100vh + 48px), 0) rotate(240deg); } }
@media (prefers-reduced-motion: reduce) { .xmas-flake { top: var(--y); animation: none; } ${at.root} ${at.wave} { animation: none; } }
${at.calm} .xmas-flake { top: var(--y); animation: none; }
${at.calm} ${at.wave} { animation: none; }
`;
const PINE_SHELL = `
/* By hand: the top bar in pine. */
body.vn-xmas { --vn-marble: #0E2A1D; --vn-sand: #1C4430; --vn-paper: #143524; --vn-ink: #F4F1E6; --vn-soft: #CFE3D6; --vn-sea: #9AD9B4; --vn-gold: #F3B552; --vn-busy: #F3B552; }
body.vn-xmas .vn-xmas-toggle { background: #B3261E; border-color: #F4F1E6; box-shadow: 0 3px 0 #F4F1E6; }
${festive({ root: 'body.vn-xmas', wave: '.vn-wave', brand: '.vn-brand', calm: 'body.vn-larger' })}
${christmasLands(['.vn-xmas{}', '.vn-xmas {}'])}`;
const PINE_HAND_IO = `
/* By hand: the page's pine sky. */
body.vn-xmas { --deep: #0E2A1D; color-scheme: dark; background-color: #0E2A1D; }
body.vn-xmas .j-shortcuts a:first-child { background: var(--gold); }
${PINE_SHELL}`;
const PINE_HAND_ME = `
/* By hand: the brief's Night tokens, in pine. */
body.vn-xmas { --paper: #0E2A1D; --card: #143524; --ink: #F4F1E6; --soft: #CFE3D6; --line: #9AD9B4; --sand: #1C4430; --sea: #9AD9B4; --gold: #F3B552; --go: #1F7A45; --wine: #9E2A2B; color-scheme: dark; background: radial-gradient(900px 520px at 50% 0%, #1F5A3D 0%, #143524 45%, #0E2A1D 100%) fixed; color: #F4F1E6; }
body.vn-xmas .board { background: #2E6146; }
body.vn-xmas :is(.btn[aria-pressed="true"], .map a[aria-current="page"], .station[aria-pressed="true"]) { background: #9AD9B4; color: #0E2A1D; }
body.vn-xmas .station[aria-pressed="true"] .station-pip { color: #0E2A1D; }
body.vn-xmas .book b { color: #1E2A44; }
body.vn-xmas :is(.seed .seed-cells, .sticker-slot.is-grown .sticker-cells) { fill: #6FD49A; }
body.vn-xmas .kept-action summary { color: #F1B5C9; }
body.vn-xmas .four-stops > :nth-child(4) { color: #E5D6FA; }
body.vn-xmas .five-stops > :nth-child(5) { color: #F4B8CC; }
${PINE_SHELL}`;
/** Christmas on playground/ starts from its night theme. @param {string} c @param {Kind} k */
const toPineNight = (c, k) => toPine(toNight(c, k), k);

// gameoflife.digital: its night rules (under :root[data-theme="night"] or body.night) again under [data-xmas], in pine.
/** @param {string} sel */
const publicScope = (sel) => split(sel, ',').map((one) => one.trim()).flatMap((s) => {
  if (s.includes(':root[data-theme="night"]')) return [s.replace(':root[data-theme="night"]', ':root[data-theme="night"][data-xmas]')];
  if (/\bbody\.night\b/.test(s)) return [/^:root\b/.test(s) ? s.replace(/^:root/, ':root[data-xmas]') : `:root[data-xmas] ${s}`];
  return [];
}).join(', ');
const PINE_HAND_GOL = `
/* By hand: the night tokens in pine, and the Christmas tree button. */
:root[data-theme="night"][data-xmas] { --marble: #0E2A1D; --sand: #1C4430; --line: #2C5A40; --paper: #143524; --ink: #F4F1E6; --soft: #CFE3D6; --muted: #A3C4B0;
  --sea: #9AD9B4; --sea-deep: #CDEBD8; --space-bg: #04120B; --star-dim: #D6E8DC; --space-fly: #A8CDB6; }
:root[data-theme="night"][data-xmas] :is(.intro, body.night) { --marble: #0E2A1D; }
:root[data-theme="night"][data-xmas] :is(#nav a[aria-current], .person[aria-pressed="true"]) { color: #0E2A1D; }
.theme.xmas { font-size: 20px; line-height: 1; }
:root[data-xmas] body .theme.xmas { background: #B3261E; border-color: #F4F1E6; color: #FFFFFF; }
/* The home page's own dark top bar, in pine, with the lights hanging under it. */
:root[data-theme="night"][data-xmas] .page > .top { background-color: #0E2A1D; border-bottom-color: #9AD9B430; }
:root[data-theme="night"][data-xmas] .page > .top::after { content: ""; position: absolute; z-index: 2; inset-inline: 0; bottom: -12px; height: 18px; pointer-events: none; background:${LIGHTS};
  animation: xmas-twinkle 1.6s ease-in-out infinite alternate; }
:root.calm[data-xmas] .page > .top::after { animation: none; }
@media (prefers-reduced-motion: reduce) { :root[data-xmas] .page > .top::after { animation: none; } }
${festive({ root: ':root[data-theme="night"][data-xmas]', wave: 'body .wave:not(.bottom, svg)', brand: '.top .brand', calm: ':root.calm' })}
/* On a game screen the brand is the word Home without the ring, so there is nothing to put the hat on. */
:root[data-theme="night"][data-xmas] .top .brand:has(.status:not(:empty))::before { content: none; }
/* Snow that stands still would sit on the words, so it is faint. */
@media (prefers-reduced-motion: reduce) { .xmas-flake { opacity: 0.16; } }
:root.calm .xmas-flake { opacity: 0.16; }
${christmasLands([':root[data-theme="night"][data-xmas] {}'], true)}`;
const GOL = readdirSync(fileURLToPath(new URL('../public', import.meta.url))).filter((f) => f.endsWith('.css') && f !== 'christmas.css').sort();

const CROSSROADS = ['crossroads.css', 'passport-steps.css', 'journey.css', 'music.css', 'heroes.css', 'family.css', 'map.css', 'arcade.css', 'artists.css', 'pip-help.css'];
const PLAYGROUND = ['playground.css', 'pip-riddle.css', 'pip-help.css'];
/** @type {{ out: string, theme: string, turn: (c: string, k: Kind) => string, hand: string, name: string, files: string[], scoper?: (sel: string) => string }[]} */
const SITES = [
  { out: 'crossroads/cream.css', theme: 'vn-cream', turn: toCream, hand: CREAM_HAND, name: 'Cream',
    files: CROSSROADS },
  { out: 'playground/night.css', theme: 'vn-night', turn: toNight, hand: NIGHT_HAND, name: 'Night',
    files: PLAYGROUND },
  { out: 'crossroads/christmas.css', theme: 'vn-xmas', turn: toPine, hand: PINE_HAND_IO, name: 'Christmas', files: CROSSROADS },
  { out: 'playground/christmas.css', theme: 'vn-xmas', turn: toPineNight, hand: PINE_HAND_ME, name: 'Christmas', files: PLAYGROUND },
  { out: 'public/christmas.css', theme: 'vn-xmas', turn: toPine, hand: PINE_HAND_GOL, name: 'Christmas', files: GOL, scoper: publicScope },
];

/** @param {typeof SITES[number]} site */
export function build(site) {
  const dir = site.out.split('/')[0];
  // A class the pages put on <body> joins the theme class (body.vn-night.kids). One that also marks an element
  // (class="..." in a page or script) is written both ways, unless the site styles it as an element of its own
  // (the home page's .journey list), which keeps it a descendant only.
  const files = readdirSync(root + dir).filter((f) => /\.(html|js)$/.test(f)).map((f) => read(`${dir}/${f}`));
  // The adults' bookshop is a page of its own folder but wears the playground's stylesheets.
  if (dir === 'playground') files.push(read('shop-adults/catalogue.html'));
  const css = site.files.map((f) => read(`${dir}/${f}`)).join('\n');
  const onBody = new Set(files.flatMap((t) => (t.match(/<body class="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean)));
  const elsewhere = files.map((t) => t.replace(/<body class="[^"]*"/, '')).join('\n');
  /** @type {Map<string, 'body' | 'both'>} */
  const bodies = new Map();
  for (const c of onBody) {
    if (new RegExp(`(^|[,}]\\s*)\\.${c}\\s*\\{`, 'm').test(css)) continue;
    const marks = new RegExp(`class(?:Name)?\\s*[=:]\\s*['"\`][^'"\`]*\\b${c}\\b|classList\\.(?:add|toggle)\\('${c}'`).test(elsewhere);
    bodies.set(c, marks ? 'both' : 'body');
  }
  const parts = site.files.map((f) => `/* from ${f} */\n${themed(read(`${dir}/${f}`), site.theme, site.turn, bodies, site.scoper)}`).filter((part) => !part.endsWith('*/\n'));
  return `/* ${site.name} for ${dir}/, written by scripts/themes.mjs from the site's own stylesheets: edit those, then run it again. */\n${parts.join('\n\n')}\n${site.hand}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const site of SITES) {
    const text = build(site);
    if (check) { if (read(site.out) !== text) { stale++; console.error(`${site.out} is out of date: run node scripts/themes.mjs`); } }
    else { writeFileSync(root + site.out, text); console.log(`wrote ${site.out} (${text.length} bytes)`); }
  }
  process.exit(stale ? 1 : 0);
}
