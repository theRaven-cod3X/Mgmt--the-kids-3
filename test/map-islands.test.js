import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MATCH } from '../crossroads/navigation.js';

const html = readFileSync(new URL('../crossroads/map.html', import.meta.url), 'utf8');
const sections = [...html.matchAll(/<section class="m-island" id="(\w+)"[^>]*>([\s\S]*?)<\/section>/g)];

test('map destinations match the shell in a new tab, with adult routes stopping on Mars', () => {
  for (const [, age, section] of sections) {
    if (age === 'everyone') continue;
    const destinations = [...section.matchAll(/href="([^"]+)"/g)].map(([, href]) => new URL(href, 'https://malign.io/map.html').href);
    const young = age === 'kids' || age === 'teens';
    const topics = young ? ['home', 'shop', 'community', 'talk', 'books', 'music'] : ['home', 'shop', 'community', 'talk', 'books', 'guide'];
    for (const topic of topics) assert.ok(destinations.includes(new URL(MATCH[topic][age][0]).href), age + ' ' + topic);
    if (young) {
      const expected = new Set(topics.map(topic => new URL(MATCH[topic][age][0]).href));
      expected.add('https://malign.io/family.html#view-' + age);
      expected.add('https://malign.io/roadmap.html#' + (age === 'kids' ? 'kids-title' : 'view-teens'));
      assert.deepEqual(new Set(destinations), expected);
    }
  }
});

test('one visible island on arrival, view switch, unknown fragment and history restoration', async t => {
  const events = {}, focused = [];
  const islands = sections.map(([, id]) => ({
    id, classList: { toggle() {} }, focus() { focused.push(id); }, scrollIntoView() {},
  }));
  const picks = [...html.matchAll(/<a href="(#\w+)"/g)].map(([, hash]) => ({
    hash, setAttribute(name, value) { this[name] = value; },
  }));
  const page = {
    location: { hash: '#view-teens' },
    document: {
      getElementById: () => ({}),
      querySelectorAll: selector => selector === '.m-island' ? islands : picks,
    },
    addEventListener(name, fn) { events[name] = fn; },
  };
  Object.assign(globalThis, page);
  t.after(() => { for (const key of Object.keys(page)) delete globalThis[key]; });
  await import('../crossroads/map.js');
  const current = key => {
    assert.deepEqual(islands.filter(i => !i.hidden).map(i => i.id), [key]);
    assert.deepEqual(picks.filter(a => a['aria-current'] === 'true').map(a => a.hash), ['#' + key]);
  };
  current('teens');
  for (const key of ['everyone', 'adults', 'seniors', 'kids']) {
    page.location.hash = '#' + key;
    events.hashchange();
    current(key);
    assert.equal(focused.at(-1), key);
  }
  page.location.hash = '#adults-unknown';
  events.hashchange();
  current('everyone');
  page.location.hash = '#landed-2-teens';
  events.pageshow();
  current('teens');
  assert.equal(focused.at(-1), 'kids', 'restoring the page must not steal focus');
});
