// malign.io: link previews on every page, where Pip is now, the greeting by the clock, and the shortcuts by view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { nextDate, until } from '../crossroads/journey-now.js';
import { STAGES } from '../crossroads/roadmap.js';
import { ENGLISH } from '../scripts/page-words.mjs';

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('every page of malign.io has a link preview that says what its own title and description say', () => {
  const pages = readdirSync(new URL('../crossroads/', import.meta.url)).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length > 20);
  for (const file of pages) {
    const html = read('crossroads/' + file);
    const meta = (/** @type {string} */ key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`))?.[1];
    // The muses are served from malign.me/makers/ and the full games from malign.tech/games/ (deploy/vps-setup.sh).
    const address = (/^muse/.test(file) ? 'https://malign.me/makers/' : /^(?:games|family|game-night|party)\./.test(file) ? 'https://malign.tech/games/' : 'https://malign.io/') + (/^(?:index|games)\./.test(file) ? '' : file);
    assert.equal(meta('og:title'), html.match(/<title>([^<]+)<\/title>/)?.[1], file);
    assert.equal(meta('og:description'), meta('description'), file);
    assert.equal(meta('og:url'), address, file);
    assert.equal(meta('og:image'), 'https://malign.io/og.jpg', file);
    assert.equal(meta('twitter:card'), 'summary_large_image', file);
  }
});

test('Mars counts to the roadmap’s next date, in days, and stops when the named dates have passed', () => {
  const launch = STAGES.find((s) => s.id === '07')?.window.from;
  assert.deepEqual(nextDate('2026-12-21'), { name: 'Alpha 0.1: ', from: launch, left: 4 });
  assert.equal(nextDate('2026-12-25')?.left, 0);
  assert.equal(nextDate('2026-12-26')?.name, 'The official Alpha: ');
  assert.equal(nextDate('2027-02-07')?.name, 'The founding term: ');
  assert.equal(nextDate('2027-04-26'), null);
  assert.deepEqual([4, 1, 0].map(until), [', in 4 days.', ', tomorrow.', ', today.']);
  // The same words as the roadmap page, so they are translated already.
  for (const said of ['Alpha 0.1:', 'The official Alpha:', 'The founding term:']) assert.ok(read('crossroads/journey.js').includes(`'${said} '`), said);
  assert.match(read('crossroads/index.html'), /<a class="now-strip" id="now" href="roadmap\.html">/);
});

test('Pip’s greetings follow the visitor’s clock and every one of them is translated', () => {
  const script = read('crossroads/crossroads.js');
  const greetings = [...script.matchAll(/'(Good (?:morning|afternoon|evening), Earth![^']+)'/g)].map((m) => m[1]);
  assert.equal(greetings.length, 3);
  for (const words of greetings) assert.ok(ENGLISH[words], words);
});

test('each place on Mars says what it is, in words that are translated', () => {
  const nav = read('crossroads/index.html').match(/<nav class="universe[\s\S]*?<\/nav>/)?.[0] || '';
  const links = nav.match(/<a [^>]+>/g) || [];
  assert.ok(links.length > 10);
  for (const link of links) assert.ok(ENGLISH[link.match(/data-tip="([^"]+)"/)?.[1] || ''], link);
  assert.match(read('crossroads/crossroads.css'), /\.universe a::after \{ content:attr\(data-tip\)/);
});
