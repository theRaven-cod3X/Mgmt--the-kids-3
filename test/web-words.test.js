// The SvelteKit build (apps/web) speaks every language of the game, and no sentence waits for a
// translation. This needs none of the build's packages, so it also runs where a release is tested.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES } from '../public/config.js';
import { locales } from '../apps/web/src/locales/data.js';

const WEB = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'apps', 'web');
const words = (/** @type {string} */ code) => path.join(WEB, 'src', 'locales', code + '.po');

test('the new build speaks the languages of the game, in the same order', () => {
  assert.deepEqual([...locales], Object.keys(LANGUAGES));
  const config = readFileSync(path.join(WEB, 'wuchale.config.js'), 'utf8');
  const listed = /locales: \[([^\]]+)\]/.exec(config)?.[1].match(/'[a-z]+'/g)?.map((code) => code.slice(1, -1));
  assert.deepEqual(listed, Object.keys(LANGUAGES), 'wuchale.config.js lists other languages than public/config.js');
});

test('every language of the new build has all its sentences', () => {
  const sentences = (/** @type {string} */ text) => [...text.matchAll(/^msgid (.*(?:\n".*")*)/gm)].map((found) => found[1]);
  const english = sentences(readFileSync(words('en'), 'utf8').split('\n\n').slice(1).join('\n\n'));
  assert.ok(english.length > 0, 'the English list is empty');
  for (const code of locales) {
    assert.ok(existsSync(words(code)), `${code}.po is missing: run npm run words:carry in apps/web`);
    const [, ...entries] = readFileSync(words(code), 'utf8').trimEnd().split('\n\n');
    assert.deepEqual(sentences(entries.join('\n\n')), english, `${code}.po has other sentences than en.po: run npm run words in apps/web`);
    for (const entry of entries) assert.doesNotMatch(entry, /^msgstr ""$(?!\n")/m, `${code}.po: a sentence has no translation yet:\n${entry}`);
  }
});

test('the proof page is never released as the front page', () => {
  // deploy/web-screens.txt lists the screens visitors get; "/" is the front page of every language.
  const listed = readFileSync(path.join(WEB, '..', '..', 'deploy', 'web-screens.txt'), 'utf8').split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  const front = readFileSync(path.join(WEB, 'src', 'routes', '[lang]', '+page.svelte'), 'utf8');
  assert.ok(!(listed.includes('/') && front.includes('PROOF PAGE')), 'deploy/web-screens.txt lists "/", but apps/web/src/routes/[lang]/+page.svelte is still the proof page');
});

test('every package of the new build comes from registry.npmjs.org', () => {
  const lock = JSON.parse(readFileSync(path.join(WEB, 'package-lock.json'), 'utf8'));
  for (const [name, entry] of Object.entries(/** @type {Record<string, { resolved?: string, link?: boolean }>} */ (lock.packages))) {
    if (!name || entry.link || !entry.resolved) continue;
    assert.match(entry.resolved, /^https:\/\/registry\.npmjs\.org\//, `${name} does not come from registry.npmjs.org`);
  }
});
