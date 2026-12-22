import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chapters } from '../public/film.js';
import { filmArt } from '../public/film-art.js';
import { CREDITS, PIP_FRIENDS, LANGUAGES, PRIVACY_CONTACT, STORE_TITLE } from '../public/config.js';
import { setLanguage, inEveryLanguage } from '../public/i18n.js';

test('public credits, translated titles and installed apps agree while Android retains its package ID', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.equal(CREDITS.presenter, 'R.P.T.P');
  assert.equal(CREDITS.signature, 'R.P.T.P 🙏❤️');
  assert.equal(PRIVACY_CONTACT.controller, CREDITS.presenter);
  assert.equal(STORE_TITLE, 'PIP the Bot LLM');
  const languages = Object.keys(LANGUAGES).filter(code => code.length === 2).sort();
  assert.equal(languages.length, 35);
  for (const key of [STORE_TITLE, 'The PIP the Bot LLM DAO']) {
    const titles = inEveryLanguage(key);
    assert.deepEqual(Object.keys(titles).sort(), languages);
    for (const [code, title] of Object.entries(titles)) assert.ok(title.includes(STORE_TITLE), code);
  }
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  const metadata = JSON.parse(read('public/index.html').match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  const android = JSON.parse(read('src-tauri/tauri.conf.json'));
  for (const name of [manifest.name, manifest.short_name, metadata.name, android.productName, android.app.windows[0].title]) {
    assert.equal(name, STORE_TITLE);
  }
  assert.deepEqual(metadata.inLanguage.sort(), languages);
  assert.equal(android.identifier, 'digital.gameoflife.violentnight');
});

test('a single 18-second flight from Mars to a light in the city, in each language', () => {
  try {
    for (const language of Object.keys(LANGUAGES)) {
      setLanguage(language);
      const opening = chapters('opening');
      assert.deepEqual(opening.map(c => c.shot), ['title', 'mars', 'earth', 'city', 'window']);
      assert.equal(opening.reduce((seconds, c) => seconds + c.seconds, 0), 18);
      assert.ok(opening.every(c => c.title && c.lines.length && c.lines.every(Boolean)), language);
      assert.ok(opening.at(-1).lines.some(line => line.includes(CREDITS.signature)));
    }
  } finally { setLanguage('en'); }
});

test('the seven dedications, the muses and the family have distinct chapters', () => {
  const credits = chapters('credits'), ending = chapters('finale');
  assert.deepEqual(credits.slice(-ending.length), ending);
  assert.deepEqual(ending.map(c => c.shot), ['city', 'window', 'family', 'farewell']);
  assert.ok(ending.at(-2).lines.some(line => line.includes('Bonnie')));
  const heroes = credits.find(c => c.title === 'Pip’s heroes');
  assert.equal(PIP_FRIENDS.length, 7);
  assert.equal(heroes.lines.length, PIP_FRIENDS.length + 1);
  PIP_FRIENDS.forEach((f,i) => assert.ok(heroes.lines[i].includes(f.who)));
  const muses = credits.find(c => c.title === 'The muses');
  assert.match(muses.lines[0], /SAUL/);
  assert.match(heroes.lines.at(-1), /Nobody named here/);
  assert.equal(heroes.lines.at(-1), muses.lines.at(-1));
});

test('every illustration is local, decorative and can coexist with a second instance', () => {
  const ids = new Set();
  for (const {shot} of [...chapters('opening'), ...chapters('credits')]) {
    const svg = filmArt(shot);
    assert.match(svg, /^<svg [^>]*aria-hidden="true"/);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|https?:|onload=/i);
    const local = [...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    for (const id of local) {
      assert.ok(!ids.has(id), id);
      ids.add(id);
    }
    for (const [,id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(local.includes(id), id);
  }
  assert.ok(ids.size);
});

test('the cinema and practice board travel with the offline game', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const file of ['film-art.js','film-art.css','film-score.js','film.js','film.css','practice.js','practice.css','welcome.css']) {
    assert.ok(sw.includes("'" + file + "'"), file);
  }
});

test('the offline hero reader uses the published symbols in canonical order', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(read('../public/hero-art.js'), read('../crossroads/heroes.js'),
    'Keep both independent site roots in sync when changing a dedication');
  assert.ok(read('../public/sw.js').includes("'hero-art.js'"));
});

test('How to play leads to the short film from the home, the menu and the list of games', () => {
  for (const file of ['arrival.js', 'dock.js', 'app.js']) {
    assert.match(readFileSync(new URL('../public/' + file, import.meta.url), 'utf8'), /'#learn'/, file);
  }
  const stage = readFileSync(new URL('../public/stage.js', import.meta.url), 'utf8');
  assert.match(stage, /section\(t\('Discover'\), \['learn'/);
});
