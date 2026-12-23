// Makes the PDFs of Pip's age books from books.mjs and art.mjs. Needs Playwright with Chromium, on a workstation only.
//   node tools/library/age-books/build.mjs /path/outside/git [--only dreams]
// The PDFs never go into the repository. After the owner approves them, their fingerprints go into ../published.json.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { AGE_BOOKS } from './books.mjs';

const here = (/** @type {string} */ file) => new URL(file, import.meta.url);
const font = (/** @type {string} */ file) => `url(data:font/woff2;base64,${readFileSync(here(file)).toString('base64')}) format("woff2")`;
const CSS = `
@font-face { font-family: Pangolin; src: ${font('pangolin.woff2')}; }
@font-face { font-family: Nunito; font-weight: 200 1000; src: ${font('../../../playground/nunito.woff2')}; }
${readFileSync(here('book.css'), 'utf8')}`;

/** **bold** and *a book's name*. @param {string} text */
const words = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
const each = (/** @type {any[] | undefined} */ list, /** @type {(item: any, i: number) => string} */ draw) => (list || []).map(draw).join('');

/** @param {import('./books.mjs').Book} book */
export function html(book) {
  const help = book.pages.findIndex((p) => p.title === 'When it’s too much') + 2;
  const page = (/** @type {import('./books.mjs').Page} */ p, /** @type {number} */ i) => {
    const body = (p.title ? `<h1>${words(p.title)}</h1>` : '') + each(p.text, (t) => `<p>${words(t.replace('{help}', String(help)))}</p>`)
      + (p.list ? `<ol>${each(p.list, (t) => `<li>${words(t)}</li>`)}</ol>` : '')
      + (p.chips ? `<div class="chips">${each(p.chips, (t) => `<span>${words(t)}</span>`)}</div>` : '')
      + (p.cards ? `<div class="cards n${p.cards.length}">${each(p.cards, ([icon, name, text]) => `<div class="card">${icon}<strong>${words(name)}</strong>${text ? `<span>${words(text)}</span>` : ''}</div>`)}</div>` : '')
      + (p.columns ? `<div class="columns n${p.columns.length}">${each(p.columns, ([name, ...rows]) => `<div class="card"><strong>${words(name)}</strong>${each(rows, (t) => `<span${t ? '' : ' class="blank"'}>${words(t)}</span>`)}</div>`)}</div>` : '')
      + (p.boxes ? `<div class="boxes">${each(p.boxes, (t) => `<div><span>${words(t)}</span></div>`)}</div>` : '')
      + (p.lines ? `<div class="lines">${each(p.lines, (t) => `<div><span>${words(t)}</span></div>`)}</div>` : '')
      + (p.scene || '')
      + (p.help ? `<div class="help">${each(p.help, ([number, text]) => `<div><b>${number}</b><span>${words(text)}</span></div>`)}</div>` : '')
      + (p.certificate ? `<div class="certificate"><p>This certificate says that</p><div class="name"></div><p>${words(p.certificate)}</p><strong>Pip</strong></div>` : '')
      + (p.note ? `<aside>${words(p.note.replace('{help}', String(help)))}</aside>` : '');
    const side = (p.art || '') + (p.draw !== undefined ? `<div class="draw">${words(p.draw)}</div>` : '');
    return `<section class="${p.end ? 'night end' : p.tone || 'white'} ${side ? 'beside' : 'whole'}${p.left ? ' art-left' : ''}${p.small ? ' small' : ''}${p.art && p.draw !== undefined ? ' both' : ''}">
      <header>${p.part ? `${p.part} · ${words(book.parts[p.part - 1])}` : ''}</header><em class="badge">${book.badge}</em>
      <main><div class="words">${body}</div>${side ? `<div class="side">${side}</div>` : ''}</main><footer><span>${words(book.title)}</span>${p.part ? `<i class="road">${book.parts.map((_, n) => `<u class="${n + 1 === p.part ? 'here' : ''}"></u>`).join('')}</i>` : ''}<span>${i + 2}</span></footer></section>`;
  };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${book.title}</title><style>${CSS}</style><body class="${book.size}">
    <section class="cover night beside"><main><div class="words"><em class="badge">${book.badge}</em><h1>${words(book.title)}</h1><p>${words(book.sub)}</p><p class="free">Free for everyone.</p></div><div class="side">${book.cover}</div></main></section>
    ${book.pages.map(page).join('')}</body></html>`;
}

/** The same bytes every time: Chromium writes the hour into the file. @param {Buffer} pdf */
const timeless = (pdf) => Buffer.from(pdf.toString('latin1').replace(/\(D:\d{14}([^)]*)\)/g, (_all, zone) => `(D:20261223000000${zone})`), 'latin1');

if (process.argv[1]?.endsWith('build.mjs')) {
  const out = process.argv[2];
  if (!out || out.startsWith('--')) throw new Error('Give a folder outside the repository.');
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  let bad = 0;
  await Promise.all(AGE_BOOKS.filter((b) => !only || b.key === only).map(async (book) => {
    const tab = await browser.newPage({ viewport: { width: 906, height: 642 } });
    await tab.setContent(html(book));
    await tab.evaluate(() => document.fonts.ready);
    // A page whose words or drawings reach past its paper stops the build.
    const over = await tab.evaluate(() => [...document.querySelectorAll('section')].flatMap((s, i) => {
      const box = s.getBoundingClientRect(), foot = s.querySelector('footer')?.getBoundingClientRect().top ?? box.bottom;
      const top = s.querySelector('header')?.getBoundingClientRect().bottom ?? box.top;
      return [...s.querySelectorAll('main *')].some((n) => { if (n.closest('svg') && n.tagName !== 'svg') return false; const r = n.getBoundingClientRect(); return r.bottom > foot + 1 || r.top < top - 1 || r.right > box.right - 20 || r.left < box.left + 20; }) ? [i + 1] : [];
    }));
    if (over.length) { bad++; console.error(`${book.file}: too much on page ${over.join(', ')}`); }
    const pdf = timeless(await tab.pdf({ width: '906px', height: '642px', printBackground: true, pageRanges: `1-${book.pages.length + 1}` }));
    writeFileSync(join(out, book.file), pdf);
    console.log(book.file, book.pages.length + 1, 'pages', createHash('sha256').update(pdf).digest('hex'));
  }));
  await browser.close();
  if (bad) process.exitCode = 1;
}
