// Every site has a page called Community (owner, 15 Dec 2026). On Pip's places for kids and teenagers, and on the
// crossroads, the forum and the guide open only after a guardian's question; the adults' site links straight to them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (/** @type {string} */ f) => readFileSync(path.join(ROOT, f), 'utf8');

test('every site has its community page, and the sites link to it', () => {
  for (const page of ['crossroads/community.html', 'playground/community.html', 'public/community.html']) assert.ok(existsSync(path.join(ROOT, page)), page);
  for (const page of ['playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'crossroads/index.html', 'crossroads/roadmap.html', 'public/books.html', 'public/codes.html']) {
    assert.match(read(page), /href="community\.html"/, page);
  }
  assert.match(read('public/sw.js'), /'community\.html', 'community\.js'/);
});

test('the guardian’s gate: one copy, three questions in words, the doors only behind the right answer', async () => {
  assert.equal(read('crossroads/community.js'), read('playground/community.js'));
  const { GATE, COMMUNITY } = await import('../playground/community.js');
  assert.equal(GATE.length, 3);
  const words = { 'seven times eight': 'fifty-six', 'nine times six': 'fifty-four', 'twelve times four': 'forty-eight' };
  for (const q of GATE) {
    const key = Object.keys(words).find((k) => q.ask.includes(k));
    assert.ok(key, q.ask);
    assert.equal(q.answers[q.right], words[/** @type {keyof typeof words} */ (key)]);
    for (const a of q.answers) assert.doesNotMatch(a, /\d/, 'answers in words, not digits');
  }
  assert.deepEqual(COMMUNITY, { forum: 'https://forum.gameoflife.digital', wiki: 'https://wiki.gameoflife.digital/wiki/Charter' });
  // the doors are made only in the function the right answer calls, never in a page's markup
  for (const page of ['playground/community.html', 'crossroads/community.html']) assert.doesNotMatch(read(page), /forum\.|wiki\./, page);
  assert.match(read('playground/community.js'), /if \(i === q\.right\) doors\(box\)/);
});
