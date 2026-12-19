import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seniorLink, roadmapUrl } from '../public/views.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const bookshop = 'https://shop.gameoflife.digital/';

test('Books and Community link both ways, with a return from the adult bookshop and the right map island', () => {
  const catalogue = read('shop-adults/catalogue.html');
  for (const [page, other] of [['books', 'community'], ['community', 'books']]) {
    assert.ok(catalogue.includes(`href="https://gameoflife.digital/${page}.html"`));
    const nav = read('public/' + page + '.html').match(/<nav class="codes-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav);
    const links = [...nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)];
    for (const [tag, href] of links) {
      if (href.startsWith('https:')) assert.match(tag, /rel="noreferrer"/);
    }
    for (const origin of ['https://gameoflife.digital', 'https://www.gameoflife.digital']) {
      for (const slow of [false, true]) {
        const base = `${origin}/${page}.html?slow=${Number(slow)}&source=private#section`;
        const visible = links.filter(([tag]) => !tag.includes(slow ? 'views-regular' : 'views-large'));
        const destinations = visible.map(([, href]) => {
          const to = new URL(href, base);
          return slow ? seniorLink(to, origin) : to.href;
        });
        const query = slow ? '?slow=1' : '';
        assert.deepEqual(destinations, [origin + '/' + query, origin + '/' + other + '.html' + query,
          bookshop + query, 'https://malign.io/map.html#' + (slow ? 'seniors' : 'adults'),
          'https://raven.' + (slow ? 'seniors.' : '') + 'gameoflife.digital/' + (page === 'books' ? 'author.html' : '#community'), roadmapUrl(slow)]);
      }
    }
  }
});

test('the larger view leaves explicit shop choices, other shop paths and youth shops alone', () => {
  for (const href of [bookshop + '?slow=0', bookshop + '#books', bookshop + 'cover.png',
    'https://shop.malign.me/', 'https://shop.malign.tech/', 'https://shop.gameoflife.digital.example/']) {
    assert.equal(seniorLink(new URL(href), 'https://gameoflife.digital'), href);
  }
});

test('the game sends only a reading preference to the senior map, letter and roadmap', () => {
  const view = (href) => seniorLink(new URL(href), 'https://gameoflife.digital');
  for (const page of ['','#community','author.html#listen','roadmap.html#stage-03']) {
    assert.equal(view('https://raven.gameoflife.digital/' + page), 'https://raven.seniors.gameoflife.digital/' + page);
  }
  for (const target of ['https://raven.gameoflife.digital/guide.html','https://raven.gameoflife.digital/?slow=0',
    'https://raven.malign.tech/', 'https://raven.malign.me/', 'https://raven.gameoflife.digital.example/']) {
    assert.equal(view(target), target);
  }
  const drawer = read('public/stage.js');
  assert.match(drawer,/project\.href = \(large \? SITES\.ravenLarge : SITES\.raven\) \+ '\/'/);
  assert.match(drawer,/project\.rel = 'noreferrer'/);
});

test('Roadmap goes straight to Raven, distinct from Map, Project map, and the offline book', () => {
  assert.equal(roadmapUrl(false), 'https://raven.gameoflife.digital/roadmap.html');
  assert.equal(roadmapUrl(true), 'https://raven.seniors.gameoflife.digital/roadmap.html');
  const drawer = read('public/stage.js'), game = read('public/app.js');
  assert.match(drawer, /discover\.append\(map, books\)/);
  assert.match(drawer, /section\('Raven', \[\]\)/);
  assert.match(drawer, /const road = roadmapLink\(\)/);
  assert.match(drawer, /raven\.append\(project, road\)/);
  assert.match(drawer, /link\.href = roadmapUrl\(store\.slow\(\)\)/);
  assert.match(drawer, /link\.rel = 'noreferrer';\s+link\.textContent = t\('Roadmap'\)/);
  assert.match(game, /roadmap: 'manual'/);
  assert.match(game, /roadmap: 'road'/);
  for (const area of ['setting-links', 'guides', 'games-films']) {
    const row = game.split("class: '" + area + "'")[1].split(']),')[0];
    assert.match(row, /roadmapLink\(/, area);
  }
  assert.match(game, /roadmap\.href = roadmapUrl\(slow\)/);
});

test('both no-script demo headers and every generated patron menu have a direct roadmap link', async () => {
  for (const page of ['forum', 'wiki']) {
    const headers = [...read('public/' + page + '.html').matchAll(/<header class="demo-top views-(regular|large)">([\s\S]*?)<\/header>/g)];
    assert.equal(headers.length, 2);
    for (const [, mode, html] of headers) {
      assert.ok(html.includes('href="' + roadmapUrl(mode === 'large') + '" rel="noreferrer">Roadmap</a>'));
      assert.ok(html.includes('Pip’s map'));
      assert.equal(html.match(/aria-current="page"/g).length, 1);
    }
  }
  const { demos } = await import('../scripts/community-demo.mjs');
  const tools = ['codes.html', 'office.html'];
  const patrons = Object.keys(demos()).filter(file => file.startsWith('patron'));
  assert.ok(patrons.length > 1);
  for (const file of [...tools, ...patrons]) {
    const html = read('public/' + file);
    const nav = html.match(/<nav [^>]+>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav?.includes('href="' + roadmapUrl(false) + '" rel="noreferrer">Roadmap</a>'), file);
    assert.ok(nav?.includes('https://malign.io/map.html'), file);
  }
});

test('larger print follows the Books link through Codes and on to Raven without changing QR data', () => {
  for (const host of ['https://gameoflife.digital', 'https://www.gameoflife.digital']) {
    const book = host + '/books.html?slow=1#title';
    const to = path => seniorLink(new URL(path, book), host);
    assert.equal(to('codes.html'), host + '/codes.html?slow=1');
    assert.equal(to('codes.html?slow=0'), host + '/codes.html?slow=0');
    assert.equal(to('codes.html#sample'), host + '/codes.html#sample');
    assert.equal(to('https://malign.me/codes.html'), 'https://malign.me/codes.html');
    assert.equal(seniorLink(new URL('./', to('codes.html')), host), host + '/?slow=1');
    assert.equal(to(roadmapUrl(false)), roadmapUrl(true));
  }
});
