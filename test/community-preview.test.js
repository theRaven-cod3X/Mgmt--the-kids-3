// Static discussion examples. No account, external service, browser or test secret is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEATS } from '../public/governance.js';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');

test('only named sections can appear in the no-script reading switch', () => {
  const css = read('demo-topics.css');
  const sections = new Set();
  for (const file of ['forum.html', 'wiki.html']) {
    const html = read(file);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const ids = [...main.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.ok(ids.length > 10);
    assert.equal(new Set(ids).size, ids.length);
    assert.match(html, /href="demo-topics\.css"/);
    assert.match(html, /<button [^>]+popovertarget="reading-views"/);
    assert.doesNotMatch(html, /<script|<input|<form|<textarea|\bcontenteditable\b/i);
    const switcher = html.slice(html.indexOf('<nav class="views demo-views"'));
    const links = [...switcher.matchAll(/href="([^"]+)" data-slow="([01])" data-section="([^"]+)"/g)];
    assert.equal(links.length, ids.length * 2);
    for (const mode of ['0', '1']) {
      const pairs = links.filter(m => m[2] === mode);
      assert.deepEqual(pairs.map(m => m[3]), ids);
      for (const [, href, , section] of pairs) {
        assert.equal(href, '?slow=' + mode + '#' + section, file);
        sections.add(section);
        assert.ok(css.includes('body:has(#' + section + ':target) .view-choice [data-section="' + section + '"]'));
      }
    }
    const current = [...html.matchAll(/<a href="([^"]+)" aria-current="page"/g)].map(m => m[1]);
    assert.deepEqual(current, [file, file + '?slow=1#seniors']);
  }
  for (const seat of SEATS) assert.ok(sections.has('room-' + seat.key));
  for (const id of ['game', 'seats', 'community', 'privacy']) assert.ok(sections.has(id));
  assert.equal(css.match(/data-section="/g).length, sections.size);
  assert.match(read('sw.js'), /'demo\.css', 'demo-topics\.css'/, 'both stylesheets must be available offline');
});
