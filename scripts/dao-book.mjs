// The book of the Game of Life DAO, as one PDF for every member: the Charter, the dukát's tokenomics and the chain,
// with a notice at the front that the book will change through the DAO. Run it after any of those three change:
//
//   node scripts/dao-book.mjs             writes public/dao/the-dao-book-<edition>.pdf, the-dao-book.pdf (the
//                                         newest) and public/dao/editions.json (every edition and its fingerprint)
//   node scripts/dao-book.mjs --check     only says whether the newest edition matches the sources
//
// The edition is the first 12 hexadecimal characters of the SHA-256 of the three sources together, so the same
// text always makes the same edition. A new cover, date or change note cannot replace an existing edition.
// It prints with Playwright's Chromium (present in the project's cloud workspace; elsewhere: npx playwright install
// chromium). The game never needs it: the PDF is built once and served as a plain file.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'dao');
export const SOURCES = ['docs/CHARTER.md', 'docs/TOKENOMICS.md', 'docs/CHAIN.md'];
const TITLE = 'The book of the Game of Life DAO';

/** @param {string} text */
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Bold, italic, code and links, on one line of escaped text. @param {string} text */
export function inline(text) {
  return escape(text)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => picture(src, alt))
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
}
// A picture in the documents (a path from docs/), put into the book itself so the PDF needs nothing else.
/** @param {string} src @param {string} alt */
function picture(src, alt) {
  const file = path.join(ROOT, 'docs', src.replace(/&amp;/g, '&'));
  if (!/\.(png|svg)$/.test(file) || !file.startsWith(ROOT) || !existsSync(file)) return alt;
  const type = file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  return `<img class="figure" alt="${alt}" src="data:${type};base64,${readFileSync(file).toString('base64')}">`;
}
/** @param {string} text */
export const slug = (text) => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The Markdown these documents use, as HTML: headings, paragraphs, lists, tables, quotes and rules.
 * @param {string} md @param {string} prefix for the headings' ids @returns {{ html: string, headings: { level: number, text: string, id: string }[] }}
 */
export function markdown(md, prefix) {
  const lines = md.replace(/\r/g, '').split('\n'), out = [], headings = [];
  let i = 0;
  const cells = (/** @type {string} */ l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length, text = h[2].replace(/\*\*/g, ''), id = `${prefix}-${slug(text)}`;
      headings.push({ level, text, id });
      out.push(`<h${level} id="${id}">${inline(h[2])}</h${level}>`);
      i++; continue;
    }
    if (/^---+\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
    if (line.startsWith('|') && i + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const head = cells(line), align = cells(lines[i + 1]).map((c) => (c.endsWith(':') ? ' class="num"' : ''));
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].startsWith('|')) { rows.push(cells(lines[i])); i++; }
      out.push(`<table><thead><tr>${head.map((c, k) => `<th${align[k] || ''}>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, k) => `<td${align[k] || ''}>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    if (line.startsWith('>')) {
      const quote = [];
      while (i < lines.length && lines[i].startsWith('>')) { quote.push(lines[i].replace(/^>\s?/, '')); i++; }
      out.push(`<blockquote>${quote.join('\n').split(/\n\s*\n/).map((p) => `<p>${inline(p.replace(/\n/g, ' '))}</p>`).join('')}</blockquote>`);
      continue;
    }
    const bullet = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (bullet) {
      const ordered = /\d/.test(bullet[2]), items = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (m && /\d/.test(m[2]) === ordered && m[1].length === 0) { items.push(m[3]); i++; continue; }
        if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1] += ' ' + lines[i].trim(); i++; continue; }
        break;
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||>|---+\s*$|\s*([-*]|\d+\.)\s)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    if (!para.length) { para.push(line.trim()); i++; }
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return { html: out.join('\n'), headings };
}

/** The edition of a set of sources. @param {string[]} texts */
export const editionOf = (texts) => createHash('sha256').update(texts.join('\n\u0000\n')).digest('hex').slice(0, 12);

// The notice at the front of every edition: this book changes through the DAO.
export const NOTICE = [
  'This book will change, and the DAO will change it.',
  'This edition was written in the founding term, when the Founder steers in the Senate’s place (Part IV). Once the Senate’s seats are filled, one for each field of work, science and art, 27 in all (Part III), each senator reads the parts that touch their field, the Senate prepares the changes and explains them, and the Assembly votes on them, one member, one vote. Until then any member may propose a change with an initiative (Part II).',
  'Every new edition is announced on the DAO page of the game, to every member, with its fingerprint. The older editions stay there too, so anyone can see what changed and when.',
];

/** The whole book as one HTML page. @param {{ texts: string[], edition: string, date: string }} b */
export function bookHtml({ texts, edition, date }) {
  const parts = texts.map((md, k) => markdown(md, `part${k + 1}`));
  const toc = parts.flatMap((p) => p.headings.filter((h) => h.level <= 2)).map((h) => `<li class="toc-${h.level}"><a href="#${h.id}">${inline(h.text)}</a></li>`).join('');
  const glider = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]].map(([x, y]) => `<rect x="${x * 30}" y="${y * 30}" width="27" height="27" fill="#1F5FA8"/>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${TITLE}</title><style>
  @page { size: A4; margin: 22mm 20mm 24mm; }
  body { font-family: 'Nunito', 'Helvetica Neue', Arial, sans-serif; color: #1E2A44; font-size: 10.6pt; line-height: 1.5; }
  h1, h2, h3, h4 { font-family: 'Fredoka', 'Helvetica Neue', Arial, sans-serif; color: #1F5FA8; line-height: 1.15; break-after: avoid; }
  h1 { font-size: 24pt; border-bottom: 2px solid #1F5FA8; padding-bottom: 6px; margin: 0 0 14px; break-before: page; }
  h2 { font-size: 15pt; margin: 20px 0 8px; } h3 { font-size: 12pt; color: #1E2A44; margin: 14px 0 6px; }
  p, li { orphans: 3; widows: 3; } a { color: #1F5FA8; text-decoration: none; }
  code { font-family: ui-monospace, Menlo, monospace; font-size: 9pt; color: #1F5FA8; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 9.4pt; break-inside: auto; }
  th { text-align: left; background: #EEF2F8; border-bottom: 2px solid #1F5FA8; padding: 6px 8px; }
  td { border-bottom: 1px solid #D9DEE8; padding: 5px 8px; vertical-align: top; } tr { break-inside: avoid; }
  .num { text-align: right; } img.figure { display: block; width: 160px; height: 160px; margin: 8px auto 4px; }
  blockquote { margin: 10px 0; padding: 6px 14px; border-left: 4px solid #E39B1C; background: #FBF6EA; }
  hr { border: none; border-top: 1px solid #D9DEE8; width: 40%; margin: 18px auto; }
  .cover { height: 245mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .cover h1 { border: none; break-before: avoid; font-size: 30pt; color: #1E2A44; margin: 28px 0 10px; }
  .cover .sub { color: #6B6F7B; font-size: 13pt; } .cover .line { width: 80px; border-top: 2px solid #1F5FA8; margin: 18px auto; }
  .cover .foot { margin-top: auto; color: #6B6F7B; font-size: 9pt; font-style: italic; } .cover .sign { font-weight: 800; font-style: normal; color: #1E2A44; margin-top: 10px; }
  .notice { break-before: page; } .notice h1 { break-before: avoid; }
  .notice .stamp { display: inline-block; border: 2px solid #E39B1C; color: #A35400; border-radius: 8px; padding: 3px 10px; font-weight: 800; font-size: 9pt; }
  .toc { break-before: page; } .toc ul { list-style: none; padding: 0; columns: 1; } .toc li { margin: 2px 0; } .toc .toc-1 { font-weight: 800; margin-top: 10px; } .toc .toc-2 { padding-left: 18px; }
  </style></head><body>
  <section class="cover"><svg viewBox="0 0 87 87" width="96" height="96" aria-hidden="true">${glider}</svg>
    <h1>${TITLE}</h1><p class="sub">The Charter, the dukát and its tokenomics, the validators, honours and grants, and the chain</p>
    <div class="line"></div><p>PIP THE BOT LLM, gameoflife.digital</p>
    <div class="foot"><p>A draft for the beta. Nothing in it runs on a chain yet, and the dukát is worth nothing.<br>Long live democracy. Long live the play. Long live Cosmos.</p>
    <p>Edition ${edition}, ${date}, built from ${SOURCES.join(', ')}</p><p class="sign">R.P.T.P ❤</p></div></section>
  <section class="notice"><h1>A notice to every member</h1><p class="stamp">Edition ${edition}, ${date}</p>${NOTICE.map((p, k) => (k ? `<p>${inline(p)}</p>` : `<h2>${inline(p)}</h2>`)).join('')}
    <div class="toc"><h1 style="break-before: avoid">Contents</h1><ul>${toc}</ul></div></section>
  ${parts.map((p) => `<section>${p.html}</section>`).join('\n')}
  </body></html>`;
}

/** @param {string[]} argv */
async function main(argv) {
  const texts = SOURCES.map((f) => readFileSync(path.join(ROOT, f), 'utf8'));
  const edition = editionOf(texts), date = new Date().toISOString().slice(0, 10);
  const listFile = path.join(OUT, 'editions.json');
  const list = existsSync(listFile) ? /** @type {{ latest: string, editions: { edition: string, file: string }[] }} */ (JSON.parse(readFileSync(listFile, 'utf8'))) : { latest: '', editions: [] };
  if (argv.includes('--check')) {
    console.log(list.latest === edition ? `The newest edition, ${edition}, matches the sources.` : `The sources make edition ${edition}; the newest built is ${list.latest || 'none'}. Run node scripts/dao-book.mjs`);
    process.exitCode = list.latest === edition ? 0 : 1;
    return;
  }
  const file = `the-dao-book-${edition}.pdf`;
  const target = path.join(OUT, file);
  // A published ID stays reserved even when a file or index entry is missing. Check before loading Playwright.
  if (list.latest === edition || list.editions.some((e) => e.edition === edition || e.file === file) || existsSync(target)) {
    console.error(`Edition ${edition} already exists. Keep its original PDF and fingerprint. Use --check to compare the sources.`);
    process.exitCode = 1;
    return;
  }
  const changes = argv[argv.indexOf('--changes') + 1] && argv.includes('--changes') ? argv[argv.indexOf('--changes') + 1] : 'A new edition.';
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(bookHtml({ texts, edition, date }), { waitUntil: 'load' });
  const pdf = await page.pdf({ format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;font-size:8px;color:#6B6F7B;padding:0 20mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif"><span>${TITLE}, edition ${edition}</span><span class="pageNumber"></span></div>`,
    margin: { top: '20mm', bottom: '22mm', left: '0', right: '0' } });
  await browser.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(target, pdf, { flag: 'wx' }); // another run may have created it while Chromium was printing
  copyFileSync(target, path.join(OUT, 'the-dao-book.pdf'));
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  const entry = { edition, date, file, sha256: createHash('sha256').update(pdf).digest('hex'), pages, sources: SOURCES, changes };
  const editions = [entry, ...list.editions];
  writeFileSync(listFile, JSON.stringify({ latest: edition, editions }, null, 2) + '\n');
  console.log(`Edition ${edition}: ${file}, ${pages} pages, SHA-256 ${entry.sha256}`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
