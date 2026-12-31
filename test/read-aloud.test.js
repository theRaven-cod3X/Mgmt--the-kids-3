// Read it to me: only the device's own voice, one sentence once, and nothing kept or sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gist, nextLines, spoken, voiceFor } from '../crossroads/read-aloud.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const voice = (lang, localService = true, more = false) => /** @type {any} */ ({ lang, localService, default: more });

test('a voice on a company’s server never reads, even when it is the only one', () => {
  assert.equal(voiceFor([voice('en-US', false, true)], 'en'), undefined);
  assert.equal(voiceFor([voice('en-US', false, true), voice('en-GB')], 'en')?.lang, 'en-GB');
  assert.equal(voiceFor([{ ...voice('en-US'), localService: undefined }], 'en'), undefined);
  assert.equal(voiceFor([voice('de-DE')], 'cs'), undefined, 'a German voice does not read Czech');
});

test('it finds the languages that phones name differently, and the voice the owner of the phone chose', () => {
  for (const [page, phone] of [['no', 'nb-NO'], ['tl', 'fil-PH'], ['he', 'iw_IL'], ['id', 'in-ID'], ['zh', 'zh_CN']]) assert.equal(voiceFor([voice(phone)], page)?.lang, phone);
  assert.equal(voiceFor([voice('en-GB'), voice('en-AU', true, true)], 'en')?.lang, 'en-AU');
});

test('pictures and lonely numbers are not said', () => {
  assert.equal(spoken('🐎 The Year of the Horse ▾ 👨‍👩‍👧'), 'The Year of the Horse');
  assert.equal(spoken(' 3 / 12 '), '');
  assert.equal(spoken('🇨🇿'), '');
  assert.equal(spoken('शेर और राजा'), 'शेर और राजा');
});

test('a new line comes first, the waiting ones after it, and a counter is not news', () => {
  const seen = (...lines) => lines.map((text) => ({ part: text, text }));
  assert.equal(nextLines(seen('Points: 12'), new Set([gist('Points: 3')]), new Set()), null);
  const all = nextLines(seen('Title', 'Answer A', 'Well done!'), new Set(['Title', 'Answer A']), new Set(['Answer A']));
  assert.deepEqual(all?.map(({ text }) => text), ['Well done!', 'Answer A']);
});

test('one file on every site, handed out by the server, and it keeps and sends nothing', () => {
  const script = read('crossroads/read-aloud.js');
  assert.equal(script, read('playground/read-aloud.js'));
  assert.match(script, /localService === true/);
  assert.doesNotMatch(script, /localStorage|sessionStorage|cookie|fetch\(|sendBeacon|XMLHttpRequest|https?:/);
  assert.match(read('crossroads/shell.js'), /reads\.src = 'read-aloud\.js'/, 'a script of its own: an older server loses only the button');
  assert.doesNotMatch(read('crossroads/shell.js'), /from '\.\/read-aloud\.js'/);
  assert.match(read('deploy/vps-setup.sh'), /@makers path [^\n]*\/makers\/read-aloud\.js/);
});
