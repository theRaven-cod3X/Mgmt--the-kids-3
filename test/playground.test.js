// Pip's garden (kids), Pip's workshop (teenagers) and the crossroads: the rules they play by, where each path
// lands, and the promise that these pages keep nothing and send nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { step, living, settle, stamp, SHAPES } from '../playground/life-toy.js';
import { step as gameStep } from '../public/life.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const empty = (n) => Array(n * n).fill(0);

test('the toy plays by the same rules as the game', () => {
  // any board, one generation: the toy and the game's own engine agree, square for square
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 20; round++) {
    const n = 32, cells = Array.from({ length: n * n }, () => (rand() < 0.35 ? 1 : 0));
    assert.deepEqual(step(cells, n), Array.from(gameStep(Uint8Array.from(cells), n), (v) => (v ? 1 : 0)));
  }
});

test('the shapes do what their words say', () => {
  const end = (key, n = 16, cap = 300) => settle(stamp(empty(n), n, SHAPES[key].cells), n, cap);
  assert.deepEqual([end('block').ending, end('block').alive], ['still', true]);
  assert.deepEqual([end('blinker').ending, end('blinker').generations], ['loop', 2]);
  assert.equal(end('toad').ending, 'loop');
  assert.deepEqual([end('pulsar').ending, end('pulsar').generations], ['loop', 3]);
  assert.equal(SHAPES.pulsar.cells.length, 48);
  // a glider walks: after four generations it is the same shape, one square down and one to the right
  const n = 8, start = stamp(empty(n), n, SHAPES.glider.cells, [1, 1]);
  let now = start;
  for (let i = 0; i < 4; i++) now = step(now, n);
  assert.deepEqual(now, stamp(empty(n), n, SHAPES.glider.cells, [2, 2]));
  // and on a board that wraps, it comes back to where it started
  assert.deepEqual([end('glider', 8).ending, end('glider', 8).generations], ['loop', 32]);
  assert.equal(end('ship', 16).ending, 'loop');
  assert.equal(end('rpent', 16, 50).ending === 'restless' || end('rpent', 16, 50).generations > 10, true, 'five squares, a long story');
  // every shape fits the teenagers' board, and the kids' shapes fit theirs
  for (const s of Object.values(SHAPES)) assert.ok(Math.max(...s.cells.flat()) < 16, s.name);
  for (const key of ['block', 'blinker', 'glider', 'toad']) assert.ok(Math.max(...SHAPES[key].cells.flat()) < 8, key);
});

test('an empty board is empty, one seed dies, and a board at the cap is still alive', () => {
  assert.deepEqual(settle(empty(8), 8), { ending: 'empty', generations: 0, alive: false });
  const one = empty(8); one[27] = 1;
  assert.deepEqual(settle(one, 8), { ending: 'empty', generations: 1, alive: false });
  assert.equal(living(stamp(empty(8), 8, SHAPES.block.cells)), 4);
  assert.deepEqual(settle(stamp(empty(16), 16, SHAPES.rpent.cells), 16, 3), { ending: 'restless', generations: 3, alive: true });
});

const files = (dir) => readdirSync(path.join(ROOT, dir)).map((f) => [`${dir}/${f}`, readFileSync(path.join(ROOT, dir, f), 'utf8')]);
const ALLOWED = ['https://malign.io', 'https://malign.me', 'https://malign.tech', 'https://malign.shop', 'https://gameoflife.digital', 'https://gameoflife.digital/?slow=1', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3/discussions/categories/ideas', 'https://gameoflife.digital/books.html', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3',
  'https://shop.malign.me', 'https://shop.malign.tech', 'https://shop.gameoflife.digital', 'https://gameoflife.digital/community.html', 'https://malign.me/kids-talk.html', 'https://malign.tech/teens-talk.html', 'https://gameoflife.digital/patron-earth.html', 'https://gameoflife.digital/patron-music.html', // Pip's map: each age's own shop
  'https://github.com/theRaven-cod3X/mgmt--the-kids-3/blob/main/docs/roadmap/ROADMAP.md', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3/blob/main/docs/roadmap/ZODIAC_PRESETS.md'];

test('these pages keep nothing and send nothing', () => {
  for (const [name, text] of [...files('playground'), ...files('crossroads')]) {
    // one exception: the garden keeps a world in this browser when the child taps "Keep this world" (garden-saves.js)
    const words = name === 'playground/garden-saves.js' ? [] : ['localStorage'];
    for (const word of [...words, 'sessionStorage', 'indexedDB', 'document.cookie', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'serviceWorker', 'navigator.geolocation', 'getUserMedia', 'import(']) {
      assert.equal(text.includes(word), false, `${name} uses ${word}`);
    }
    // nothing is loaded from anywhere else: no outside script, stylesheet, picture or font
    for (const m of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const address = m[1];
      // Pip's little books come from one fixed release of this repository (tag pip-books), whose files are replaced with each new edition
      const book = /^https:\/\/github\.com\/theRaven-cod3X\/mgmt--the-kids-3\/releases\/download\/pip-books\/[\w.-]+\.(?:pdf|zip)$/.test(address);
      if (/^https?:/.test(address)) assert.ok(ALLOWED.includes(address) || (book && name === 'playground/pip-books.html'), `${name} points at ${address}`);
      else assert.doesNotMatch(address, /^\/\/|^data:text|^javascript:/i, `${name}: ${address}`);
    }
    assert.doesNotMatch(text, /<script(?![^>]*\bsrc=")[^>]*>[^<]/, `${name} has an inline script`);
    assert.doesNotMatch(text, /@import|url\(\s*['"]?https?:/i, `${name} loads a style or font from outside`);
    assert.doesNotMatch(text, /<form|<input type="(?:text|email|password|tel)"/i, `${name} asks the visitor to type something`);
  }
});

test('every path of the crossroads lands: kids on malign.me, teenagers on malign.tech, adults on gameoflife.digital, seniors in its slow play', () => {
  const source = readFileSync(path.join(ROOT, 'crossroads', 'crossroads.js'), 'utf8');
  const paths = [...source.matchAll(/\{ key: '(\w+)', name: '[^']+', who: '[^']+', colour: '#[0-9A-F]{6}', to: (null|'[^']+'), place: '[^']+' \}/g)].map((m) => [m[1], m[2].replace(/'/g, '')]);
  assert.deepEqual(paths, [['kids', 'https://malign.me'], ['teens', 'https://malign.tech'], ['adults', 'https://gameoflife.digital'], ['seniors', 'https://gameoflife.digital/?slow=1']]);
  assert.match(source, /to: 'https:\/\/gameoflife\.digital\/\?slow=1', place: 'the Game of Life, slow and big' \}/);
  // and with scripts off, the same four places are plain links
  const page = readFileSync(path.join(ROOT, 'crossroads', 'index.html'), 'utf8');
  const plain = page.slice(page.indexOf('<noscript>'), page.indexOf('</noscript>'));
  for (const address of ['https://malign.me', 'https://malign.tech', 'https://gameoflife.digital', 'https://gameoflife.digital/?slow=1']) assert.ok(plain.includes(`href="${address}"`), address);
  // a page that comes back from the browser's memory puts Pip back on Mars
  assert.match(source, /addEventListener\('pageshow'/);
});

test('the kids’ page is small and plain: few words, big buttons, nothing to buy or sign', () => {
  const page = readFileSync(path.join(ROOT, 'playground', 'kids.html'), 'utf8');
  const words = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const never of ['wallet', 'crypto', 'coin', 'dukát', 'DAO', 'sign in', 'price', 'pay ', 'gameoflife.digital', 'github']) assert.equal(words.toLowerCase().includes(never.toLowerCase()), false, never);
  // links only to Pip's own places: Mars, the garden, the workshop and the shop. Never straight to the adults' game.
  const links = [...page.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links, ['https://malign.io', 'https://malign.me', 'https://malign.tech', 'https://malign.shop', 'kids-talk.html', 'pip-books.html', 'community.html']);
  assert.match(page, /this page sends nothing/);
  assert.match(page, /A world is kept only when your child taps “Keep this world”, and then only in this browser, on this device/);
});

test('Pip’s shop: kids are never asked for money, and its catalogue is the game’s', async () => {
  const shop = await import('../playground/shop.js').catch(() => null); // needs a page; read the numbers from the source instead
  assert.equal(shop, null);
  const source = readFileSync(path.join(ROOT, 'playground', 'shop.js'), 'utf8');
  const { BOOKS } = await import('../public/config.js');
  const { PRINT_LEVELS, SIGNED_EDITION, priceText } = await import('../public/tags.js');
  const books = JSON.parse(source.match(/export const BOOKS = (\[.*\]);/)[1].replace(/([{,] )(\w+):/g, '$1"$2":').replace(/'/g, '"'));
  assert.deepEqual(books, BOOKS.map((b) => ({ key: b.key, title: b.title })), 'the same books as the game');
  const levels = JSON.parse(source.match(/export const LEVELS = (\[.*\]);/)[1].replace(/([{,] )(\w+):/g, '$1"$2":').replace(/'/g, '"'));
  assert.deepEqual(levels, PRINT_LEVELS.map((l) => ({ name: l.name, price: priceText(l) })), 'the same prices as the game');
  assert.match(source, new RegExp(`size: ${SIGNED_EDITION.size}, price: '${priceText(SIGNED_EDITION).replace(/[.]/g, '\\.')}'`));
  // the kids' shelf: no price, no money word, nothing to buy
  const page = readFileSync(path.join(ROOT, 'playground', 'shop.html'), 'utf8');
  const kidsShelf = page.slice(page.indexOf('<section id="kids-shelf"'), page.indexOf('</section>', page.indexOf('<section id="kids-shelf"')));
  for (const never of ['EUR', 'USD', 'price', 'cost', 'buy', 'pay ', 'wallet', 'coin', 'dukát']) assert.equal(kidsShelf.toLowerCase().includes(never.toLowerCase()), false, never);
  assert.match(kidsShelf, /kids never pay/);
  assert.match(kidsShelf, /don't write your name/);
  // the postcard is made and saved on the device only
  assert.match(source, /toBlob/);
});

test('the books live on gameoflife.digital: one page each, and the shop’s grown-up shelf points there', async () => {
  const { BOOKS } = await import('../public/config.js');
  const page = readFileSync(path.join(ROOT, 'public', 'books.html'), 'utf8'), script = readFileSync(path.join(ROOT, 'public', 'books.js'), 'utf8');
  assert.match(script, /id: b\.key/, 'each book has its own address, books.html#key');
  assert.match(page, /<script type="module" src="books\.js">/);
  const shop = readFileSync(path.join(ROOT, 'playground', 'shop.js'), 'utf8');
  assert.match(shop, /https:\/\/gameoflife\.digital\/books\.html#\$\{b\.key\}/);
  // the kids' shelf does not link to the books: they live on the adults' site
  const html = readFileSync(path.join(ROOT, 'playground', 'shop.html'), 'utf8');
  const kidsShelf = html.slice(html.indexOf('<section id="kids-shelf"'), html.indexOf('</section>', html.indexOf('<section id="kids-shelf"')));
  assert.equal(kidsShelf.includes('gameoflife.digital'), false);
  // and the grown-ups' shelf is a link only on the adults' own shop: elsewhere a child is one tap from it
  assert.match(shop, /if \(!\/\(\^\|\\\.\)gameoflife\\\.digital\$\/\.test\(location\.hostname\)\)/);
  assert.match(shop, /grown\.querySelectorAll\('a'\)\) a\.replaceWith/);
  assert.ok(BOOKS.length >= 2);
  const sw = readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
  assert.match(sw, /'books\.html', 'books\.js'/, 'the books page works offline too');
});

test('Pip’s little books: every language and the cats-and-dogs book, from the release only, never the adults’ game', () => {
  const page = readFileSync(path.join(ROOT, 'playground', 'pip-books.html'), 'utf8');
  const links = [...page.matchAll(/<a class="book[^"]*" href="([^"]+)" data-tip="[^"]+">/g)].map((m) => m[1]);
  assert.equal(links.length, 34, '32 languages, the cats-and-dogs book and the zip');
  for (const l of links) assert.match(l, /^https:\/\/github\.com\/theRaven-cod3X\/mgmt--the-kids-3\/releases\/download\/pip-books\//);
  assert.equal(new Set(links).size, links.length);
  for (const code of ['ar', 'he', 'fa']) assert.match(page, new RegExp(`lang="${code}" dir="rtl"`), code);
  assert.doesNotMatch(page, /gameoflife\.digital|Unsung.*real name/);
  assert.match(page, /translated with AI help/); assert.match(page, /age badge/);
  for (const f of ['kids.html', 'kids-talk.html']) assert.match(readFileSync(path.join(ROOT, 'playground', f), 'utf8'), /<a href="pip-books\.html">Books<\/a>/, f);
});
