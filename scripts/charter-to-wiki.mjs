// Turns the Charter (docs/CHARTER.md) into a MediaWiki import file: one page per Part ("Charter/Part I" ...),
// and an index page "Charter" with the opening, the Preamble, the list of Parts and where the ideas come from.
// Zero dependencies. The repository stays the source of truth: the wiki copy is made again from it, and a change
// to the Charter goes through the Charter's own vote (Part XIII) and then into docs/CHARTER.md, never the wiki.
//
//   node scripts/charter-to-wiki.mjs                         write the import file (to the system's temp folder)
//   node scripts/charter-to-wiki.mjs --out charter.xml       ... to this file
//   node scripts/charter-to-wiki.mjs --charter other.md      read another copy of the Charter
//   node scripts/charter-to-wiki.mjs --timestamp 2026-12-15T12:00:00Z   the revisions' date (default: now)
//   node scripts/charter-to-wiki.mjs --hash                  print a fingerprint of the pages' text (no file)
//   node scripts/charter-to-wiki.mjs --titles                print the page titles, one a line (no file)
//
// On the server, deploy/community-setup.sh runs this and imports the file by itself. By hand:
//   runuser -u wiki -- php /opt/wiki/current/maintenance/importDump.php charter-wiki.xml
//   runuser -u wiki -- php /opt/wiki/current/maintenance/rebuildrecentchanges.php
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_URL } from '../public/config.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CHARTER_FILE = path.join(ROOT, 'docs', 'CHARTER.md');
export const INDEX_TITLE = 'Charter';
const SOURCE_URL = `${REPO_URL}/blob/main/docs/CHARTER.md`;

/** @typedef {{ title: string, text: string }} WikiPage */
/** @typedef {{ numeral: string, heading: string, body: string[] }} CharterPart */
/** @typedef {{ heading: string, body: string[] }} CharterSection */
/** @typedef {{ title: string, intro: string[], before: CharterSection[], parts: CharterPart[], after: CharterSection[] }} SplitCharter */

/** The wiki title of a Part's page. @param {string} numeral */
export const partTitle = (numeral) => `${INDEX_TITLE}/Part ${numeral}`;

/** @param {string} text */
const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Text that must reach the reader as it is, not as wiki markup. @param {string} text */
const plainText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\[\[/g, '&#91;&#91;').replace(/\{\{/g, '&#123;&#123;').replace(/~~~/g, '&#126;~~').replace(/\|/g, '&#124;');

/**
 * Markdown inside one line, as wikitext: `code`, [links](...), **bold**, *italic*, and "Part IV" as a link to that Part.
 * @param {string} text
 * @param {{ parts?: Set<string>, self?: string }} [options] parts: the Parts that have pages; self: this page's numeral
 * @returns {string}
 */
export function inline(text, options = {}) {
  const parts = options.parts ?? new Set();
  /** @type {string[]} */
  const kept = [];
  const keep = (/** @type {string} */ wiki) => `\u0000${kept.push(wiki) - 1}\u0000`;
  let out = text;
  // Links first (their text is converted on its own). A link into the repository (../public/governance.js) points at the file on GitHub.
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const shown = inline(label, { parts: new Set() });
    if (href.startsWith('#')) return shown;
    const url = /^https?:\/\//.test(href) ? href : `${REPO_URL}/blob/main/${path.posix.normalize(path.posix.join('docs', href))}`;
    return keep(`[${url.replace(/ /g, '%20')} ${shown}]`);
  });
  // Code: nothing inside it is markup.
  out = out.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${plainText(code)}</code>`));
  out = plainText(out);
  out = out.replace(/\*\*(.+?)\*\*/g, "'''$1'''");
  out = out.replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])/g, "$1''$2''");
  out = out.replace(/(^|[^\w])_(?!\s)(.+?)(?<!\s)_(?!\w)/g, "$1''$2''");
  out = out.replace(/\bPart ([IVXLC]+)\b/g, (whole, numeral) => (parts.has(numeral) && numeral !== options.self ? `[[${partTitle(numeral)}|${whole}]]` : whole));
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}

/** @param {string} line */
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());

/**
 * Markdown lines as wikitext. Headings move up by `shift` levels (on a Part's page "## Part I" is the top heading).
 * @param {string[]} lines
 * @param {{ shift?: number, parts?: Set<string>, self?: string }} [options]
 * @returns {string}
 */
export function markdownToWikitext(lines, options = {}) {
  const shift = options.shift ?? 0;
  const line = (/** @type {string} */ text) => inline(text, options);
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(raw);
    if (heading) {
      const marks = '='.repeat(Math.max(1, heading[1].length - shift));
      out.push(`${marks} ${line(heading[2])} ${marks}`);
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(raw)) { out.push('----'); continue; }
    // A table: a header row, a row of dashes (with colons for alignment), then the rows.
    if (/^\s*\|/.test(raw) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      const align = cells(lines[i + 1]).map((c) => (c.endsWith(':') ? (c.startsWith(':') ? 'center' : 'right') : ''));
      const cell = (/** @type {string} */ text, /** @type {number} */ n) => (align[n] ? `style="text-align:${align[n]}" | ${line(text)}` : line(text));
      out.push('{| class="wikitable"');
      out.push('! ' + cells(raw).map((c, n) => cell(c, n)).join(' !! '));
      i += 2;
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
        out.push('|-');
        out.push('| ' + cells(lines[i]).map((c, n) => cell(c, n)).join(' || '));
      }
      i--;
      out.push('|}');
      continue;
    }
    const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(raw);
    if (bullet) { out.push('*'.repeat(1 + Math.floor(bullet[1].length / 2)) + ' ' + line(bullet[2])); continue; }
    const numbered = /^(\s*)\d+[.)]\s+(.*)$/.exec(raw);
    if (numbered) { out.push('#'.repeat(1 + Math.floor(numbered[1].length / 3)) + ' ' + line(numbered[2])); continue; }
    const quote = /^\s*>\s?(.*)$/.exec(raw);
    if (quote) { out.push(`<blockquote>${line(quote[1])}</blockquote>`); continue; }
    if (!raw.trim()) { out.push(''); continue; }
    // A plain paragraph line. A leading space or list mark would mean something else in wikitext.
    const text = line(raw.trim());
    out.push(/^[*#:;]/.test(text) ? `<nowiki/>${text}` : text);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * The Charter in its pieces: its title, the lines before the first section, the sections before the Parts, the
 * Parts ("## Part IV. The Founder"), and the sections after them.
 * @param {string} md
 * @returns {SplitCharter}
 */
export function splitCharter(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  /** @type {SplitCharter} */
  const split = { title: '', intro: [], before: [], parts: [], after: [] };
  /** @type {string[]} */
  let body = split.intro;
  for (const raw of lines) {
    const title = /^#\s+(.*)$/.exec(raw);
    if (title && !split.title) { split.title = title[1].trim(); continue; }
    const section = /^##\s+(.*?)\s*$/.exec(raw);
    if (section) {
      const part = /^Part ([IVXLC]+)\.\s*(.*)$/.exec(section[1]);
      if (part) {
        /** @type {CharterPart} */
        const piece = { numeral: part[1], heading: section[1], body: [] };
        split.parts.push(piece);
        body = piece.body;
      } else {
        /** @type {CharterSection} */
        const piece = { heading: section[1], body: [] };
        (split.parts.length ? split.after : split.before).push(piece);
        body = piece.body;
      }
      continue;
    }
    body.push(raw);
  }
  // A rule (---) at the end of a Part only separated it from the next one in the long file.
  for (const part of split.parts) {
    while (part.body.length && /^\s*(?:-{3,}|)\s*$/.test(/** @type {string} */ (part.body.at(-1)))) part.body.pop();
  }
  return split;
}

const NOTICE = `<div style="border:1px solid #a2a9b1; background:#f8f9fa; padding:0.5em 1em; margin-bottom:1em;">This page is a copy of [${SOURCE_URL} docs/CHARTER.md] in the game's repository, made by <code>scripts/charter-to-wiki.mjs</code>. Please do not edit it here: the Charter changes only by its own vote ([[${INDEX_TITLE}/Part XIII|Part XIII]]), then in the repository, and then this copy is made again. Talk about it on the talk page or in the forum.</div>`;

/**
 * The wiki pages: the index first, then one page per Part.
 * @param {string} md the Charter's Markdown
 * @returns {WikiPage[]}
 */
export function charterPages(md) {
  const split = splitCharter(md);
  if (!split.parts.length) throw new Error('No "## Part ..." sections found: is this the Charter?');
  const parts = new Set(split.parts.map((p) => p.numeral));
  const section = (/** @type {CharterSection} */ s) => markdownToWikitext([`## ${s.heading}`, ...s.body], { parts });
  const list = split.parts.map((p) => `# [[${partTitle(p.numeral)}|${plainText(p.heading)}]]`).join('\n');
  const index = [
    NOTICE,
    `'''${inline(split.title)}'''`,
    markdownToWikitext(split.intro, { parts }),
    ...split.before.map(section),
    `== The Parts ==\n${list}`,
    ...split.after.map(section),
  ].filter(Boolean).join('\n\n');
  /** @type {WikiPage[]} */
  const pages = [{ title: INDEX_TITLE, text: index }];
  split.parts.forEach((part, n) => {
    const before = split.parts[n - 1];
    const next = split.parts[n + 1];
    const nav = [
      before ? `← [[${partTitle(before.numeral)}|Part ${before.numeral}]]` : '',
      `[[${INDEX_TITLE}|${plainText(split.title || 'The Charter')}]]`,
      next ? `[[${partTitle(next.numeral)}|Part ${next.numeral}]] →` : '',
    ].filter(Boolean).join(' · ');
    const body = markdownToWikitext([`## ${part.heading}`, ...part.body], { shift: 1, parts, self: part.numeral });
    pages.push({ title: partTitle(part.numeral), text: `${NOTICE}\n\n${nav}\n\n${body}\n\n----\n${nav}` });
  });
  return pages;
}

/** A fingerprint of the pages' titles and text: the same Charter gives the same fingerprint, whatever the date.
 * @param {WikiPage[]} pages */
export const pagesHash = (pages) => createHash('sha256').update(JSON.stringify(pages.map((p) => [p.title, p.text]))).digest('hex');

/**
 * The import file, in MediaWiki's export format (0.11), for maintenance/importDump.php or Special:Import.
 * @param {WikiPage[]} pages
 * @param {{ timestamp?: string, contributor?: string, source?: string }} [options] source: the file the pages are made from, for the edit summary
 * @returns {string}
 */
export function toImportXml(pages, options = {}) {
  const timestamp = (options.timestamp ? new Date(options.timestamp) : new Date()).toISOString().replace(/\.\d{3}Z$/, 'Z');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(timestamp)) throw new Error(`Not a date: ${options.timestamp}`);
  const contributor = options.contributor ?? 'Charter import';
  const comment = `From ${options.source ?? 'docs/CHARTER.md'} (fingerprint ${pagesHash(pages).slice(0, 12)})`;
  const page = (/** @type {WikiPage} */ p) => [
    '  <page>',
    `    <title>${escapeXml(p.title)}</title>`,
    '    <ns>0</ns>',
    '    <revision>',
    `      <timestamp>${timestamp}</timestamp>`,
    `      <contributor><username>${escapeXml(contributor)}</username></contributor>`,
    `      <comment>${escapeXml(comment)}</comment>`,
    '      <model>wikitext</model>',
    '      <format>text/x-wiki</format>',
    `      <text xml:space="preserve" bytes="${Buffer.byteLength(p.text, 'utf8')}">${escapeXml(p.text)}</text>`,
    '    </revision>',
    '  </page>',
  ].join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<mediawiki xmlns="http://www.mediawiki.org/xml/export-0.11/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.mediawiki.org/xml/export-0.11/ http://www.mediawiki.org/xml/export-0.11.xsd" version="0.11" xml:lang="en">',
    ...pages.map(page),
    '</mediawiki>',
    '',
  ].join('\n');
}

/** @param {string[]} argv */
function main(argv) {
  /** @type {Record<string, string | boolean>} */
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--hash' || a === '--titles' || a === '--help' || a === '-h') o[a.replace(/^-+/, '')] = true;
    else if (a === '--out' || a === '--charter' || a === '--timestamp') {
      const value = argv[++i];
      if (!value) throw new Error(`${a} needs a value`);
      o[a.slice(2)] = value;
    } else throw new Error(`Unknown option ${a}. Try --help.`);
  }
  if (o.help || o.h) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return;
  }
  const pages = charterPages(readFileSync(typeof o.charter === 'string' ? o.charter : CHARTER_FILE, 'utf8'));
  if (o.hash) { console.log(pagesHash(pages)); return; }
  if (o.titles) { console.log(pages.map((p) => p.title).join('\n')); return; }
  const out = typeof o.out === 'string' ? o.out : path.join(tmpdir(), 'charter-wiki.xml');
  writeFileSync(out, toImportXml(pages, typeof o.timestamp === 'string' ? { timestamp: o.timestamp } : {}));
  console.log(`Wrote ${pages.length} pages (the index and ${pages.length - 1} Parts) to ${out}`);
  console.log(`Import on the server:  runuser -u wiki -- php /opt/wiki/current/maintenance/importDump.php ${out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
