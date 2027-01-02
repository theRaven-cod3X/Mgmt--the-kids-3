// Pip's garden (kids), Pip's workshop (teenagers) and the crossroads: the rules they play by, where each path
// lands, and the promise that these pages keep nothing and send nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { step, living, settle, stamp, SHAPES } from '../playground/life-toy.js';
import { PAGES as dedications } from '../scripts/heroes.mjs';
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

const files = (dir) => readdirSync(path.join(ROOT, dir), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).map((f) => [`${dir}/${f}`, readFileSync(path.join(ROOT, dir, f), 'utf8')]);
// The adult bookshop's whole menu, the same rooms as the game's own.
const BOOKSHOP = ['#leaderboard', 'forum.html', 'wiki.html', 'chamber.html', 'senate.html', 'patrons.html', 'dao.html#treasury', 'tokenomics.html', 'dao.html#wallet', 'office.html'].map(path => 'https://gameoflife.digital/' + path);
const ALLOWED = ['https://malign.io/games.html', 'https://malign.tech/garden/#game-falling', 'https://malign.tech/garden/#game-beat', 'https://malign.tech/garden/#game-mail', 'https://malign.tech/garden/#game-comet', 'https://malign.tech/garden/#game-seed', 'https://malign.io/#build', 'https://malign.io/roadmap.html#zodiac', 'https://malign.io/roadmap.html#next-title', 'https://malign.io/music.html#signal', ...BOOKSHOP, 'https://malign.tech/garden/', 'https://malign.me/kids-talk.html', 'https://malign.me/community.html', 'https://malign.me/makers/muses.html', 'https://malign.io/#adults-earth', 'https://malign.io/#adults-music', 'https://malign.io/heroes.html', 'https://malign.io/map.html', 'https://malign.io/rooftop.html', 'https://malign.io/music.html', 'https://gameoflife.digital/#games', 'https://gameoflife.digital/?slow=1#games', 'https://malign.io', 'https://malign.io/#adults-shop', 'https://malign.io/#adults-books', 'https://malign.io/#seniors-shop', 'https://malign.me', 'https://malign.tech', 'https://malign.shop', 'https://gameoflife.digital', 'https://gameoflife.digital/?slow=1', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3/discussions/categories/ideas', 'https://gameoflife.digital/books.html', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3',
  'https://malign.me/pip-books.html', 'https://shop.malign.me', 'https://shop.malign.tech', 'https://shop.malign.me/ideas.html', 'https://shop.malign.tech/ideas.html', 'https://shop.gameoflife.digital', 'https://gameoflife.digital/community.html', 'https://gameoflife.digital/dao.html', 'https://malign.me/kids-talk.html', 'https://malign.tech/teens-talk.html', 'https://gameoflife.digital/patron-earth.html', 'https://gameoflife.digital/patron-music.html', // Pip's map: each age's own shop
  'https://github.com/theRaven-cod3X/mgmt--the-kids-3/blob/main/docs/roadmap/ROADMAP.md', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3/blob/main/docs/roadmap/ZODIAC_PRESETS.md'];

const sharedRoad = 'https://raven.malign.io/roadmap.html';
const gardenRoad = 'https://raven.malign.me/roadmap.html';
const workshopRoad = 'https://raven.malign.tech/roadmap.html';
const mapLinks = {
  ...Object.fromEntries(Object.keys(dedications).map(name => ['crossroads/' + name, [sharedRoad]])),
  'crossroads/index.html': [sharedRoad, 'https://raven.malign.io/author.html', 'https://raven.malign.io/'],
  'crossroads/community.html': [sharedRoad],
  'crossroads/family.html': [sharedRoad],
  'crossroads/game-night.html': [sharedRoad],
  'crossroads/games.html': [sharedRoad],
  'crossroads/classroom.html': [sharedRoad],
  'crossroads/passport.html': [sharedRoad],
  'crossroads/party.html': [sharedRoad],
  'crossroads/bazi.html': [sharedRoad],
  'crossroads/age-answer.html': [sharedRoad],
  'crossroads/check-words.html': [sharedRoad],
  'crossroads/passport-trip.html': [sharedRoad],
  'playground/index.html': [sharedRoad],
  'playground/community.html': [sharedRoad],
  'playground/ideas.html': [sharedRoad],
  'playground/kids.html': [gardenRoad],
  'playground/garden-moved.html': [gardenRoad],
  'playground/kids-talk.html': [gardenRoad],
  'playground/pip-books.html': [gardenRoad],
  'playground/teens.html': [workshopRoad],
  'playground/teens-talk.html': [workshopRoad],
  'playground/shop.html': ['https://raven.malign.shop/roadmap.html'],
  'shop-adults/catalogue.html': ['https://raven.gameoflife.digital/', 'https://raven.gameoflife.digital/roadmap.html', 'https://raven.gameoflife.digital/author.html'],
  'crossroads/map.html': [sharedRoad, gardenRoad, workshopRoad, 'https://raven.malign.io/', 'https://raven.malign.io/author.html', 'https://raven.malign.me/', 'https://raven.malign.tech/'],
  'crossroads/heroes.html': [sharedRoad, 'https://raven.malign.io/author.html#dedications'],
  'crossroads/music.html': [sharedRoad, 'https://raven.malign.io/author.html#listen'],
  'crossroads/artists.html': [sharedRoad, 'https://raven.malign.io/author.html#listen'],
  // the young adults' own page: grown-ups' places, and the bookshelf on malign.me
  'crossroads/rooftop.html': [sharedRoad, 'https://gameoflife.digital/#play', 'https://gameoflife.digital/#games', 'https://malign.me/pip-books.html#age-18', 'https://gameoflife.digital/books.html', 'https://shop.gameoflife.digital', 'https://gameoflife.digital/community.html', 'https://gameoflife.digital/forum.html#adults', 'https://gameoflife.digital/wiki.html'],
  'crossroads/roadmap.html': [sharedRoad, 'https://raven.malign.io/author.html']
};

test('the playground and static catalogues have a single safe roadmap before any JavaScript runs', () => {
  for (const [file, links] of Object.entries(mapLinks)) {
    if (!file.startsWith('playground/') && file !== 'shop-adults/catalogue.html') continue;
    const html = readFileSync(path.join(ROOT, file), 'utf8');
    const roads = [...html.matchAll(/<a href="([^"]+)"([^>]*)>Roadmap<\/a>/g)];
    assert.deepEqual(roads.map(m => m[1]), links.filter(url => url.endsWith('/roadmap.html')), file);
    const attrs = roads[0][2];
    assert.match(attrs, /rel="noreferrer"/, file);
    assert.equal(attrs.includes('data-raven-roadmap'), html.includes('src="shell.js"') && file.startsWith('playground/'), file);
  }
});

test('these pages keep nothing and send nothing', () => {
  for (const [name, text] of [...files('playground'), ...files('shop-adults'), ...files('crossroads')]) {
    // three exceptions, all in this browser only: the garden keeps a world when the child taps "Keep this world"
    // (garden-saves.js), the shell keeps the word night or cream after a tap on its moon and sun button, and Pip's
    // passport keeps the age group and, after the visitor chose a PIN, the passport (passport-store.js; owner, 27 Dec 2026)
    const words = name === 'playground/garden-saves.js' || name === 'crossroads/passport-store.js' || /^(crossroads|playground)\/shell\.js$/.test(name) ? [] : ['localStorage'];
    // The passport's offline copy: offline.js starts the worker, and sw.js fetches malign.io's own public files for it.
    // test/passport-offline.test.js holds both to that.
    // bazi-find.js loads one file, the site's own list of towns, only when a grown-up is asked for a birthplace.
    const may = name === 'crossroads/offline.js' ? 'serviceWorker' : name === 'crossroads/sw.js' ? 'fetch(' : name === 'crossroads/bazi-find.js' ? 'import(' : '';
    if (may === 'import(') {
      assert.deepEqual(text.match(/\bimport\([^)]*\)/g), ['import(FILE)']);
      assert.deepEqual(text.match(/\bFILE = .*/g), ["FILE = './bazi-towns' + '.js';"], 'only its own list, by a fixed name');
    }
    for (const word of [...words, 'sessionStorage', 'indexedDB', 'document.cookie', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'serviceWorker', 'navigator.geolocation', 'getUserMedia', 'import('].filter((one) => one !== may)) {
      // a type in a /** comment */ names another file with import('…') and loads nothing
      const code = word === 'import(' ? text.replace(/\/\*\*[\s\S]*?\*\//g, '') : text;
      assert.equal(code.includes(word), false, `${name} uses ${word}`);
    }
    // nothing is loaded from anywhere else: no outside script, stylesheet, picture or font
    for (const m of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const address = m[1];
      if (mapLinks[name]?.includes(address)) {
        assert.equal(text.slice(m.index - 3, m.index), '<a ', name);
        assert.ok(text.slice(m.index).split('>')[0].includes('rel="noreferrer"'));
      } else if (name === 'shop-adults/catalogue.html' && /^https:\/\/gameoflife\.digital\/#game-[a-z]+$/.test(address)) {
        // the adults' bookshop lists the game's own games; no other page here may
        assert.match(text.slice(m.index - 3).split('>')[0], /^<a .*rel="noreferrer"/);
      } else if (/^https?:/.test(address)) assert.ok(ALLOWED.includes(address), `${name} points at ${address}`);
      else assert.doesNotMatch(address, /^\/\/|^data:text|^javascript:/i, `${name}: ${address}`);
    }
    assert.doesNotMatch(text, /<script(?![^>]*\bsrc=")[^>]*>[^<]/, `${name} has an inline script`);
    assert.doesNotMatch(text, /@import|url\(\s*['"]?https?:/i, `${name} loads a style or font from outside`);
    assert.doesNotMatch(text, /<form|<input type="(?:text|email|password|tel)"/i, `${name} asks the visitor to type something`);
  }
});

test('every path of the crossroads lands: kids in malign.tech/garden, teenagers on malign.tech, young adults and adults on gameoflife.digital', () => {
  const source = readFileSync(path.join(ROOT, 'crossroads', 'crossroads.js'), 'utf8');
  const paths = [...source.matchAll(/\{ key: '(\w+)', name: '[^']+', who: '[^']+', colour: '#[0-9A-F]{6}', to: (null|'[^']+'), place: '[^']+' \}/g)].map((m) => [m[1], m[2].replace(/'/g, '')]);
  assert.deepEqual(paths, [['kids', 'https://malign.tech/garden/'], ['teens', 'https://malign.tech'], ['youngadults', 'https://gameoflife.digital/#games'], ['adults', 'https://gameoflife.digital/#games']]);
  // and with scripts off, the same places are plain links
  const page = readFileSync(path.join(ROOT, 'crossroads', 'index.html'), 'utf8');
  const plain = page.slice(page.indexOf('<noscript>'), page.indexOf('</noscript>'));
  for (const address of ['https://malign.tech/garden/', 'https://malign.tech', 'https://malign.io/rooftop.html', 'https://gameoflife.digital/#games']) assert.ok(plain.includes(`href="${address}"`), address);
  // a page that comes back from the browser's memory puts Pip back on Mars
  assert.match(source, /addEventListener\('pageshow'/);
});

test('the kids’ page is small and plain: few words, big buttons, nothing to buy or sign', () => {
  const page = readFileSync(path.join(ROOT, 'playground', 'kids.html'), 'utf8');
  const words = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const never of ['wallet', 'crypto', 'coin', 'dukát', 'DAO', 'sign in', 'price', 'pay ', 'gameoflife.digital', 'github']) assert.equal(words.toLowerCase().includes(never.toLowerCase()), false, never);
  // The child’s roadmap is the garden edition. Never link to the adults’ game.
  const links = [...page.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]).filter((href) => !href.startsWith('#'));
  assert.deepEqual(links, ['https://malign.io/games.html', 'https://malign.io', 'https://malign.tech/garden/', 'https://malign.tech', 'https://shop.malign.me', 'https://malign.me/kids-talk.html', 'https://malign.me/pip-books.html', 'https://malign.me/community.html', gardenRoad]);
  assert.match(page, /this page sends nothing/);
  assert.match(page, /A world is kept only when your child taps “Keep this world”, and then only in this browser, on this device/);
});

test('the shop has an entrance, a separate idea box and a separate adult catalogue, even before scripts run', () => {
  const page = (file) => readFileSync(path.join(ROOT, 'playground', file), 'utf8');
  const door = page('shop.html');
  for (const dest of ['https://shop.malign.me/ideas.html', 'https://shop.malign.tech/ideas.html', 'https://malign.io/#adults-shop']) {
    assert.ok(door.includes(`href="${dest}"`), dest);
  }
  assert.doesNotMatch(door, /seniors/i);
  for (const file of ['shop.html', 'shop.js', 'ideas.html', 'ideas.js']) {
    assert.doesNotMatch(page(file), /gameoflife\.digital|github\.com|grown-shelf|catalogue\.|\b(?:EUR|USD|price|cost|buy|pay|wallet|coin|dukát)\b/i, file);
  }
  const ideas = page('ideas.html');
  assert.match(ideas, /don't write your name/);
  assert.match(ideas, /download="idea-for-pip.png"/);
  assert.match(page('ideas.js'), /canvas\.toBlob/);
  assert.doesNotMatch(ideas, /for-grown-ups|malign\.shop|#(?:adults|seniors)|<form|type="file"/);
  const catalogue = readFileSync(path.join(ROOT, 'shop-adults', 'catalogue.html'), 'utf8');
  assert.match(catalogue, /Buying is not open yet/);
  assert.doesNotMatch(catalogue, /kids-shelf|idea-words/);
});

test('a checkout under the previous unrestricted playground root cannot publish the adult shelf', () => {
  const root = path.join(ROOT, 'playground');
  const entries = readdirSync(root, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    assert.ok(!entry.isSymbolicLink(), entry.name);
    assert.doesNotMatch(entry.name, /^catalogue[.](html|js)$/i);
    if (!entry.name.endsWith('.html') && !entry.name.endsWith('.js')) continue;
    const source = readFileSync(path.join(entry.parentPath, entry.name), 'utf8');
    assert.doesNotMatch(source, /gameoflife[.]digital\/books[.]html|grown-shelf|[0-9] (?:EUR|USD)\b/, entry.name);
  }
});

test('the Little Book is offered in exactly the languages the books page has, each with a cover', async () => {
  const { BOOK_LANGUAGES } = await import('../playground/life-toy.js');
  const books = readFileSync(path.join(ROOT, 'playground', 'pip-books.html'), 'utf8');
  const listed = [...books.matchAll(/<span class="cover cover-([A-Z]{2})" aria-hidden="true"><\/span><b>[A-Z]{2}<\/b> <span lang="([a-z]{2})"/g)];
  assert.deepEqual(listed.map((m) => m[2]), [...BOOK_LANGUAGES]);
  const css = readFileSync(path.join(ROOT, 'playground', 'playground.css'), 'utf8');
  for (const [, cover, code] of listed) { assert.equal(cover, code.toUpperCase()); assert.ok(css.includes(`.cover-${cover} {`), cover); }
});

test('the bookshop calls the joke book English and links the very file the books page lists', () => {
  const books = readFileSync(path.join(ROOT, 'playground', 'pip-books.html'), 'utf8');
  const shop = readFileSync(path.join(ROOT, 'shop-adults', 'catalogue.js'), 'utf8');
  const [, file] = books.match(/id="pet-books">[\s\S]*?href="(books\/[^"]+-EN\.pdf)"/) || [];
  assert.ok(file);
  assert.ok(shop.includes(`'pip-pets': { kind: 'free', label: 'Joke book · English PDF', href: 'https://malign.me/${file}'`));
  const script = readFileSync(path.join(ROOT, 'playground', 'shop.js'), 'utf8');
  assert.match(script, /'\.shelf-book:has\(\.cover-EN\), \.open-book:has\(\.cover-EN\)'/, 'only the Little Book is named in the page’s language');
});

test('the shop pages use no style attributes, which the server’s policy blocks', () => {
  for (const file of ['playground/shop.html', 'playground/ideas.html', 'shop-adults/catalogue.html']) {
    assert.doesNotMatch(readFileSync(path.join(ROOT, file), 'utf8'), /<[^>]+\sstyle=/, file);
  }
});

test('the bookshop’s menu names every game in every language', async () => {
  const { CODES, pageWords } = await import('../scripts/page-words.mjs');
  const { WORDS } = await import('../playground/site-words.js');
  const page = readFileSync(path.join(ROOT, 'shop-adults', 'catalogue.html'), 'utf8');
  const list = page.slice(page.indexOf('<template id="game-list">'), page.indexOf('</template>', page.indexOf('<template id="game-list">')));
  const names = [...list.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
  assert.ok(names.length >= 14);
  // Some names are the bookshop's own words, the others are words every malign site shares.
  for (const code of CODES) {
    const own = pageWords(code, 'shop-adults'), shared = WORDS[code];
    for (const name of names) assert.ok(own[name] || shared[name], `${code}: ${name}`);
  }
});

test('the adult shop’s catalogue and print costs match the game', async () => {
  const source = readFileSync(path.join(ROOT, 'shop-adults', 'catalogue.js'), 'utf8');
  const { CURRENT_BOOKS } = await import('../public/config.js');
  const { PRINT_LEVELS, SIGNED_EDITION, priceText } = await import('../public/tags.js');
  const books = JSON.parse(source.match(/export const BOOKS = (\[.*\]);/)[1].replace(/([{,] )(\w+):/g, '$1"$2":').replace(/'/g, '"'));
  assert.deepEqual(books, CURRENT_BOOKS.map((b) => ({ key: b.key, title: b.title })), 'the same books as the game');
  const levels = JSON.parse(source.match(/export const LEVELS = (\[.*\]);/)[1].replace(/([{,] )(\w+):/g, '$1"$2":').replace(/'/g, '"'));
  assert.deepEqual(levels, PRINT_LEVELS.map((l) => ({ name: l.name, price: priceText(l) })), 'the same prices as the game');
  assert.match(source, new RegExp(`size: ${SIGNED_EDITION.size}, price: '${priceText(SIGNED_EDITION).replace(/[.]/g, '\\.')}'`));
});

test('the books live on gameoflife.digital: one page each, and the shop’s grown-up shelf points there', async () => {
  const { BOOKS } = await import('../public/config.js');
  const page = readFileSync(path.join(ROOT, 'public', 'books.html'), 'utf8'), script = readFileSync(path.join(ROOT, 'public', 'books.js'), 'utf8');
  assert.match(script, /id: b\.key/, 'each book has its own address, books.html#key');
  assert.match(page, /<script type="module" src="books\.js">/);
  const shop = readFileSync(path.join(ROOT, 'shop-adults', 'catalogue.js'), 'utf8');
  assert.match(shop, /https:\/\/gameoflife\.digital\/books\.html#\$\{b\.key\}/);
  assert.ok(BOOKS.length >= 2);
  const sw = readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
  assert.match(sw, /'books\.html', 'books\.js'/, 'the books page works offline too');
});

test('Pip’s little books: every language and the cats-and-dogs book, files on this site, never the adults’ game', () => {
  const page = readFileSync(path.join(ROOT, 'playground', 'pip-books.html'), 'utf8');
  const links = [...page.matchAll(/<a class="book[^"]*" href="([^"]+)" data-tip="[^"]+">/g)].map((m) => m[1]);
  assert.equal(links.length, 204, 'two books and four age books, each in 32 languages, in cat and in dog');
  const published = JSON.parse(readFileSync(path.join(ROOT, 'tools/library/published.json'), 'utf8'));
  assert.deepEqual(links.sort(), Object.keys(published).map((name) => 'books/' + name).sort(),
    'every link is pinned and every approved download has a link');
  assert.equal(new Set(links).size, links.length);
  for (const code of ['ar', 'he', 'fa']) assert.match(page, new RegExp(`lang="${code}" dir="rtl"`), code);
  assert.doesNotMatch(page, /gameoflife\.digital|Unsung.*real name/);
  assert.match(page, /translated with AI help/); assert.match(page, /age badge/);
  assert.match(readFileSync(path.join(ROOT, 'playground/kids-talk.html'), 'utf8'), /<a href="pip-books\.html">Books<\/a>/);
  assert.match(readFileSync(path.join(ROOT, 'playground/kids.html'), 'utf8'), /<a href="https:\/\/malign\.me\/pip-books\.html">Books<\/a>/);
});
