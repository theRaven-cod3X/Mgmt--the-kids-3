// Pip's 300 questions and answers in the game's languages: generated, plain text, local, and marked as made by an AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CODES } from '../scripts/page-words.mjs';
import { NOTE, SENTENCES, talkSource, talkWords } from '../scripts/pip-kids-words.mjs';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the talk corner carries the generated words of every language', () => {
  for (const code of CODES) {
    assert.equal(read(`playground/words-talk-${code}.js`), talkSource(code), `run node scripts/pip-kids-words.mjs (${code})`);
  }
});

test('translations are plain text, keep the emergency number and say that an AI made them', () => {
  for (const code of CODES) {
    if (!existsSync(new URL(`../scripts/pip-kids-words/${code}.json`, import.meta.url))) continue;
    const said = talkWords(code);
    assert.ok(said[NOTE], `${code}: the note`);
    for (const [english, text] of Object.entries(said)) {
      assert.doesNotMatch(text, /[|<>\n]|https?:|\{\d\}/, `${code}: ${english}`);
      if (/\b112\b/.test(english)) assert.match(text, /112/, `${code}: ${english}`);
    }
  }
});

test('the answer about keeping a garden names the button as the garden shows it', () => {
  const answer = SENTENCES.find((text) => text.includes('“Keep this world”'));
  assert.ok(answer);
  for (const code of CODES) {
    const button = /"Keep this world on this device":\s*"([^"]+)"/.exec(read(`playground/words-${code}.js`))?.[1];
    const quoted = /[“„«「”"]([^“”„«»「」"]+)[”“»」"]/.exec(talkWords(code)[answer] ?? '')?.[1]?.trim();
    assert.ok(button && quoted && button.toLowerCase().includes(quoted.toLowerCase()), `${code}: ${quoted} is not on the button ${button}`);
  }
});

test('the page shows every sentence as written, with the note hidden in English', () => {
  const page = read('playground/kids-talk.html').replace(/&amp;/g, '&');
  for (const text of SENTENCES) assert.ok(page.includes(`>${text}<`), text);
  assert.ok(page.includes(`<p class="pip-machine" hidden>${NOTE}</p>`));
  const shell = read('playground/shell.js');
  assert.match(shell, /talk\.src = `words-talk-\$\{code\}\.js`;/);
  assert.doesNotMatch(read('playground/words-talk-de.js'), /fetch\(|import\(|localStorage|https?:/);
});
