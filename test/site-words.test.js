// The malign sites' shared menus in the game's languages: generated, complete, the same on both sites, and local.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { source, siteWords, CODES, SHARED } from '../scripts/site-words.mjs';
import { KEYS } from '../scripts/site-words-new.mjs';
import { LANGUAGES } from '../public/config.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('both sites carry the generated words, unchanged', () => {
  assert.equal(read('crossroads/site-words.js'), source(), 'run node scripts/site-words.mjs');
  assert.equal(read('playground/site-words.js'), source());
});

test('every language the game speaks has every menu sentence, and none is left in English', () => {
  const people = Object.keys(LANGUAGES).filter((code) => code !== 'en' && !['cat', 'dog', 'snake', 'mouse'].includes(code));
  assert.deepEqual([...CODES].sort(), people.sort());
  const words = siteWords();
  for (const code of CODES) {
    assert.deepEqual(Object.keys(words[code]).sort(), [...SHARED, ...KEYS].sort(), code);
    for (const key of KEYS) {
      assert.ok(words[code][key].trim(), `${code}: ${key}`);
      assert.doesNotMatch(words[code][key], /[|<>]/, `${code}: ${key}`);
    }
    // Names and places must not come out as the English sentence, except words such as "Mars" that many languages share.
    const same = KEYS.filter((key) => words[code][key] === key);
    assert.ok(same.length <= 3, `${code} leaves ${same.join(', ')} in English`);
  }
});

test('the shell takes the words from its own site and offers only the languages it has', () => {
  const js = read('playground/shell.js');
  assert.match(js, /^import \{ WORDS \} from '\.\/site-words\.js';$/m);
  const list = JSON.parse(js.match(/const SITE_LANGUAGES = (\[[^\]]+\]);/)[1].replace(/'/g, '"'));
  assert.deepEqual([...list].sort(), [...CODES].sort());
  assert.doesNotMatch(read('crossroads/site-words.js'), /https?:|fetch|localStorage/);
});
