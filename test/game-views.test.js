import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createServer } from '../server/server.js';
import { waysFor } from '../public/pip-help.js';
import { adultHelpLinks, largerLink, youthDestination } from '../public/views.js';
import { behindDoor } from './support/age-door.js';

const read = (file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');

test('changing audience inside the game keeps the topic without carrying player data', () => {
  for (const [age, site] of [['kids', 'malign.me'], ['teens', 'malign.tech']]) {
    assert.equal(youthDestination('inbox', age), `https://${site}/${age}-talk.html`);
    assert.equal(youthDestination('stations', age), 'https://' + site + (age === 'kids' ? '/#seeds-title' : '/#stations-title'));
    assert.equal(youthDestination('donate', age), `https://shop.${site}`);
    for (const route of ['play', 'wallet', 'invite', 'players', 'unknown', 'constructor']) {
      assert.equal(youthDestination(route, age), `https://${site}`);
    }
  }
  assert.equal(youthDestination('manual', 'kids'), 'https://malign.me/pip-books.html');
  assert.equal(youthDestination('manual', 'teens'), 'https://malign.tech');
  assert.match(read('books.html'), /class="views-age" href="https:\/\/malign\.me\/pip-books\.html"/);
  assert.match(read('app.js'), /Object\.hasOwn\(pages, r\)/);
});

test('adult help opens the shareable Love Pool in the current view and every younger view stays local', () => {
  for (const large of [true, false]) {
    const links = adultHelpLinks(large);
    const ways = audience => waysFor(audience, { links }).flatMap(group => group.ways);
    const [gift] = ways('adults').filter(w => w.money);
    assert.equal(gift.href, large ? 'support.html?slow=1' : 'support.html');
    for (const age of ['kids', 'teens', 'everyone']) {
      for (const way of ways(age)) {
        assert.equal(!!way.money, false);
        assert.doesNotMatch(String(way.href), /support\.html|#donate|gameoflife\.digital/);
      }
    }
  }
});

test('larger view links preserve the destination on both game hosts and never rewrite downloads', () => {
  for (const origin of ['https://gameoflife.digital', 'https://www.gameoflife.digital']) {
    const link = (href) => largerLink(new URL(href, origin), origin);
    for (const path of ['/', '/community.html', '/support.html', '/dao.html', '/office.html', '/project-guides.html', '/books.html', '/patrons.html', '/patron-music.html']) {
      assert.equal(link(path + '#part'), origin + path + '?slow=1#part');
    }
    for (const path of ['/forum.html', '/wiki.html']) {
      assert.equal(link(path), origin + path + '?slow=1#larger');
      assert.equal(link(path + '#part'), origin + path + '?slow=1#part');
      const demo = read(path.slice(1));
      assert.match(demo, /id="larger"/);
      assert.match(demo, /href="\.\/\?slow=1"/);
      assert.doesNotMatch(behindDoor(demo), /<script/);
    }
    for (const href of ['/dao/the-dao-book.pdf', '/api/chain', '/dao.html?slow=0#senate-law', '/office.html?slow=0', '/project-guides.html?slow=0#community', 'https://malign.me', 'https://malign.tech']) {
      assert.equal(link(href), new URL(href, origin).href);
    }
    assert.equal(link('https://malign.io/music.html'), 'https://malign.io/music.html?slow=1#view-adults');
    assert.equal(link('https://malign.io/map.html'), 'https://malign.io/map.html?slow=1#adults');
  }
  assert.match(read('sw.js'), /'views\.js'/);
});

test('only forum and wiki select a larger script-free response with its own ETag', async (t) => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/`;
  for (const file of ['forum.html', 'wiki.html']) {
    const url = base + file;
    const regular = await fetch(url);
    assert.equal(await regular.text(), read(file));
    const headers = { 'if-none-match': regular.headers.get('etag') };
    const large = await fetch(url + '?slow=1&extra=sample-value', { headers });
    assert.equal(large.status, 200);
    assert.notEqual(large.headers.get('etag'), regular.headers.get('etag'));
    for (const name of ['content-type', 'cache-control', 'content-security-policy', 'referrer-policy']) {
      assert.ok(large.headers.get(name), name);
      assert.equal(large.headers.get(name), regular.headers.get(name), name);
    }
    const html = await large.text();
    assert.match(html, /<html lang="en" class="slow calm" data-theme="night">/);
    assert.doesNotMatch(behindDoor(html), /<script|sample-value/);
    assert.match(html, /href="\?slow=0" data-slow="0"/);
    assert.match(html, /href="\?slow=1#larger" data-slow="1"/);
    if (file === 'forum.html') {
      assert.match(html, /id="room-games"[\s\S]*?href="index\.html\?slow=1#games"[\s\S]*?href="index\.html\?slow=1#gallery"/);
    }
    if (file === 'wiki.html') {
      assert.match(html, /href="forum\.html\?slow=1#room-/);
      assert.match(html, /href="project-guides\.html\?slow=1"/);
    }
    const head = await fetch(url + '?slow=1', { method: 'HEAD' });
    assert.equal(head.headers.get('etag'), large.headers.get('etag'));
    assert.equal((await fetch(url + '?slow=1', { headers: { 'if-none-match': head.headers.get('etag') } })).status, 304);
    for (const query of ['?slow=0', '?slow=other']) assert.equal((await fetch(url + query, { headers })).status, 304);
  }
  assert.equal(await (await fetch(base + 'books.html?slow=1')).text(), read('books.html'));
});

test('links inside a larger demo keep their topic, room and reading mode without forwarding visitor data', async (t) => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/`;
  const links = html => Array.from(html.matchAll(/<a\b[^>]*? href="([^"]+)"/g), match => match[1]);
  for (const file of ['forum.html', 'wiki.html']) {
    const regular = links(read(file));
    const large = links(await (await fetch(base + file + '?slow=1&invite=private')).text());
    assert.equal(large.length, regular.length);
    for (const [index, href] of regular.entries()) {
      let expected = href;
      if (href === './' || /^(?:books|community|dao|chamber|office|codes|support|project-guides|patrons|patron-[a-z]+|senate|senator-[a-z]+)\.html$/.test(href)) expected += '?slow=1';
      if (/^(forum|wiki)\.html$/.test(href)) expected += '?slow=1#larger';
      if (/^(?:forum\.html#room-|wiki\.html#field-|dao\.html#senate-)/.test(href) || ['forum.html#rooms', 'wiki.html#seats', 'community.html#proposal', 'dao.html#wallet', 'dao.html#overview', 'dao.html#treasury'].includes(href) || href.startsWith('index.html#')) expected = href.replace('#', '?slow=1#');
      if (href === 'https://malign.io/map.html') expected += '?slow=1#adults';
      if (href === 'https://malign.io/rooftop.html') expected += '?slow=1';
      if (/^https:\/\/malign\.io\/(?:heroes|hero-[a-z]+|muse-[a-z]+|music|roadmap)\.html$/.test(href)) expected += '?slow=1#view-adults';
      assert.equal(large[index], expected, file + ' → ' + href);
    }
    assert.ok(large.includes('patron-law.html?slow=1'));
    const standard = await fetch(new URL(large.find(link => link === '?slow=0'), base + file));
    assert.equal(await standard.text(), read(file), 'the adult switch restores the regular page');
  }
});

test('offline demo navigation uses only the requested reading mode, regardless of cache order', async () => {
  const origin = 'https://www.gameoflife.digital';
  const handlers = {}, entries = new Map();
  const cache = {
    put(key, value) { entries.set(key, value); },
    match(key, options) { assert.ok(!options?.ignoreSearch); return entries.get(key); },
  };
  let online = true;
  runInNewContext(read('sw.js'), {
    self: { location: { origin }, addEventListener(type, fn) { handlers[type] = fn; } },
    caches: { open: async () => cache }, URL, Response,
    fetch: async (req) => {
      if (!online) throw new Error('offline');
      return { type: 'basic', ok: true, clone: () => req.url };
    },
  });
  const visit = (path) => new Promise((resolve) => handlers.fetch({
    request: { url: origin + path, method: 'GET', mode: 'navigate' }, respondWith: resolve,
  }));
  for (const file of ['/forum.html', '/wiki.html']) {
    online = true;
    await visit(file + '?slow=1');
    online = false;
    assert.equal((await visit(file)).type, 'error');
    online = true;
    await visit(file);
    online = false;
    assert.equal(await visit(file + '?slow=0'), origin + file);
    assert.equal(await visit(file + '?slow=1&other=ignored'), origin + file + '?slow=1');
  }
});
