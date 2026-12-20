// The Markdown subset used by the reviewed README files. The caller owns the page title and navigation.
// No HTML passthrough, image loads, includes or requests. GitHub image descriptions survive as text.
// Unsupported Markdown (reference links, nested emphasis, indented code) remains plain text. Formatting
// and contact filtering complement the source allowlist and human publication review, never replace them.
import { ARTICLES } from '../public/project-articles.js';
import { unsafeText } from './publication-check.mjs';

/** @param {string} text */
function publicCopy(text) {
  // Reject the whole article, even if a credential appears inside a fenced example. Never echo a match.
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bBearer\s+[\w.~-]+|\bAuthorization:\s*\S|https?:\/\/[^\s/]*@/i.test(text)
      || /(?:\b|_)(?:api[_-]?key|password|token|secret|private_key|client_secret|signature)["']?\s*[:=]\s*\S/i.test(text)
      || /\b(?:gh[pousr]_[a-z\d]{30,}|github_pat_[\w]{30,}|sk-[\w-]{25,}|AIza[\w-]{30,})/i.test(text)) {
    throw new Error('README needs a publication review.');
  }
  const clean = text.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/(?:mailto:)?[\p{L}\d_.%+-]+(?:@|%40)[\p{L}\d_.-]+\.\p{L}{2,}/giu, 'contact omitted');
  if (unsafeText(clean)) throw new Error('README needs a publication review.');
  return clean;
}

/** Neutralize source markup, magic words, signatures, table separators and automatic external links.
 * @param {string} text */
function plain(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\[\]{}|~]|_{2,}|'{2,}|!{2,}/g, group => [...group].map(entity).join(''))
    .replace(/:(?=\/\/)/g, '&#58;');
}
/** @param {string} character */
const entity = character => `&#${character.charCodeAt(0)};`;

/** Resolve only inside this repository's main tree unless the author supplied an explicit HTTPS URL.
 * @param {string} target @param {string} source */
function destination(target, source) {
  const absolute = /^https:\/\//i.test(target);
  if (!target || /[\s\\<>\[\]{}|]|%(?:2f|5c|40)/i.test(target) || (!absolute && /^(?:\/|[\w+.-]+:)/.test(target))) return '';
  let url;
  try { url = new URL(target, source); } catch { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password) return '';
  if (!absolute && !url.href.startsWith(source.slice(0, source.indexOf('/blob/main/') + '/blob/main/'.length))) return '';
  if ([...url.searchParams.keys()].some(key => /token|key|auth|secret|signature|session|password/i.test(key))) return '';
  // README authors mark a folder with a trailing slash. GitHub uses a different route for it.
  if (!absolute && url.pathname.endsWith('/')) url.pathname = url.pathname.replace('/blob/main/', '/tree/main/');
  return url.href.replace(/['!~]|_{2,}/g, group => [...group].map(c => '%' + c.charCodeAt(0).toString(16)).join(''));
}

/** Only generated tags and link delimiters enter the page. A code span never becomes an active link.
 * @param {string} text @param {string} source */
function inline(text, source) {
  /** @type {string[]} */
  const spans = [];
  const tokens = text.replace(/`([^`]+)`|(!?)\[([^\[\]]*)\]\(([^)]+)\)|(<(?:img|br)\b[^>]*>)/gi, (_, code, image, label, href, tag) => {
    if (code) spans.push(`<code>${plain(code)}</code>`);
    else if (tag) {
      const alt = /\s+alt=(["'])(.*?)\1/i.exec(tag)?.[2];
      spans.push(/^<br\b/i.test(tag) ? '<br />' : alt ? `<em>${plain(alt)}</em>` : '');
    } else {
      const link = image ? '' : destination(href, source);
      const shown = plain(label.replace(/`([^`]+)`/g, '$1'));
      spans.push(link ? `[${link} ${shown || 'Source'}]` : shown);
    }
    return `\0${spans.length - 1}\0`;
  });
  return plain(tokens).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])/g, '<em>$1</em>')
    .replace(/\0(\d+)\0/g, (_, n) => spans[Number(n)]);
}

/** Pipes in code and escaped pipes belong to the cell. @param {string} row */
function cells(row) {
  return row.trim().replace(/^\||\|$/g, '').replace(/`[^`]*`|\\\|/g, s => s.replace(/\\?\|/g, '\x01'))
    .split('|').map(cell => cell.trim().replaceAll('\x01', '|'));
}

/** Convert the full body of an approved project README, without opening files or accessing the network.
 * @param {string} markdown @param {string} source */
export function readmeText(markdown, source) {
  if (!ARTICLES.some(article => article.source === source)) throw new Error('Unknown project README.');
  const lines = publicCopy(markdown).split('\n');
  const render = (/** @type {string} */ text) => inline(text, source);
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    const fence = /^(`{3,}|~{3,})[\w+-]*$/.exec(raw);
    if (fence) {
      let end = i + 1;
      while (end < lines.length && lines[end].trim() !== fence[1]) end++;
      if (end < lines.length) {
        out.push(`<pre>${plain(lines.slice(i + 1, end).join('\n'))}</pre>`);
        i = end;
        continue;
      }
    }
    if (!raw) { if (out.at(-1)) out.push(''); continue; }
    if (/^<\/?(?:div|details|br)\b[^>]*>$/i.test(raw)) continue;
    const heading = /^(#{1,6})\s+(.+)$/.exec(raw);
    if (heading) {
      const mark = '='.repeat(Math.min(6, heading[1].length + 1));
      out.push(`${mark} ${render(heading[2])} ${mark}`);
      continue;
    }
    if (raw.startsWith('|') && lines[i + 1]?.includes('|') && cells(lines[i + 1]).every(c => /^:?-+:?$/.test(c))) {
      out.push('{| class="wikitable"', '! ' + cells(raw).map(render).join(' !! '));
      i++;
      while (lines[i + 1]?.trim().startsWith('|')) out.push('|-', '| ' + cells(lines[++i]).map(render).join(' || '));
      out.push('|}');
      continue;
    }
    const list = /^(\s*)([-*+]|\d+[.)])\s+(.+)$/.exec(lines[i]);
    if (list) {
      const mark = /^\d/.test(list[2]) ? '#' : '*';
      let item = list[3];
      while (/^\s{2,}[^\s`~*+\d-]/.test(lines[i + 1] ?? '')) item += ' ' + lines[++i].trim();
      out.push(mark.repeat(1 + Math.floor(list[1].length / 2)) + ' ' + render(item));
      continue;
    }
    if (/^>/.test(raw)) { out.push(`<blockquote>${render(raw.slice(1).trim())}</blockquote>`); continue; }
    if (/^(?:-{3,}|\*{3,})$/.test(raw)) { out.push('----'); continue; }
    out.push(render(raw.replace(/^<summary>(.*)<\/summary>$/i, '**$1**')).replace(/^[*#:;=!]/, entity));
  }
  return out.join('\n').trim();
}
