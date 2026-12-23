// The small flag beside each language in the top bar and the language lists. A language belongs to nobody's country
// alone, so its own name always stands beside the flag in a list and is what a screen reader reads.
// Drawn here as plain vectors, because Windows shows no flag emoji. Copied as it is into crossroads/ and playground/
// (scripts/shared-world.mjs). It keeps nothing and sends nothing.
// The language can also stand first in an address: /de/, /en/#games. The web server takes it off again before it looks
// for the file (deploy/vps-setup.sh), so every page is one file and its own links stay in that language.

/** Every language a person speaks here, by its own name. The four animals have no flag. @type {Readonly<Record<string, string>>} */
export const FLAG_NAMES = Object.freeze({
  en: 'English', de: 'Deutsch', nl: 'Nederlands', da: 'Dansk', sv: 'Svenska', no: 'Norsk', cs: 'Čeština', sk: 'Slovenčina',
  pl: 'Polski', uk: 'Українська', ru: 'Русский', es: 'Español', fr: 'Français', it: 'Italiano', pt: 'Português', ro: 'Română',
  hu: 'Magyar', fi: 'Suomi', el: 'Ελληνικά', tr: 'Türkçe', ar: 'العربية', he: 'עברית', fa: 'فارسی', ur: 'اردو',
  hi: 'हिन्दी', bn: 'বাংলা', zh: '中文', ja: '日本語', ko: '한국어', vi: 'Tiếng Việt', th: 'ภาษาไทย', id: 'Bahasa Indonesia',
  ms: 'Bahasa Melayu', tl: 'Tagalog', sw: 'Kiswahili',
});

const W = '#fff';
/** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} fill */
const box = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
/** @param {string} d @param {string} fill */
const shape = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
/** @param {string} d @param {string} stroke @param {number} width */
const line = (d, stroke, width) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
/** @param {number} x @param {number} y @param {number} r @param {string} fill */
const disc = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
/** Stripes from top to bottom, each as [colour, height]. @param {...[string, number]} list */
const rows = (...list) => { let y = 0; return list.map(([fill, h]) => { const one = box(0, y, 30, h, fill); y += h; return one; }).join(''); };
/** Three equal upright stripes. @param {string} a @param {string} b @param {string} c */
const columns = (a, b, c) => box(0, 0, 10, 20, a) + box(10, 0, 10, 20, b) + box(20, 0, 10, 20, c);
/** Three equal stripes. @param {string} a @param {string} b @param {string} c */
const thirds = (a, b, c) => rows([a, 6.67], [b, 6.67], [c, 6.66]);
/** A cross with its upright nearer the pole. @param {string} ground @param {string} arm @param {string} [inner] */
const nordic = (ground, arm, inner) => box(0, 0, 30, 20, ground) + box(8, 0, 5, 20, arm) + box(0, 7.5, 30, 5, arm)
  + (inner ? box(9.4, 0, 2.2, 20, inner) + box(0, 8.9, 30, 2.2, inner) : '');
/** A star with `n` points. @param {number} x @param {number} y @param {number} r @param {string} fill @param {number} [n] @param {number} [turn] in degrees */
const star = (x, y, r, fill, n = 5, turn = 0) => shape('M' + Array.from({ length: n * 2 }, (_, i) => {
  const angle = Math.PI * (i / n + turn / 180), far = i % 2 ? r * 0.4 : r;
  return `${(x + far * Math.sin(angle)).toFixed(2)} ${(y - far * Math.cos(angle)).toFixed(2)}`;
}).join('L') + 'Z', fill);
/** A crescent open to the right. @param {number} x @param {number} y @param {number} r @param {string} fill @param {string} ground @param {number} [dx] @param {number} [dy] */
const moon = (x, y, r, fill, ground, dx = r * 0.32, dy = 0) => disc(x, y, r, fill) + disc(x + dx, y + dy, r * 0.8, ground);

/** @type {Readonly<Record<string, string>>} */
const FLAGS = Object.freeze({
  en: box(0, 0, 30, 20, '#012169') + line('M0 0L30 20M30 0L0 20', W, 4) + line('M0 0L30 20M30 0L0 20', '#C8102E', 1.6)
    + line('M15 0V20M0 10H30', W, 6.4) + line('M15 0V20M0 10H30', '#C8102E', 3.8),
  de: thirds('#1A1A1A', '#DD0000', '#FFCE00'),
  nl: thirds('#AE1C28', W, '#21468B'),
  da: nordic('#C8102E', W),
  sv: nordic('#006AA7', '#FECC00'),
  no: nordic('#BA0C2F', W, '#00205B'),
  fi: nordic(W, '#003580'),
  cs: rows([W, 10], ['#D7141A', 10]) + shape('M0 0L15 10 0 20Z', '#11457E'),
  sk: thirds(W, '#0B4EA2', '#EE1C25') + shape('M4 5H13V11Q13 15 8.5 17 4 15 4 11Z', W) + shape('M4.7 5.7H12.3V11Q12.3 14.3 8.5 16.2 4.7 14.3 4.7 11Z', '#EE1C25')
    + line('M8.5 6.7V14M6.7 8.5H10.3M6 10.8H11', W, 1.1),
  pl: rows([W, 10], ['#DC143C', 10]),
  uk: rows(['#0057B7', 10], ['#FFD700', 10]),
  ru: thirds(W, '#0039A6', '#D52B1E'),
  es: rows(['#AA151B', 5], ['#F1BF00', 10], ['#AA151B', 5]) + box(6.5, 7.5, 4, 5, '#AA151B') + box(7.6, 8.5, 1.8, 3, '#F1BF00'),
  fr: columns('#0055A4', W, '#EF4135'),
  it: columns('#008C45', '#F4F9FF', '#CD212A'),
  pt: box(0, 0, 12, 20, '#046A38') + box(12, 0, 18, 20, '#DA291C') + disc(12, 10, 4.4, '#FFE900') + box(9.9, 7.4, 4.2, 5.2, '#DA291C') + box(11, 8.5, 2, 3, W),
  ro: columns('#002B7F', '#FCD116', '#CE1126'),
  hu: thirds('#CD2A3E', W, '#436F4D'),
  el: Array.from({ length: 9 }, (_, i) => box(0, i * 20 / 9, 30, 20 / 9 + 0.05, i % 2 ? W : '#0D5EAF')).join('') + box(0, 0, 11.1, 11.1, '#0D5EAF') + line('M5.55 0V11.1M0 5.55H11.1', W, 2.2),
  tr: box(0, 0, 30, 20, '#E30A17') + moon(11, 10, 5, W, '#E30A17', 1.4) + star(17.8, 10, 2.6, W, 5, -90),
  ar: thirds('#CE1126', W, '#1A1A1A') + shape('M15 7.3L17.6 8.3 16.8 11.6 15 12.9 13.2 11.6 12.4 8.3Z', '#C09300'),
  he: box(0, 0, 30, 20, W) + box(0, 2.2, 30, 3, '#0038B8') + box(0, 14.8, 30, 3, '#0038B8') + line('M15 6.2L18.3 11.9H11.7ZM15 13.8L11.7 8.1H18.3Z', '#0038B8', 0.9),
  fa: thirds('#239F40', W, '#DA0000') + line('M15 7.6V12.4M13.2 8.2Q11.8 10.5 14 12.2M16.8 8.2Q18.2 10.5 16 12.2', '#DA0000', 0.9),
  ur: box(0, 0, 30, 20, '#01411C') + box(0, 0, 7.5, 20, W) + moon(18.3, 10.3, 5.2, W, '#01411C', 1.5, -1.3) + star(21.4, 7, 2, W, 5, 40),
  hi: thirds('#FF9933', W, '#138808') + '<circle cx="15" cy="10" r="2.5" fill="none" stroke="#000080" stroke-width=".7"/>' + line('M15 7.5V12.5M12.5 10H17.5M13.2 8.2L16.8 11.8M16.8 8.2L13.2 11.8', '#000080', 0.35),
  bn: box(0, 0, 30, 20, '#006A4E') + disc(13.5, 10, 6, '#F42A41'),
  zh: box(0, 0, 30, 20, '#EE1C25') + star(5.5, 5.8, 3.4, '#FFFF00') + star(10.8, 2.4, 1.2, '#FFFF00', 5, 20) + star(12.8, 4.6, 1.2, '#FFFF00', 5, 45) + star(12.8, 7.5, 1.2, '#FFFF00') + star(10.8, 9.7, 1.2, '#FFFF00', 5, 20),
  ja: box(0, 0, 30, 20, W) + disc(15, 10, 6, '#BC002D'),
  ko: box(0, 0, 30, 20, W) + disc(15, 10, 5, '#CD2E3A') + shape('M10 10A5 5 0 0 0 20 10A2.5 2.5 0 0 0 15 10A2.5 2.5 0 0 1 10 10Z', '#0047A0')
    + line('M4.3 6.6L7 2.8M5.4 7.4L8.1 3.6M6.5 8.2L9.2 4.4M23 2.8L25.7 6.6M21.9 3.6L24.6 7.4M20.8 4.4L23.5 8.2M4.3 13.4L7 17.2M5.4 12.6L8.1 16.4M6.5 11.8L9.2 15.6M23 17.2L25.7 13.4M21.9 16.4L24.6 12.6M20.8 15.6L23.5 11.8', '#1A1A1A', 0.8),
  vi: box(0, 0, 30, 20, '#DA251D') + star(15, 10.4, 6, '#FFFF00'),
  th: rows(['#A51931', 3.34], [W, 3.33], ['#2D2A4A', 6.66], [W, 3.33], ['#A51931', 3.34]),
  id: rows(['#CE1126', 10], [W, 10]),
  ms: Array.from({ length: 14 }, (_, i) => box(0, i * 20 / 14, 30, 20 / 14 + 0.05, i % 2 ? W : '#CC0001')).join('') + box(0, 0, 15, 11.43, '#010066') + moon(6.2, 5.7, 4, '#FFCC00', '#010066', 1.2) + star(10.2, 5.7, 2.8, '#FFCC00', 11),
  tl: rows(['#0038A8', 10], ['#CE1126', 10]) + shape('M0 0L17.3 10 0 20Z', W) + star(5.8, 10, 3.2, '#FCD116', 8) + star(1.8, 3.6, 1.1, '#FCD116') + star(1.8, 16.4, 1.1, '#FCD116') + star(14, 10, 1.1, '#FCD116'),
  sw: shape('M0 0H30L0 20Z', '#1EB53A') + shape('M30 0V20H0Z', '#00A3DD') + line('M-2 21.3L32 -1.3', '#FCD116', 7) + line('M-2 21.3L32 -1.3', '#1A1A1A', 4.6),
});

/** The flag of a language as decorative SVG, or nothing when it has none. @param {string} code */
export function languageFlag(code) {
  if (!Object.hasOwn(FLAGS, code)) return '';
  return `<svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true" focusable="false" pointer-events="none">${FLAGS[code]}</svg>`;
}

const ADDRESS = new RegExp(`^/(${Object.keys(FLAG_NAMES).join('|')})(?=/)`);
const OURS = /^(?:(?:www\.)?(?:malign\.(?:io|me|tech|shop)|gameoflife\.digital)|shop\.(?:malign\.(?:me|tech)|gameoflife\.digital))$/;

/** The language an address names, or nothing. @param {string} [path] */
export const addressLanguage = (path = globalThis.location?.pathname ?? '') => ADDRESS.exec(path)?.[1] ?? '';

/** An address without its language: /de/map.html is the page /map.html. @param {string} path */
export const plainPath = path => path.replace(ADDRESS, '');

/** The same address in a language, on Pip's own sites only. Anything else comes back as it is.
 * @param {string} href Absolute address @param {string} [code] */
export function inLanguage(href, code = addressLanguage()) {
  if (!code || !URL.canParse(href)) return href;
  const to = new URL(href);
  if (to.protocol !== 'https:' || to.port || !OURS.test(to.hostname) || addressLanguage(to.pathname)) return href;
  to.pathname = '/' + code + to.pathname;
  return to.href;
}

/** Whether this server knows addresses with a language in them. An older setup does not: then only the kept choice
 * counts. A picture answers, because these pages may not fetch. @param {string} code @returns {Promise<boolean>} */
export const languageServed = code => new Promise(resolve => {
  const probe = new Image();
  probe.onload = () => resolve(true);
  probe.onerror = () => resolve(false);
  setTimeout(resolve, 3000, false);
  probe.src = `/${code}/wolf.svg`;
});

/** The page's own address in a language; the four animals have none. @param {string} code */
export const addressIn = code => (Object.hasOwn(FLAG_NAMES, code) ? '/' + code : '') + plainPath(location.pathname) + location.search + location.hash;

/** After a change of language in place, the address follows. @param {string} code */
export async function followLanguage(code) {
  if (addressLanguage() || (Object.hasOwn(FLAG_NAMES, code) && await languageServed(code))) {
    history.replaceState(history.state, '', addressIn(code));
  }
}

let carrying = false;
/** Links to Pip's other sites keep the language of this page's address. Set as the link is used, so its first address
 * stays the one the page compares. @param {(link: HTMLAnchorElement) => boolean} [leave] links that go their own way */
export function carryLanguage(leave = () => false) {
  if (carrying) return;
  carrying = true;
  for (const type of ['click', 'auxclick', 'contextmenu']) document.addEventListener(type, event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') || leave(link)) return;
    const to = inLanguage(link.href);
    if (to !== link.href) link.href = to;
  }, true);
}
