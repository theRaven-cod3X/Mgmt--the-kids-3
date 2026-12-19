import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seniorLink } from '../public/views.js';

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
          'https://raven.' + (slow ? 'seniors.' : '') + 'gameoflife.digital/' + (page === 'books' ? 'author.html' : '#community')]);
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
