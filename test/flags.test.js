// The flags beside the languages: one for every language people speak, drawn without anything from elsewhere, and
// always with the language's own name beside them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLAG_NAMES, addressLanguage, inLanguage, languageFlag, plainPath } from '../public/flags.js';
import { LANGUAGES } from '../public/config.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ANIMALS = ['cat', 'dog', 'snake', 'mouse'];

test('every language people speak has its own flag and its own name, and the animals have none', () => {
  const people = Object.fromEntries(Object.entries(LANGUAGES).filter(([code]) => !ANIMALS.includes(code)));
  assert.deepEqual({ ...FLAG_NAMES }, people);
  const flags = Object.keys(people).map(languageFlag);
  assert.equal(new Set(flags).size, flags.length);
  for (const code of [...ANIMALS, '', 'constructor', '<b>']) assert.equal(languageFlag(code), '', code);
});

test('a flag is a decorative drawing with no style, link or script, so every site’s security policy lets it through', () => {
  for (const code of Object.keys(FLAG_NAMES)) {
    const flag = languageFlag(code);
    assert.match(flag, /^<svg [^>]*aria-hidden="true"[^>]*>.+<\/svg>$/);
    assert.doesNotMatch(flag, /\s(?:on\w+|id|style|href|src)=|url\(|undefined|NaN/i, code);
    assert.equal(flag.replace(/<\/?(?:svg|rect|path|circle)\b[^>]*>/g, ''), '', code);
  }
});

test('both top bars show the flag, and every flag in a list stands beside the language’s name', () => {
  assert.match(read('public/app.js'), /\[languageMark\(language\(\)\), el\('span', \{ class: 'full'/);
  for (const folder of ['crossroads', 'playground']) {
    const shell = read(`${folder}/shell.js`);
    assert.match(shell, /ages, compact, flagButton, xmasButton, themeButton/);
    assert.match(shell, /\[flagOf\(code\), el\('bdi', \{\}, \[name\]\)\]/);
  }
});

test('an address can start with a language, on Pip’s own sites only', () => {
  assert.deepEqual(['/de/', '/en/map.html', '/', '/de', '/dex/', '/cat/', '/forum/de/'].map(addressLanguage), ['de', 'en', '', '', '', '', '']);
  assert.deepEqual(['/de/', '/en/map.html', '/map.html', '/cat/'].map(plainPath), ['/', '/map.html', '/map.html', '/cat/']);
  assert.equal(inLanguage('https://gameoflife.digital/?slow=1#play', 'sk'), 'https://gameoflife.digital/sk/?slow=1#play');
  assert.equal(inLanguage('https://malign.io/family.html', 'ar'), 'https://malign.io/ar/family.html');
  assert.equal(inLanguage('https://shop.malign.me', 'fr'), 'https://shop.malign.me/fr/');
  for (const other of ['https://raven.malign.io/', 'https://wiki.gameoflife.digital/', 'https://example.org/', 'http://malign.io/',
    'https://malign.io.example.org/', 'https://malign.io/en/', 'mailto:a@example.org', '#games']) assert.equal(inLanguage(other, 'de'), other);
  assert.equal(inLanguage('https://malign.io/', ''), 'https://malign.io/');
});

test('the web server and the offline worker know the same languages in an address', () => {
  const codes = Object.keys(FLAG_NAMES).join('|');
  const setup = read('deploy/vps-setup.sh');
  assert.ok(setup.includes(`uri @plain_page path_regexp ^/(?:${codes})/+ /\n`));
  assert.ok(setup.includes(`@language path_regexp ^/(?:${codes})$\n`));
  assert.ok(read('public/sw.js').includes(`const ADDRESS = /^\\/(?:${codes})(?=\\/)/;`));
});
