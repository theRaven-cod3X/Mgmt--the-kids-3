// Writes the list of files and the version in crossroads/sw.js, which lets Pip's passport work without a connection.
// The list starts at the pages below and follows every script, stylesheet, picture and font they name. The version is
// a fingerprint of those files and of the worker, so any change reaches the copies kept on visitors' devices.
// Run after changing anything in crossroads/:  node scripts/passport-offline.mjs  (test/passport-offline.test.js checks)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../crossroads/', import.meta.url), WORKER = new URL('sw.js', ROOT);
/** The passport, and the pages where its stamps and hidden stars are earned. Never a page for grown-ups only. */
export const PAGES = ['index.html', 'passport.html', 'bazi.html', 'games.html', 'family.html', 'game-night.html', 'classroom.html', 'heroes.html', 'map.html', 'music.html', 'party.html', 'roadmap.html', 'passport-trip.html'];
/** The pages that live on malign.me/makers/, where the same worker keeps them. malign.io keeps them only until it forwards them. */
export const HOME_PAGES = ['passport.html', 'bazi.html', 'heroes.html', 'music.html', 'artists.html', 'passport-trip.html'];
/** The full games that live on malign.tech/games/, in the same way. games.html is the folder's front page. */
export const GAME_PAGES = ['games.html', 'family.html', 'game-night.html', 'party.html'];

/** The files of malign.io that one file names. @param {string} file @param {string} text @returns {string[]} */
function named(file, text) {
  // A type in a /** comment */ names a file and loads nothing.
  const code = file.endsWith('.js') ? text.replace(/\/\*\*[\s\S]*?\*\//g, '') : text;
  const names = file.endsWith('.css') ? code.matchAll(/url\(\s*['"]?(?:\.\/)?([\w.-]+)['"]?\s*\)/g)
    : code.matchAll(/['"`](?:\.?\/)?([\w-]+\.(?:css|js|svg|webp|avif|png|jpg|woff2))['"`]/g);
  // The worker itself is never in its own list: the browser checks it for changes by itself.
  return [...names].map(([, name]) => name).filter((name) => name !== 'sw.js' && existsSync(new URL(name, ROOT)));
}

/** Every file the pages need, sorted. */
export function shell(pages = PAGES) {
  const found = new Set(pages);
  for (const file of found) if (/\.(?:html|js|css)$/.test(file)) for (const name of named(file, readFileSync(new URL(file, ROOT), 'utf8'))) found.add(name);
  return [...found].sort();
}

/** The worker as it should be: today's list, and the fingerprint of the files in it. */
export function source() {
  const files = shell(), home = shell(HOME_PAGES), room = shell(GAME_PAGES), worker = readFileSync(WORKER, 'utf8').replace(/const VERSION = '[^']*';/, "const VERSION = '';"), print = createHash('sha256');
  // The worker's own code counts too, so that two different workers never share one copy.
  print.update(worker.replace(/const (?:SHELL|HOME|ROOM) = \[[^\]]*\];/g, ''));
  for (const file of [...new Set([...files, ...home, ...room])]) print.update(file + '\0').update(createHash('sha256').update(readFileSync(new URL(file, ROOT))).digest());
  const list = (/** @type {string[]} */ names) => {
    /** @type {string[]} */
    const lines = [];
    for (const file of names) {
      const last = lines.at(-1);
      if (last !== undefined && last.length + file.length < 112) lines[lines.length - 1] = `${last} '${file}',`;
      else lines.push(`  '${file}',`);
    }
    return lines.join('\n');
  };
  return worker
    .replace("const VERSION = '';", `const VERSION = '${print.digest('hex').slice(0, 16)}';`)
    .replace(/const SHELL = \[[^\]]*\];/, `const SHELL = [\n${list(files)}\n];`)
    .replace(/const HOME = \[[^\]]*\];/, `const HOME = [\n${list(home)}\n];`)
    .replace(/const ROOM = \[[^\]]*\];/, `const ROOM = [\n${list(room)}\n];`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(WORKER, source());
  console.log(`crossroads/sw.js keeps ${shell().length} files, and ${shell(HOME_PAGES).length} on malign.me/makers/ and ${shell(GAME_PAGES).length} on malign.tech/games/.`);
}
