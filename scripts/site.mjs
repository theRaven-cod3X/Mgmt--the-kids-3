// Move the game to another address, in one go:
//
//   node scripts/site.mjs https://malign.io          (add --dry to see what would change and change nothing)
//
// The game's address is written in the files that browsers and search engines read: the setting itself
// (SITE_URL in public/config.js), the headers of the pages people share (public/index.html and the pages listed below), and the two small
// files for search engines (public/robots.txt and public/sitemap.xml). This script rewrites them all, so they can never disagree;
// test/site.test.js fails if they ever do. Two places are yours to change by hand, because they live outside the
// files of the game: the names given to the server (DOMAINS="…" for deploy/vps-setup.sh, see deploy/HOSTINGER.md),
// and the sign-in settings at Google and Cloudflare, which list the addresses they answer to.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SEATS } from '../public/governance.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE_FILES = ['public/config.js', 'public/index.html', 'public/robots.txt', 'public/sitemap.xml',
  // Pages people share a link to: their canonical address and link preview.
  'public/community.html', 'public/dao.html', 'public/forum.html', 'public/wiki.html', 'public/support.html', 'public/books.html', 'public/tokenomics.html',
  'public/codes.html', 'public/project-guides.html', 'public/chamber.html', 'public/patrons.html', 'public/senate.html',
  ...SEATS.flatMap((seat) => [...(seat.patron ? [`public/patron-${seat.key}.html`] : []), `public/senator-${seat.key}.html`])];
// The address the game has now: the one setting the rest follows.
export function siteNow(root = ROOT) {
  const found = readFileSync(path.join(root, 'public/config.js'), 'utf8').match(/^export const SITE_URL = '(https:\/\/[^']+)';$/m);
  if (!found) throw new Error('SITE_URL was not found in public/config.js');
  return found[1];
}
// A plain https address with a host name and nothing after it.
/** @param {unknown} text @returns {string} */
export function cleanSite(text) {
  let url;
  try { url = new URL(String(text).trim()); } catch { throw new Error('Give the new address in full, like https://example.org'); }
  if (url.protocol !== 'https:' || url.username || url.port || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '') || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname)) throw new Error('The address must be https://, a host name, and nothing more.');
  return 'https://' + url.hostname;
}
// Every file of SITE_FILES with the old address swapped for the new one: [{ file, before, after, changes }].
/** @param {string} to @param {string} [root] */
export function moveSite(to, root = ROOT) {
  const from = siteNow(root), next = cleanSite(to);
  return SITE_FILES.map((file) => {
    const before = readFileSync(path.join(root, file), 'utf8');
    // Only the game's own address is touched; in config.js only the SITE_URL line, because other sites are named there too.
    const after = file === 'public/config.js' ? before.replace(`export const SITE_URL = '${from}';`, `export const SITE_URL = '${next}';`) : before.split(from).join(next);
    return { file, before, after, changes: file === 'public/config.js' ? (before === after ? 0 : 1) : before.split(from).length - 1 };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), dry = args.includes('--dry'), to = args.find((a) => !a.startsWith('--'));
  try {
    if (!to) throw new Error('Which address? Example: node scripts/site.mjs https://malign.io');
    const from = siteNow(), next = cleanSite(to);
    if (from === next) { console.log(`The game already lives at ${from}. Nothing to change.`); process.exit(0); }
    for (const f of moveSite(next)) {
      if (!dry && f.before !== f.after) writeFileSync(path.join(ROOT, f.file), f.after);
      console.log(`${dry ? 'would change' : 'changed'} ${f.file}: ${f.changes} ${f.changes === 1 ? 'place' : 'places'}`);
    }
    console.log(`${dry ? 'Nothing was written. The move would be' : 'Moved'}: ${from} → ${next}`);
    console.log('Still yours to do: DOMAINS="…" on the server (deploy/HOSTINGER.md), and the allowed addresses at Google sign-in and Cloudflare Turnstile.');
    console.log('The Android app keeps its identifier (digital.gameoflife.violentnight): that one cannot change once it is in the store.');
  } catch (error) { console.error(/** @type {Error} */ (error).message); process.exit(1); }
}
