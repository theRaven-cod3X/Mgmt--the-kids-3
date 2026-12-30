import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { largerLink, roadmapUrl } from '../public/views.js';
import { GAMES, siteMenu } from '../scripts/site-menu.mjs';
import { allGames } from '../public/scene-games.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const bookshop = 'https://shop.gameoflife.digital/';
const project = slow => 'https://' + (slow ? 'crypto.' : 'raven.') + 'gameoflife.digital/';
const island = slow => 'https://malign.io/map.html' + (slow ? '?slow=1' : '') + '#adults';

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
          return slow ? largerLink(to, origin) : to.href;
        });
        const query = slow ? '?slow=1' : '';
        assert.deepEqual(destinations, [origin + '/' + query, origin + '/' + other + '.html' + query,
          ...(page === 'community' ? [origin + '/dao.html' + query] : []), bookshop + query, island(slow),
          ...(page === 'books' ? [project(slow) + 'author.html', project(slow)] : [project(slow) + '#community']),
          roadmapUrl(slow)]);
      }
    }
  }
});

test('the larger view leaves explicit shop choices, other shop paths and youth shops alone', () => {
  for (const href of [bookshop + '?slow=0', bookshop + '#books', bookshop + 'cover.png',
    'https://shop.malign.me/', 'https://shop.malign.tech/', 'https://shop.gameoflife.digital.example/']) {
    assert.equal(largerLink(new URL(href), 'https://gameoflife.digital'), href);
  }
});

test('the game sends only a reading preference to the large-print map, letter and roadmap', () => {
  const view = (href) => largerLink(new URL(href), 'https://gameoflife.digital');
  for (const page of ['','#community','author.html#listen','roadmap.html#stage-03']) {
    assert.equal(view('https://raven.gameoflife.digital/' + page), 'https://crypto.gameoflife.digital/' + page);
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
  assert.equal(roadmapUrl(true), 'https://crypto.gameoflife.digital/roadmap.html');
  const drawer = read('public/stage.js'), game = read('public/app.js');
  assert.match(drawer, /discover\.append\(map, books\)/);
  assert.match(drawer, /section\('Raven', \[\]\)/);
  assert.match(drawer, /const road = roadmapLink\(\)/);
  assert.match(drawer, /raven\.append\(project, road\)/);
  assert.match(drawer, /link\.href = roadmapUrl\(store\.slow\(\)\)/);
  assert.match(drawer, /link\.rel = 'noreferrer';\s+link\.textContent = t\('Roadmap'\)/);
  assert.match(game, /roadmap: 'manual'/);
  assert.match(game, /roadmap: 'road'/);
  for (const area of ['setting-links', 'home-learn', 'games-films']) {
    const source = area === 'home-learn' ? read('public/arrival.js') : game;
    const row = source.split(area === 'home-learn' ? "group('home-learn'" : "class: '" + area + "'")[1].split(/\n\s*\]\)[,;]/)[0];
    if (area === 'home-learn') {
      assert.match(source, /const road = roadmapLink\('how'\)/);
      assert.match(row, /\broad,/);
    } else assert.match(row, /roadmapLink\(/, area);
  }
  assert.match(game, /roadmap\.href = roadmapUrl\(slow\)/);
});

test('the two no-script headers keep the map island, Raven topic and roadmap in the same reading view', () => {
  for (const page of ['forum', 'wiki']) {
    const source = read('public/' + page + '.html');
    const headers = [...source.matchAll(/<header class="demo-top views-(regular|large)">([\s\S]*?)<\/header>/g)];
    assert.equal(headers.length, 2);
    assert.ok(!source.includes('href="https://malign.io/map.html"'), 'the guide side links retain the island too');
    for (const [, mode, html] of headers) {
      const slow = mode === 'large', topic = page === 'forum' ? '#community' : '#guide';
      assert.ok(html.includes('href="' + island(slow) + '" rel="noreferrer">🗺️ Pip’s map</a>'));
      const raven = html.match(/<a href="([^"]+)" rel="noreferrer"><i aria-hidden="true">[^<]+<\/i><span>Project map<\/span><\/a>/);
      assert.equal(raven?.[1], project(slow) + topic);
      assert.ok(html.includes('href="' + roadmapUrl(slow) + '" rel="noreferrer">Roadmap</a>'));
      assert.equal(html.match(/aria-current="page"/g).length, 1);
    }
  }
});

test('Codes, Office and all generated patron menus separate both maps from the roadmap in each view', async () => {
  const { demos } = await import('../scripts/community-demo.mjs');
  const generated = demos();
  const patrons = Object.keys(generated).filter(file => file.startsWith('patron'));
  assert.ok(patrons.length > 1);
  for (const file of ['codes.html', 'office.html', ...patrons]) {
    const html = read('public/' + file);
    if (file.startsWith('patron')) assert.equal(html, generated[file], file);
    assert.match(html, /href="views\.css"/, file);
    const nav = html.match(/<nav (?!class="pip-sites )[^>]+>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, file);
    const links = [...nav.matchAll(/<a\b[^>]*href="(https:[^"]+)"[^>]*>([^<]+)<\/a>/g)];
    for (const slow of [false, true]) {
      const visible = links.filter(([tag]) => !tag.includes(slow ? 'views-regular' : 'views-large'));
      for (const [tag] of visible) assert.match(tag, /rel="noreferrer"/, file);
      assert.deepEqual(visible.map(([, href, title]) => [href, title]), [
        [island(slow), file.startsWith('patron') ? '🗺️ Pip’s map' : 'Map'],
        [project(slow), 'Project map'],
        [roadmapUrl(slow), 'Roadmap'],
      ], file);
    }
  }
});

test('larger print follows the Books link through Codes and on to Raven without changing QR data', () => {
  for (const host of ['https://gameoflife.digital', 'https://www.gameoflife.digital']) {
    const book = host + '/books.html?slow=1#title';
    const to = path => largerLink(new URL(path, book), host);
    assert.equal(to('codes.html'), host + '/codes.html?slow=1');
    assert.equal(to('codes.html?slow=0'), host + '/codes.html?slow=0');
    assert.equal(to('codes.html#sample'), host + '/codes.html#sample');
    assert.equal(to('https://malign.me/codes.html'), 'https://malign.me/codes.html');
    assert.equal(largerLink(new URL('./', to('codes.html')), host), host + '/?slow=1');
    assert.equal(to(roadmapUrl(false)), roadmapUrl(true));
  }
});

test('Books offers the reading shortcut once ready, separately from the adult wallet choice', () => {
  const page = read('public/books.html'), code = read('public/books.js');
  const header = page.match(/<header[^>]*>([\s\S]*?)<\/header>/)?.[1];
  assert.match(header, /id="read-action" hidden><a [^>]*href="#read">Read with an access code<\/a>/);
  assert.ok(header.indexOf('#read') < header.indexOf('without a wallet'), 'offer reading before the longer explanation');
  assert.match(page, /id="book-list" tabindex="-1"/);
  assert.match(code, /append\(readCard\(\)\);\s*\$\('read-action'\)\.hidden = false/);
  const form = code.slice(code.indexOf('function readCard()'), code.indexOf('append(readCard())'));
  assert.match(form, /el\('form', .*id: 'read'.*'aria-labelledby': 'read-title'/);
  assert.match(form, /href: '#book-list'/);
  assert.match(form, /'submit', async \(event\) => \{\s*event\.preventDefault\(\)/);
  assert.match(form, /'\/api\/books\/read', \{.*method: 'POST'/);
  assert.doesNotMatch(form, /ethereum|[Ss]torage|location\.|name: |nftCard/);
});

test('five public shortcuts and the whole menu stay in order and retain only the selected reading view', () => {
  const host = 'https://gameoflife.digital';
  for (const [file, page, stop] of [
    ['dao', 'dao', 'dao'], ['office', 'office', 'wallets'], ['community', 'community', 'community'], ['codes', 'community', 'community'],
    ['project-guides', 'guides', 'guide'], ['books', 'books', 'guide'], ['support', 'community', 'community'], ['forum', 'forum', 'community'], ['wiki', 'wiki', 'guide'],
  ]) {
    const html = read('public/' + file + '.html');
    for (const slow of [false, true]) {
      const printed = slow && (page === 'forum' || page === 'wiki');
      const menu = siteMenu(page, printed, file + '.html');
      assert.ok(html.includes(menu), file);
      const query = slow ? '?slow=1' : '';
      const origin = host + '/' + file + '.html' + query;
      const anchors = [...menu.matchAll(/<a href="([^"]+)"([^>]*)>/g)];
      const button = menu.slice(0, menu.indexOf('<button')).match(/<a /g).length;
      const all = anchors.map(([, href, attrs]) => {
        const to = new URL(href, origin);
        if (to.origin !== host) assert.match(attrs, /rel="noreferrer"/);
        return slow && !printed ? largerLink(to, host) : to.href;
      });
      const urls = all.slice(0, button), dao = host + '/dao.html' + query;
      assert.deepEqual(urls, [
        host + '/index.html' + query + '#games', dao + (page === 'dao' ? '#overview' : ''), dao + '#wallet',
        ...['forum', 'wiki'].map(name => host + '/' + name + '.html' + query + (slow ? '#larger' : '')),
      ], origin);
      const whole = all.slice(button);
      for (const [id] of GAMES) assert.ok(whole.includes(host + '/index.html' + query + '#game-' + id), id);
      for (const name of ['chamber', 'senate', 'patrons', 'office', 'community', 'books', 'codes', 'project-guides', 'support']) {
        assert.ok(whole.includes(host + '/' + name + '.html' + query), name);
      }
      assert.ok(whole.includes(project(slow) + '#' + stop) && whole.includes(project(slow) + 'author.html') && whole.includes(roadmapUrl(slow)));
      // The muses are for every age, though they live on malign.me. No other page of a young site is in this menu.
      assert.ok(!whole.some(url => /malign\.(?:me|tech|shop)/.test(url) && !url.startsWith('https://malign.me/makers/muses.html')));
    }
  }
  assert.deepEqual(GAMES, allGames().map(game => [game.id, game.title]), 'the menu lists the games of the shelf');
  const dao = read('public/dao.html');
  for (const id of ['overview', 'wallet', 'treasury']) assert.ok(dao.includes('id="' + id + '"'));
});
