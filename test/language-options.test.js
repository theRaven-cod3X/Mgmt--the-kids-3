import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, LANGUAGE_GROUPS } from '../public/config.js';
import { startup, preferredLanguages } from '../public/boot.js';
import { findLanguages, regionalLanguages } from '../public/language-options.js';
import { inEveryLanguage, isAnimal } from '../public/i18n.js';
import { readFileSync } from 'node:fs';

test('initial language honours ordered browser preferences and ignores unsupported, invalid or playful tags', () => {
  assert.deepEqual(preferredLanguages(['is-IS', 'sk-SK', 'cs-CZ', 'sk', 'en-GB'], 'cs'), ['sk', 'cs', 'en']);
  assert.deepEqual(preferredLanguages(['zh-Hant-HK', 'fil-PH', 'nn-NO', 'nb-NO', 'iw-IL'], 'ar'), ['zh', 'tl', 'no', 'he', 'ar']);
  assert.deepEqual(preferredLanguages(['ca', 'cat', 'dog', 'snake', 'mouse', 'ska', 'en_US', 'constructor'], 'pt-BR'), ['pt']);
  assert.deepEqual(preferredLanguages([], ''), ['en']);
  assert.deepEqual(preferredLanguages(undefined, 'fa-IR'), ['fa']);
  for (const code of Object.keys(startup)) assert.equal(preferredLanguages([code], '')[0], code);
});

test('one-time regional suggestions use only an explicit locale region and never guess a country', () => {
  for (const tag of ['', 'de', 'en', 'und', 'en-XX', 'es-419', 'invalid-input-', 'en-u-rg-dezzzz']) {
    assert.deepEqual(regionalLanguages(tag), [], tag);
  }
  assert.deepEqual(regionalLanguages('en-SK'), ['sk','hu']);
  assert.deepEqual(regionalLanguages('en-CH'), ['de','fr','it']);
  assert.deepEqual(regionalLanguages('zh-Hant-TW'), ['zh']);
  assert.deepEqual(regionalLanguages('nl-BE'), ['de','nl','fr']);
  const offered = new Set();
  for (const code of 'GB DE NL DK SE CZ SK PL UA RU ES FR IT PT CN JP EG IL VN ID TR GR RO HU FI KR IN BD KE NO PH TH IR PK MY'.split(' ')) {
    const choices = regionalLanguages('en-' + code);
    assert.equal(new Set(choices).size, choices.length);
    for (const choice of choices) offered.add(choice);
  }
  assert.deepEqual([...offered].sort(), Object.keys(startup).sort());
});

test('every native name, family and sample is reachable, including RTL, accents and animal voices', () => {
  assert.deepEqual(findLanguages('   ', 'sk'), []);
  assert.ok(findLanguages('slovencina', 'ar').includes('sk'));
  assert.ok(findLanguages('slovak', 'de').includes('sk'));
  assert.ok(findLanguages('ČeŠTina', 'en').includes('cs'));
  assert.ok(findLanguages('deutsch', 'xx-invalid-').includes('de'));
  assert.ok(findLanguages('العربية', 'en').includes('ar'));
  for (const [family, codes] of LANGUAGE_GROUPS) {
    assert.equal(Object.keys(inEveryLanguage(family)).length, 35, family);
    for (const code of codes) {
      assert.ok(findLanguages(LANGUAGES[code], 'en').includes(code), code);
      assert.equal(findLanguages(code, 'sk')[0], code);
      if (!isAnimal(code)) assert.ok(startup[code][0].length > 2);
    }
  }
});

test('all regional prompts are translated and the Slovak map and roadmap stay distinct', () => {
  const picker = readFileSync(new URL('../public/language-picker.js',import.meta.url), 'utf8');
  for (const [, phrase] of picker.matchAll(/\b(?:t|plain)\('([^']+)'/g)) {
    assert.equal(Object.keys(inEveryLanguage(phrase)).length, 35, phrase);
  }
  assert.equal(inEveryLanguage('Map').sk, 'Mapa');
  assert.equal(inEveryLanguage('Roadmap').sk, 'Cesta');
  for (const file of ['picker', 'options', 'icons']) {
    const module = readFileSync(new URL('../public/language-' + file + '.js',import.meta.url), 'utf8');
    assert.doesNotMatch(module, /geolocation|localStorage|sessionStorage|document\.cookie|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|\.timeZone\b/);
  }
});
