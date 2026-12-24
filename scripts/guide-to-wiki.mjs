// Fills the wiki (wiki.gameoflife.digital) with the guide: the article of public/wiki.html, the demo that the
// project's own sources keep up to date (scripts/community-demo.mjs), turned into MediaWiki pages. Zero dependencies.
//
//   The guide's pages   "Main Page" and one page per section ("Guide/The game", "Guide/The dukát", ...), and
//                       "Forum rooms" with a link to each of the forum's rooms. Made again from the repository on
//                       every run and protected, like the Charter: the repository is the source.
//   The members' pages  "Players" and a few pages under it ("Players/Tips for prophecies", ...), and the name of the
//                       wiki's DAO members' group. Written only when the page does not exist yet, never protected:
//                       after the first run they belong to the people who write them.
//
//   node scripts/guide-to-wiki.mjs --out guide.xml           the guide's pages as an import file
//   node scripts/guide-to-wiki.mjs --titles                  the guide's titles, one a line
//   node scripts/guide-to-wiki.mjs --hash                    a fingerprint of the guide's text
//   node scripts/guide-to-wiki.mjs --open-out DIR            the members' pages: DIR/titles, and DIR/1.txt, 2.txt ...
//   --game gameoflife.digital  --forum forum.gameoflife.digital   where links outside the wiki go (these are the defaults)
//
// On the server, deploy/community-setup.sh runs it and imports the pages by itself (deploy/COMMUNITY.md, "The guide").
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pagesHash, toImportXml } from './charter-to-wiki.mjs';
import { projectPages } from './project-to-wiki.mjs';
import { SEATS } from '../public/governance.js';
import { ROOMS } from '../public/rooms.js';
import { REPO_URL } from '../public/config.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const GUIDE_FILE = path.join(ROOT, 'public', 'wiki.html');
export const MAIN_PAGE = 'Main Page';
export const ROOMS_PAGE = 'Forum rooms';
/** The forum's address of a room: the slug the forum's setup gives it (scripts/forum-rooms.mjs). @param {string} key */
export const roomSlug = (key) => `room-${key}`;

/** @typedef {import('./charter-to-wiki.mjs').WikiPage} WikiPage */
/** @typedef {{ tag: string, attrs: Record<string, string>, kids: Node[] }} Element */
/** @typedef {Element | string} Node */

const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });
/** @param {string} text */
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? all));
/** Text that must reach the reader as it is, not as wiki markup. @param {string} text */
export const plain = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\[/g, '&#91;').replace(/\]/g, '&#93;')
  .replace(/\{/g, '&#123;').replace(/\}/g, '&#125;').replace(/\|/g, '&#124;').replace(/~~~/g, '&#126;~~')
  .replace(/''+/g, (q) => q.replace(/'/g, '&#39;')).replace(/^'|'$/g, '&#39;');
/** A paragraph that starts with a sign MediaWiki reads as a list, an indent or a heading. @param {string} line */
const lineSafe = (line) => line.replace(/^([*#:;= ])/, (c) => `&#${c.charCodeAt(0)};`);
const VOID = new Set(['img', 'br', 'meta', 'link', 'hr', 'input']);

/** A small HTML reader, enough for the pages this repository writes itself. @param {string} html @returns {Element} */
export function parseHtml(html) {
  /** @type {Element} */
  const root = { tag: '#root', attrs: {}, kids: [] };
  const stack = [root];
  const token = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;
  for (let m; (m = token.exec(html));) {
    const top = stack[stack.length - 1];
    if (m[0].startsWith('<!--')) continue;
    if (!m[2]) { top.kids.push(decode(m[0])); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { const at = stack.map((e) => e.tag).lastIndexOf(tag); if (at > 0) stack.length = at; continue; }
    /** @type {Record<string, string>} */
    const attrs = {};
    for (const a of m[3].matchAll(/([a-zA-Z-:]+)(?:="([^"]*)"|='([^']*)')?/g)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? '');
    /** @type {Element} */
    const el = { tag, attrs, kids: [] };
    top.kids.push(el);
    if (!VOID.has(tag) && !m[3].trim().endsWith('/')) stack.push(el);
  }
  return root;
}
/** @param {Node} node @returns {string} */
export const textOf = (node) => (typeof node === 'string' ? node : node.kids.map(textOf).join(''));
/** @param {Element} el @param {(e: Element) => boolean} test @returns {Element | null} */
const find = (el, test) => { for (const k of el.kids) { if (typeof k === 'string') continue; if (test(k)) return k; const f = find(k, test); if (f) return f; } return null; };

/**
 * @typedef {{ game: string, forum: string, sections: Map<string, string> }} Links
 * How a link in the demo is written on the wiki: a section of the article is its own page, the demo forum's room is
 * the real forum's room, a page of the game is the page on the game's site.
 * @param {string} href @param {string} label @param {Links} links
 */
function link(href, label, links) {
  if (href.startsWith('#')) {
    const title = links.sections.get(href.slice(1));
    return title ? `[[${title}|${label}]]` : label;
  }
  const room = /^forum\.html#room-([a-z]+)$/.exec(href);
  if (room) return `[https://${links.forum}/c/${roomSlug(room[1])} ${label}]`;
  if (href === 'forum.html') return `[https://${links.forum} ${label}]`;
  if (href === 'wiki.html') return `[[${MAIN_PAGE}|${label}]]`;
  if (/^https:\/\/[^\s\]]+$/.test(href)) return `[${href} ${label}]`;
  if (/^[a-z0-9][a-z0-9./#_-]*$/i.test(href) && !href.includes('..')) return `[https://${links.game}/${href.replace(/^\.\//, '')} ${label}]`;
  return label;
}

/** Inline content: bold, italic, links and text. @param {Node[]} nodes @param {Links} links @returns {string} */
function inline(nodes, links) {
  return nodes.map((n) => {
    if (typeof n === 'string') return plain(n.replace(/\s+/g, ' '));
    const inner = inline(n.kids, links);
    if (n.tag === 'b' || n.tag === 'strong') return `'''${inner}'''`;
    if (n.tag === 'i' || n.tag === 'em') return `''${inner}''`;
    if (n.tag === 'a') return link(n.attrs.href || '', inner.trim(), links);
    if (n.tag === 'br') return '<br>';
    if (n.tag === 'small' || n.tag === 'span' || n.tag === 'code') return inner;
    return inner;
  }).join('');
}

/** Block content. @param {Node[]} nodes @param {Links} links @param {string} [list] the list marks around it @returns {string[]} */
function blocks(nodes, links, list = '') {
  /** @type {string[]} */
  const out = [];
  for (const n of nodes) {
    if (typeof n === 'string') { if (n.trim()) out.push(lineSafe(plain(n.trim().replace(/\s+/g, ' ')))); continue; }
    switch (n.tag) {
      case 'p': { const t = inline(n.kids, links).trim(); if (t) out.push(lineSafe(t), ''); break; }
      case 'h3': out.push(`== ${inline(n.kids, links).trim()} ==`); break;
      case 'h4': out.push(`=== ${inline(n.kids, links).trim()} ===`); break;
      case 'ul': case 'ol':
        for (const li of n.kids) {
          if (typeof li === 'string' || li.tag !== 'li') continue;
          const mark = list + (n.tag === 'ul' ? '*' : '#');
          const own = li.kids.filter((k) => typeof k === 'string' || !['ul', 'ol'].includes(k.tag));
          out.push(`${mark} ${inline(own, links).trim()}`);
          for (const sub of li.kids) if (typeof sub !== 'string' && (sub.tag === 'ul' || sub.tag === 'ol')) out.push(...blocks([sub], links, mark));
        }
        if (!list) out.push('');
        break;
      case 'table': {
        out.push('{| class="wikitable"');
        for (const tr of n.kids.flatMap((k) => (typeof k !== 'string' && ['thead', 'tbody'].includes(k.tag) ? k.kids : [k]))) {
          if (typeof tr === 'string' || tr.tag !== 'tr') continue;
          out.push('|-');
          for (const cell of tr.kids) if (typeof cell !== 'string' && (cell.tag === 'th' || cell.tag === 'td')) out.push(`${cell.tag === 'th' ? '!' : '|'} ${inline(cell.kids, links).trim()}`);
        }
        out.push('|}', '');
        break;
      }
      case 'dl': {
        out.push('{| class="wikitable"');
        let row = /** @type {string[]} */ ([]);
        for (const d of n.kids) {
          if (typeof d === 'string') continue;
          if (d.tag === 'dt') row = [`! ${inline(d.kids, links).trim()}`];
          if (d.tag === 'dd') out.push('|-', ...row, `| ${inline(d.kids, links).trim()}`);
        }
        out.push('|}', '');
        break;
      }
      case 'nav': break; // the demo's own table of contents: MediaWiki makes its own
      default: out.push(...blocks(n.kids, links, list));
    }
  }
  return out;
}
/** @param {string[]} lines */
const tidy = (lines) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';

/** @param {string} source */
const NOTE = (source) => `<div class="gol-copy">''This page is made from the game's own sources ([${REPO_URL}/blob/main/${source} ${source}]) and is protected, like the [[Charter]]. To add something, write on the [[Players]] pages or ask in the [[${ROOMS_PAGE}|forum]].''</div>\n\n`;

/**
 * The guide's pages, made from public/wiki.html.
 * @param {string} html @param {{ game?: string, forum?: string }} [options] @returns {WikiPage[]}
 */
export function guidePages(html, options = {}) {
  const game = options.game || 'gameoflife.digital', forum = options.forum || 'forum.gameoflife.digital';
  const article = find(parseHtml(html), (e) => e.tag === 'article');
  if (!article) throw new Error('public/wiki.html has no <article>.');
  // Cut the article at its h2 headings: what comes before is the main page, each h2 its own page.
  /** @type {{ id: string, title: string, nodes: Node[] }[]} */
  const sections = [{ id: 'overview', title: MAIN_PAGE, nodes: [] }];
  // The page shows the article as a few screens (public/page-views.js); here their sections follow one another.
  const kids = article.kids.flatMap((k) => (typeof k !== 'string' && k.tag === 'div' && k.attrs['data-view'] ? k.kids : [k]));
  for (const n of kids) {
    if (typeof n !== 'string' && n.tag === 'h2') sections.push({ id: n.attrs.id || '', title: `Guide/${textOf(n).trim()}`, nodes: [] });
    else if (typeof n === 'string' || !['h1'].includes(n.tag)) sections[sections.length - 1].nodes.push(n);
  }
  const seeAlso = sections.findIndex((s) => s.title === 'Guide/See also');
  if (seeAlso > 0) sections.splice(seeAlso, 1); // the demo's links out: the main page and the sidebar carry them
  const links = /** @type {Links} */ ({ game, forum, sections: new Map(sections.filter((s) => s.id).map((s) => [s.id, s.title])) });
  const source = 'public/wiki.html';
  const pages = sections.slice(1).map((s) => ({ title: s.title, text: tidy([NOTE(source), ...blocks(s.nodes, links), '', `[[Category:Guide]]`]) }));
  const main = sections[0].nodes.filter((n) => typeof n === 'string' || !(n.tag === 'p' && /\bw-from\b/.test(n.attrs.class || '')));
  const box = main.find((n) => typeof n !== 'string' && n.tag === 'aside');
  const rest = main.filter((n) => n !== box);
  pages.unshift({ title: MAIN_PAGE, text: tidy([
    NOTE(source),
    ...(box && typeof box !== 'string' ? blocks(box.kids.filter((k) => typeof k === 'string' || k.tag !== 'p'), links) : []),
    ...blocks(rest, links),
    '== The guide ==',
    ...sections.slice(1).map((s) => `* [[${s.title}|${s.title.replace(/^Guide\//, '')}]]`),
    '',
    '== The Charter and the community ==',
    `* [[Charter]]: the DAO's constitution, one page per Part.`,
    `* [[${ROOMS_PAGE}]]: a room on the forum for each of the Senate's 27 seats.`,
    '* [[Project|Project library]] · Community editions of the public GitHub READMEs, organised by topic.',
    `* [https://${game}/dao.html DAO hub] · Assembly, Senate, treasury and membership.`,
    `* [[Players]]: pages that the players write themselves. Sign in with your game account to write.`,
    `* [https://${game} The game] (18+), [https://${forum} the forum].`,
  ]) });
  pages.push({ title: ROOMS_PAGE, text: tidy([
    NOTE('public/rooms.js'),
    `The forum has a room for each seat of the Senate, so the people of a field find each other and the field's senator hears them. Each room opens with a question from Pip and the other side from Beep. ''Both are written by AI to start the talk, and the forum shows them as such.''`,
    '',
    '{| class="wikitable"',
    '! # !! Seat !! Pip asks',
    ...SEATS.flatMap((seat, i) => ['|-', `| ${i + 1} || [https://${forum}/c/${roomSlug(seat.key)} ${plain(`${ROOMS[seat.key].icon} ${seat.name}`)}] || ${plain(ROOMS[seat.key].ask)}`]),
    '|}',
    '',
    '[[Category:Guide]]',
  ]) });
  return pages;
}

/** The members' pages: written once, when missing, and never again. @returns {WikiPage[]} */
export function openPages() {
  const ask = "''Anyone signed in with a game account can change this page. Write in your own words; leave out anything personal about yourself or anyone else.''";
  return [
    { title: 'Players', text: tidy([ask, '', 'The pages the players write: what they learned, found and would like to explain better than the guide does.', '',
      '* [[Project|Project library]]', '* [[Players/Tips for prophecies]]', '* [[Players/Patterns we found]]', '* [[Players/Translations]]', '* [[Players/Questions]]', '', '[[Category:Players]]']) },
    { title: 'Players/Tips for prophecies', text: tidy([ask, '', 'How do you tell, before you wake a world up, whether life will go on? Add what works for you, with a small drawing if you can.', '', '== Tips ==', '* ', '', '[[Category:Players]]']) },
    { title: 'Players/Patterns we found', text: tidy([ask, '', 'Still lifes, oscillators, gliders and stranger things that turned up in your worlds. Give each a name, say how many generations it takes, and link the world in the gallery if you shared it.', '', '{| class="wikitable"', '! Name !! Kind !! Period !! Found in', '|-', '| || || ||', '|}', '', '[[Category:Players]]']) },
    { title: 'Players/Translations', text: tidy([ask, '', 'The game speaks 35 languages, translated by machines for now. Write down a sentence that reads wrong in yours, and how it should read.', '', '{| class="wikitable"', '! Language !! What the game says !! What it should say', '|-', '| || ||', '|}', '', '[[Category:Players]]']) },
    { title: 'Players/Questions', text: tidy([ask, '', 'Questions the guide does not answer yet. Someone who knows answers below; when an answer settles, it can move into the guide through the forum.', '', '[[Category:Players]]']) },
    ...projectPages(),
    // The name MediaWiki shows for the group the game puts DAO members in (only those who said so when signing in).
    { title: 'MediaWiki:Group-dao-member', text: 'DAO members' },
    { title: 'MediaWiki:Group-dao-member-member', text: 'DAO member' },
  ];
}

/** @param {string[]} argv */
function main(argv) {
  /** @type {Record<string, string | boolean>} */
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--hash' || a === '--titles' || a === '--help' || a === '-h') o[a.replace(/^-+/, '')] = true;
    else if (['--out', '--open-out', '--game', '--forum', '--guide', '--timestamp'].includes(a)) {
      const value = argv[++i];
      if (!value) throw new Error(`${a} needs a value`);
      o[a.slice(2)] = value;
    } else throw new Error(`Unknown option ${a}. Try --help.`);
  }
  if (o.help) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n')); return; }
  for (const k of ['game', 'forum']) if (typeof o[k] === 'string' && !/^[a-z0-9.-]+$/.test(/** @type {string} */ (o[k]))) throw new Error(`--${k} takes a host name, like ${k}.gameoflife.digital`);
  if (typeof o['open-out'] === 'string') {
    const dir = o['open-out'], pages = openPages();
    mkdirSync(dir, { recursive: true });
    pages.forEach((p, i) => writeFileSync(path.join(dir, `${i + 1}.txt`), p.text));
    writeFileSync(path.join(dir, 'titles'), pages.map((p) => p.title).join('\n') + '\n');
    console.log(`Wrote ${pages.length} members' pages to ${dir}`);
    return;
  }
  const pages = guidePages(readFileSync(typeof o.guide === 'string' ? o.guide : GUIDE_FILE, 'utf8'),
    { game: typeof o.game === 'string' ? o.game : undefined, forum: typeof o.forum === 'string' ? o.forum : undefined });
  if (o.hash) { console.log(pagesHash(pages)); return; }
  if (o.titles) { console.log(pages.map((p) => p.title).join('\n')); return; }
  const out = typeof o.out === 'string' ? o.out : path.join(tmpdir(), 'guide-wiki.xml');
  writeFileSync(out, toImportXml(pages, { contributor: 'Guide import', source: 'public/wiki.html', ...(typeof o.timestamp === 'string' ? { timestamp: o.timestamp } : {}) }));
  console.log(`Wrote ${pages.length} guide pages to ${out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error instanceof Error ? error.message : error); process.exit(1); }
}
