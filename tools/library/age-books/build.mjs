// Makes the PDFs of Pip's age books from books.mjs and art.mjs. Needs Playwright with Chromium, on a workstation only.
//   node tools/library/age-books/build.mjs /path/outside/git [--only dreams] [--lang sk,cs or all] [--fonts /path/to/node_modules]
// English uses the fonts of this repository. The other languages use free fonts (SIL Open Font License) from npm: `npm install`
// the packages that fonts.mjs names, in a folder outside the repository, and give its node_modules with --fonts.
// The books for readers of 18 and over are made only where ADULT_BOOKS_SOURCE names the private folder with their words (see books.mjs).
// The PDFs never go into the repository. After the owner approves them, their fingerprints go into ../published.json.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { FONTS, stylesOf } from './fonts.mjs';
import { AGE_BOOKS, PRIVATE } from './books.mjs';
import { booksIn, codes, PETS } from './languages.mjs';

const here = (/** @type {string} */ file) => new URL(file, import.meta.url);
const font = (/** @type {string} */ file) => `url(data:font/woff2;base64,${readFileSync(here(file)).toString('base64')}) format("woff2")`;
const OWN = `
@font-face { font-family: Pangolin; src: ${font('pangolin.woff2')}; }
@font-face { font-family: Nunito; font-weight: 200 1000; src: ${font('../../../playground/nunito.woff2')}; }
`;
const CSS = readFileSync(here('book.css'), 'utf8');

/** **bold** and *a book's name*. @param {string} text */
const words = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
const each = (/** @type {any[] | undefined} */ list, /** @type {(item: any, i: number) => string} */ draw) => (list || []).map(draw).join('');

/** @param {import('./books.mjs').Book} book @param {(text: string) => string} [say] @param {string} [lang] */
export function html(book, say = (text) => text, lang = 'en') {
  const style = stylesOf(lang), count = (/** @type {number} */ n) => String(n).replace(/\d/g, (d) => style.digits[Number(d)] || d);
  const help = count((AGE_BOOKS.find((b) => b.key === book.key)?.pages.findIndex((p) => p.title === 'When it’s too much') ?? -1) + 2);
  /** The steps of a ladder carry numbers too. */
  const numbered = (/** @type {string} */ art) => art.replace(/(<text[^>]*>)(\d+)(?=<\/text>)/g, (_all, open, n) => open + count(Number(n)));
  const page = (/** @type {import('./books.mjs').Page} */ p, /** @type {number} */ i) => {
    const body = (p.title ? `<h1>${words(p.title)}</h1>` : '') + each(p.text, (t) => `<p>${words(t.replace('{help}', help))}</p>`)
      + (p.list ? `<ol>${each(p.list, (t) => `<li>${words(t)}</li>`)}</ol>` : '')
      + (p.chips ? `<div class="chips">${each(p.chips, (t) => `<span>${words(t)}</span>`)}</div>` : '')
      + (p.cards ? `<div class="cards n${p.cards.length}">${each(p.cards, ([icon, name, text]) => `<div class="card">${icon}<strong>${words(name)}</strong>${text ? `<span>${words(text)}</span>` : ''}</div>`)}</div>` : '')
      + (p.columns ? `<div class="columns n${p.columns.length}">${each(p.columns, ([name, ...rows]) => `<div class="card"><strong>${words(name)}</strong>${each(rows, (t) => `<span${t ? (/[:：]$/.test(t) ? ' class="fill"' : '') : ' class="blank"'}>${words(t)}</span>`)}</div>`)}</div>` : '')
      + (p.boxes ? `<div class="boxes">${each(p.boxes, (t) => `<div><span>${words(t)}</span></div>`)}</div>` : '')
      + (p.lines ? `<div class="lines">${each(p.lines, (t) => `<div><span>${words(t)}</span></div>`)}</div>` : '')
      + numbered(p.scene || '')
      + (p.help ? `<div class="help">${each(p.help, ([number, text]) => `<div><b>${number}</b><span>${words(text)}</span></div>`)}</div>` : '')
      + (p.certificate ? `<div class="certificate"><p>${words(say('This certificate says that'))}</p><div class="name"></div><p>${words(p.certificate)}</p><strong>${words(say('Pip'))}</strong></div>` : '')
      + (p.note ? `<aside>${words(p.note.replace('{help}', help))}</aside>` : '');
    const side = numbered(p.art || '') + (p.draw !== undefined ? `<div class="draw">${words(p.draw)}</div>` : '');
    return `<section class="${p.end ? 'night end' : p.tone || 'white'} ${side ? 'beside' : 'whole'}${p.left ? ' art-left' : ''}${p.small ? ' small' : ''}${p.art && p.draw !== undefined ? ' both' : ''}">
      <header>${p.part ? `${count(p.part)} · ${words(book.parts[p.part - 1])}` : ''}</header><em class="badge">${book.badge}</em>
      <main><div class="words">${body}</div>${side ? `<div class="side">${side}</div>` : ''}</main><footer><span>${words(book.title)}</span>${p.part ? `<i class="road">${book.parts.map((_, n) => `<u class="${n + 1 === p.part ? 'here' : ''}"></u>`).join('')}</i>` : ''}<span>${count(i + 2)}</span></footer></section>`;
  };
  return `<!doctype html><html lang="${style.lang}"${style.dir}><meta charset="utf-8"><title>${book.title}</title>${style.links}<style>${lang === 'en' ? OWN : ''}${CSS}${style.css}</style><body class="${book.size}${style.name}">
    <section class="cover night beside"><main><div class="words"><em class="badge">${book.badge}</em><h1>${words(book.title)}</h1><p>${words(book.sub)}</p><p class="free">${words(book.free ?? say('Free for everyone.'))}</p></div><div class="side">${book.cover}</div></main></section>
    ${book.pages.map(page).join('')}</body></html>`;
}

/** The same bytes every time: Chromium writes the hour into the file. @param {Buffer} pdf */
const timeless = (pdf) => Buffer.from(pdf.toString('latin1').replace(/\(D:\d{14}([^)]*)\)/g, (_all, zone) => `(D:20261223000000${zone})`), 'latin1');

/** Runs in the page: folds and fits the words in the pictures, then makes the words of a full page smaller until they fit.
 * Gives the pages that still have too much, and the pages whose words had to shrink. */
function fit() {
  const measure = (/** @type {SVGTextElement} */ t, /** @type {string} */ text) => { t.textContent = text; return t.getComputedTextLength(); };
  const smaller = (/** @type {SVGTextElement} */ t, /** @type {number} */ by) => { const size = parseFloat(getComputedStyle(t).fontSize); t.style.fontSize = `${Math.floor(size * by * 10) / 10}px`; };
  const loose = /^(ja|zh|th)/.test(document.documentElement.lang);
  /** @type {string[]} */ const tight = [];
  for (const t of /** @type {NodeListOf<SVGTextElement>} */ (document.querySelectorAll('svg text[data-fold]'))) {
    const text = t.textContent || '', room = Number(t.dataset.fold) - 8, tall = document.body.classList.contains('tall');
    const view = /** @type {SVGSVGElement} */ (t.closest('svg')).viewBox.baseVal, lines = Math.min(3, Math.floor((view.y + view.height - 268) / 21) + 1);
    const parts = loose ? [...new Intl.Segmenter(document.documentElement.lang, { granularity: 'word' }).segment(text)].map((s) => s.segment) : text.split(/(?<= )/);
    /** The most even way to set the parts on a number of lines. @param {number} many @param {number} from @returns {{ wide: number, lines: string[] }} */
    const set = (many, from = 0) => {
      const rest = parts.slice(from).join('').trim();
      if (many === 1) return { wide: measure(t, rest), lines: [rest] };
      let best = { wide: Infinity, lines: [rest] };
      for (let cut = from + 1; cut <= parts.length - many + 1; cut++) { const line = parts.slice(from, cut).join('').trim(), next = set(many - 1, cut), wide = Math.max(measure(t, line), next.wide); if (wide < best.wide) best = { wide, lines: [line, ...next.lines] }; }
      return best;
    };
    let found = set(1);
    for (let many = 2; found.wide > room && many <= Math.min(lines, parts.length); many++) { const next = set(many); if (next.wide < found.wide) found = next; }
    if (found.wide > room) { smaller(t, room / found.wide); if (room / found.wide < .6) tight.push(text); }
    t.textContent = '';
    found.lines.forEach((line, n) => { const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan'); span.setAttribute('x', t.getAttribute('x') || ''); span.setAttribute('dy', n ? '21' : tall ? '5' : '0'); span.textContent = line; t.append(span); });
  }
  for (const t of /** @type {NodeListOf<SVGTextElement>} */ (document.querySelectorAll('svg text[data-room]'))) {
    const by = Number(t.dataset.room) / t.getComputedTextLength();
    if (by < 1) smaller(t, by);
    if (by < .5) tight.push(t.textContent || '');
  }
  const wide = (/** @type {Element} */ n) => { const range = document.createRange(); range.selectNodeContents(n); return range.getBoundingClientRect(); };
  const over = (/** @type {Element} */ s) => {
    const box = s.getBoundingClientRect(), foot = s.querySelector('footer')?.getBoundingClientRect().top ?? box.bottom;
    const header = s.querySelector('header'), top = header?.getBoundingClientRect().bottom ?? box.top;
    const badge = s.querySelector(':scope > .badge')?.getBoundingClientRect();
    return [...s.querySelectorAll('main *')].some((n) => {
      if (n.closest('svg') && n.tagName !== 'svg') return false;
      const r = n.getBoundingClientRect();
      if (r.bottom > foot + 1 || r.top < top - 1 || r.right > box.right - 20 || r.left < box.left + 20) return true;
      if (badge && n.matches('h1, p')) { const t = wide(n); if (t.top < badge.bottom + 2 && t.right > badge.left - 6 && t.left < badge.right + 6) return true; }
      if (n.closest('svg') || !n.textContent?.trim() || !n.matches('h1, p, li, aside, strong, span, .card, .draw, .help > div, .boxes > div')) return false;
      const inside = wide(n), room = (n.closest('.card, .draw, .chips, .help > div, .boxes > div, .words, .side') || n).getBoundingClientRect();
      return inside.right > room.right + 1 || inside.left < room.left - 1 || inside.bottom > room.bottom + 6;
    });
  };
  /** @type {number[]} */ const full = []; /** @type {string[]} */ const shrunk = [];
  /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('section')).forEach((s, i) => {
    const header = s.querySelector('header'), badge = s.querySelector('.badge');
    if (header?.textContent && badge) { const a = wide(header), b = badge.getBoundingClientRect(); if (a.left < b.right + 6 && b.left < a.right + 6) tight.push(`top of page ${i + 1}`); }
    if (!over(s)) return;
    const start = getComputedStyle(s), sizes = ['--h', '--p', '--s'].map((name) => /** @type {[string, number]} */ ([name, parseFloat(start.getPropertyValue(name))]));
    for (let k = .96; k > (i ? .6 : .44); k -= .04) {
      s.style.setProperty('--k', k.toFixed(2));
      for (const [name, size] of sizes) s.style.setProperty(name, `${(size * k).toFixed(1)}px`);
      if (!over(s)) { shrunk.push(`${i + 1} (${Math.round(k * 100)}%)`); return; }
    }
    full.push(i + 1);
  });
  return { full, shrunk, tight };
}

if (process.argv[1]?.endsWith('build.mjs')) {
  const out = process.argv[2], option = (/** @type {string} */ name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : '');
  if (!out || out.startsWith('--')) throw new Error('Give a folder outside the repository.');
  const only = option('--only'), lang = option('--lang') || 'en', fonts = option('--fonts');
  const langs = lang === 'all' ? ['en', ...codes(), ...Object.keys(PETS)] : lang.split(',');
  if (!fonts && langs.some((code) => code !== 'en' && !(code in PETS))) throw new Error(`Give --fonts with the node_modules that holds ${FONTS.join(' ')}`);
  if (!PRIVATE) console.error('Without ADULT_BOOKS_SOURCE: only the open books are made, not those for 18 and over.');
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  let bad = 0;
  const jobs = langs.flatMap((code) => { const { books, say, lang } = booksIn(code); return books.filter((b) => !only || b.key === only).map((book) => ({ lang, say, book })); });
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { lang, say, book } = job, tab = await browser.newPage({ viewport: { width: 906, height: 642 } });
      /** @type {string[]} */ const lost = [];
      await tab.route('http://fonts.local/**', async (/** @type {any} */ route) => {
        const path = normalize(new URL(route.request().url()).pathname);
        try { await route.fulfill({ body: readFileSync(join(fonts, path)), contentType: extname(path) === '.css' ? 'text/css' : 'font/woff2', headers: { 'access-control-allow-origin': '*' } }); } catch { lost.push(path); await route.abort(); }
      });
      await tab.setContent(html(book, say, lang));
      await tab.evaluate(async () => { await document.fonts.ready; });
      const { full, shrunk, tight } = await tab.evaluate(fit);
      // A page whose words or drawings reach past its paper stops the build, and so does a missing font.
      if (lost.length || full.length) { bad++; console.error(`${book.file}: ${lost.length ? `no font ${lost.join(', ')}; ` : ''}too much on page ${full.join(', ')}`); }
      const pdf = timeless(await tab.pdf({ width: '906px', height: '642px', printBackground: true, pageRanges: `1-${book.pages.length + 1}` }));
      writeFileSync(join(out, book.file), pdf);
      console.log(book.file, book.pages.length + 1, 'pages', createHash('sha256').update(pdf).digest('hex'), shrunk.length ? `smaller: ${shrunk.join(', ')}` : '', tight.length ? `tight: ${tight.join(' | ')}` : '');
      await tab.close();
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  await browser.close();
  if (bad) process.exitCode = 1;
}
