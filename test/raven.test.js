// Public Raven sites. Assert the complete release on disk, including the no-script
// reading order. Neither a checkout of the vault nor a server is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HEROES, NOTE } from '../crossroads/heroes.js';
import { TRACKS, signalFor } from '../crossroads/music.js';
import { STAGES, progress } from '../crossroads/roadmap.js';
import { sites, stopFor } from '../scripts/raven/places.mjs';
import { verifyRaven, publicAssets } from '../scripts/check-raven.mjs';
import { publicPages } from '../scripts/raven.mjs';
import { RAVEN_FILES, RAVEN_PLACES } from '../scripts/lands.mjs';
import { LITTLE_GAMES } from '../crossroads/navigation.js';
import { allGames } from '../public/scene-games.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const files = dir => readdirSync(new URL('../raven/' + dir, import.meta.url)).sort();
const pages = ['author.html','index.html','roadmap.html'];
const assets = ['raven.css','index.css','roadmap.css','author.css','raven.js','orbit.svg','pip.svg','winter.svg','raven.svg'];
const pictures = RAVEN_FILES.map(([, to]) => to.replace('raven/common/', ''));
const output = publicPages();
const get = (site, file) => output.get(site.key + '/' + file);
const isGrown = site => ['seniors','adults'].includes(site.key);
const hrefs = html => Array.from(html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g), m => m[1]);

test('Raven ships six fixed public editions, each with exactly three pages and local assets', () => {
  assert.deepEqual(sites.map(s => s.host), ['raven.malign.io','raven.malign.me','raven.malign.tech','raven.malign.shop',
    'raven.gameoflife.digital','crypto.gameoflife.digital']);
  assert.deepEqual(files(''), [...sites.map(s => s.key), 'common'].sort());
  assert.deepEqual(files('common'), [...assets, ...pictures].sort());
  for (const [from, to] of RAVEN_FILES) assert.ok(readFileSync(new URL('../' + from, import.meta.url)).equals(readFileSync(new URL('../' + to, import.meta.url))), 'Run node scripts/lands.mjs for ' + to);
  assert.deepEqual([...publicAssets].sort(),files('common'));
  for (const site of sites) assert.deepEqual(files(site.key), pages);
  for (const [file, text] of output) assert.equal(read('raven/' + file), text, 'Run node scripts/raven.mjs for ' + file);
  assert.equal(output.get('common/raven.svg'),read('brand/raven/raven.svg'));
  for (const file of assets) {
    const text = read('raven/common/' + file);
    assert.doesNotMatch(text, /localStorage|sessionStorage|indexedDB|document\.cookie|serviceWorker|XMLHttpRequest|sendBeacon|WebSocket|EventSource|fetch\s*\(|postMessage|<script\b|@import|url\(\s*['"]?https?:/i, file);
    if (file.endsWith('.svg')) assert.doesNotMatch(text, /(?:href|src)="(?!#)/);
  }
  for (const site of sites) for (const page of pages) {
    const html = get(site, page);
    assert.equal(html.includes('<html lang="en" class="large">'),site.key === 'seniors');
    assert.ok(html.includes('data-edition="' + site.key + '" data-place="' + RAVEN_PLACES[site.key] + '"'));
    assert.equal((html.match(/<h1\b/g) || []).length,1);
    assert.equal((html.match(/aria-current="page"/g) || []).length,1);
    assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));
    assert.ok(html.includes('R.P.T.P 🙏❤️'));
    assert.doesNotMatch(html,/<(?:form|iframe|audio|video|embed|object|input|textarea|style)\b|autoplay|\son\w+=|\sstyle=|github\.com|obsidian|\.md\b|\.canvas\b|\.safetensors\b|\/api\//i);
    for (const [,url] of html.matchAll(/<(?:img|link|script)\b[^>]*?\b(?:href|src)="([^"]+)"/g)) assert.ok(assets.includes(url),url);
    assert.equal([...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map(m=>m[0]).join(''),'<script defer src="raven.js"></script>');
    const links = hrefs(html);
    for (const dest of ['./','author.html','roadmap.html',site.home]) assert.ok(links.includes(dest),site.key + ' ' + dest);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size,ids.length);
    for (const [,id] of html.matchAll(/aria-labelledby="([^"]+)"/g)) assert.ok(ids.includes(id),id);
    for (const link of links.filter(h => h.startsWith('#'))) assert.ok(ids.includes(link.slice(1)),link);
  }
});

test('all Raven pages offer the same five stops and the same whole menu within their edition', () => {
  for (const site of sites) {
    let first;
    for (const page of pages) {
      const html = get(site, page);
      const places = html.match(/<nav class="pip-sites [^"]+" aria-label="Pip’s places">.*?<\/nav>/g) || [];
      assert.equal(places.length, 1, site.key + '/' + page);
      const [menu] = places;
      const links = hrefs(menu.slice(0, menu.indexOf('<button')));
      const whole = hrefs(menu.slice(menu.indexOf('<button')));
      assert.equal(new Set(links).size, 5);
      assert.equal(links.length, 5);
      assert.match(menu, /<button type="button" class="pip-menu-open" popovertarget="(pip-menu(?:-large)?)">.*<div popover class="pip-menu" id="\1"/);
      for (const own of ['./', 'roadmap.html', 'author.html']) assert.ok(whole.includes(own), own);
      assert.ok(menu.includes('<a href="' + (page === 'index.html' ? './' : page) + '" aria-current="true"'), 'the whole menu marks this page');
      const same = menu.replace(' aria-current="true"', '');
      first ??= same;
      assert.equal(same, first);
      assert.equal((menu.match(/rel="noreferrer"/g) || []).length, hrefs(menu).filter(url => url.startsWith('https://')).length);
      if (isGrown(site)) {
        const slow = site.key === 'seniors' ? '?slow=1' : '';
        const reading = slow && slow + '#larger';
        assert.deepEqual(links, [
          'index.html' + slow + '#games', 'dao.html' + slow, 'dao.html' + slow + '#wallet',
          'forum.html' + reading, 'wiki.html' + reading
        ].map(path => 'https://gameoflife.digital/' + path));
        for (const game of allGames()) assert.ok(whole.includes('https://gameoflife.digital/index.html' + slow + '#game-' + game.id), game.id);
      } else {
        const allowed = site.stops.map(key => stopFor(site, key).href);
        for (const link of links) assert.ok(allowed.includes(link) && link !== site.home, link);
        assert.ok(links.includes(stopFor(site, 'music').href));
        for (const game of LITTLE_GAMES) assert.ok(whole.includes(site.view === 'teens' && game.teens || game.href), game.name);
        for (const href of allowed) assert.ok(whole.includes(href), href);
      }
    }
  }
});

test('each map completes a circle of eight different topics with eight working destinations', () => {
  for (const site of sites) {
    const html = get(site,'index.html');
    assert.equal(new Set(site.stops).size,8);
    assert.deepEqual([...html.matchAll(/class="stop" href="#([a-z]+)"/g)].map(m=>m[1]),site.stops);
    assert.deepEqual([...html.matchAll(/<article id="([^"]+)"/g)].map(m=>m[1]),site.stops);
    assert.deepEqual([...html.matchAll(/class="open" href="([^"]+)"/g)].map(m=>m[1]),site.stops.map(key=>stopFor(site,key).href));
    const shelves = html.slice(html.indexOf('<div class="shelves">'), html.indexOf('</main>'));
    assert.deepEqual(hrefs(shelves).sort(),site.stops.map(key=>stopFor(site,key).href).sort());
    assert.throws(() => stopFor(site,'constructor'));
    if (!isGrown(site)) assert.throws(() => stopFor(site,'wallets'));
    if (isGrown(site)) assert.deepEqual(site.stops,['wallets','testnet','bridge','dao','review','community','pip','guide']);
  }
});

test('every destination resolves to its own release file or an intentional presentation fragment', () => {
  const roots = {
    'malign.io': 'crossroads/index.html', 'malign.me':'playground/kids.html', 'malign.tech':'playground/teens.html',
    'shop.malign.me':'playground/ideas.html', 'shop.malign.tech':'playground/ideas.html', 'malign.shop':'playground/shop.html',
    'shop.gameoflife.digital':'shop-adults/catalogue.html', 'gameoflife.digital':'public/index.html'
  };
  for (const site of sites) for (const page of pages) {
    const html = get(site,page);
    if (!isGrown(site)) assert.doesNotMatch(html,/gameoflife\.digital|wallet|testnet|catalogue|#view-(adults|seniors)|\/forum\.html|firebase/i);
    for (const link of hrefs(html)) {
      const url = new URL(link,'https://' + site.host + '/' + page);
      assert.equal(url.protocol,'https:');
      assert.equal(url.username + url.password + url.port,'');
      const sibling = sites.find(other => url.host === other.host);
      if (sibling) {
        assert.ok(!isGrown(sibling) || isGrown(site));
        const dest = get(sibling,url.pathname.slice(1) || 'index.html');
        assert.ok(dest && !url.search,link);
        if (url.hash) assert.ok(dest.includes('id="' + url.hash.slice(1) + '"'),link);
        continue;
      }
      assert.ok(Object.hasOwn(roots,url.host),link);
      assert.equal(url.search,site.key === 'seniors' && (url.host.endsWith('gameoflife.digital') || url.host === 'malign.io' || url.pathname.startsWith('/makers/')) ? '?slow=1' : '',link);
      const root = roots[url.host];
      // malign.me/makers/ is a folder of the crossroads' files (deploy/vps-setup.sh, render_makers_pages).
      const makers = url.host === 'malign.me' && url.pathname.startsWith('/makers/');
      // malign.tech/garden/ is the garden's page in the teenagers' domain (render_garden).
      const garden = url.host === 'malign.tech' && url.pathname === '/garden/';
      const file = garden ? 'playground/kids.html' : url.pathname === '/' ? root : makers ? url.pathname.replace('/makers', 'crossroads') : root.split('/')[0] + url.pathname;
      const dest = read(file);
      if (url.hash.startsWith('#view-')) {
        assert.ok(url.host === 'malign.io' || makers, link);
        assert.equal(url.hash,'#view-' + site.view);
      } else if (file === 'public/index.html' && ['#home', '#games', '#gallery', '#leaderboard', '#howto'].includes(url.hash)) {
        // The game handles this fragment in its route table, outside the static page.
        assert.ok(isGrown(site));
        assert.match(read('public/app.js'), new RegExp('\\b' + url.hash.slice(1) + '(?:\\(\\) \\{|: )'));
      } else if (url.hash.startsWith('#game-')) {
        const id = url.hash.slice(6);
        assert.ok(isGrown(site) ? allGames().some(game => game.id === id) : LITTLE_GAMES.some(game => [game.href, game.teens].includes(link)), link);
      } else if (url.host === 'malign.io' && ['#adults', '#build'].includes(url.hash)) {
        // crossroads.js handles these: a landing for one age, and the little rocket.
        assert.ok(read('crossroads/crossroads.js').includes(url.hash === '#build' ? "'#build'" : "key: '" + url.hash.slice(1)));
      } else if (url.hash) assert.ok(dest.includes('id="' + url.hash.slice(1) + '"'),link);
      if (url.host.startsWith('shop.malign.')) assert.equal(file,'playground/ideas.html');
    }
  }
});

test('Raven follows the twelve real stages in order, even while one is blocked', () => {
  const {done, total, at, landed} = progress();
  for (const site of sites) {
    const html = get(site,'roadmap.html');
    assert.deepEqual([...html.matchAll(/href="#stage-(\d+)" data-state="([^"]+)"/g)].map(m=>m.slice(1)),STAGES.map(s=>[s.id,s.status]));
    assert.deepEqual([...html.matchAll(/<article id="stage-(\d+)"/g)].map(m=>m[1]),STAGES.map(s=>s.id));
    assert.ok(html.includes('<progress max="' + total + '" value="' + done + '"'));
    if (!landed) assert.ok(html.includes('href="#stage-' + STAGES[at-1].id + '" data-state="' + STAGES[at-1].status + '" aria-current="step"'));
    if (!isGrown(site)) assert.ok(html.includes('Pip the Bot is coming.'));
  }
});

test('the letter uses only the seven canonical dedications and both original boards of Pip’s lullaby', () => {
  const track = TRACKS.find(t=>t.name==='Pip’s lullaby');
  const {before,after} = signalFor(track);
  const boards = [before,after].map(board => {
    const bar = Array.from({length:16},()=>[]);
    board.forEach((v,i)=>{ if (v) bar[i%16].push(track.scale[7-Math.floor(i/16)]); });
    return bar.map(column=>column.reverse());
  });
  assert.equal(HEROES.length,7);
  for (const site of sites) {
    const html = get(site,'author.html'), links = hrefs(html);
    const view = (site.key === 'seniors' ? '?slow=1' : '') + (site.view ? '#view-' + site.view : '');
    assert.ok(html.includes(NOTE));
    assert.deepEqual(links.filter(h=>h.includes('/hero-')), HEROES.map(h=>'https://malign.io/hero-'+h.key+'.html'+view));
    assert.ok(links.includes('https://malign.io/music.html' + view));
    assert.ok(links.includes('https://malign.io/heroes.html' + view));
    assert.deepEqual(JSON.parse(html.match(/ data-score="([^"]+)"/)[1]), boards);
    assert.equal(Number(html.match(/ data-beat="([^"]+)"/)[1]), track.beat);
    assert.equal(html.match(/<button class="sound" hidden type="button" aria-pressed="false">/g).length,2);
  }
});

test('the operator check reports incomplete, redirected and mismatched releases without printing server details', async () => {
  const headers = { 'content-type':'text/html', 'referrer-policy':'no-referrer', 'x-content-type-options':'nosniff',
    'content-security-policy':"default-src 'none'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'" };
  const expected = get(sites[0],'index.html');
  let i = 0;
  const results = await verifyRaven(async (url, init) => {
    assert.equal(init.method,'GET');
    assert.equal(init.redirect,'manual');
    assert.equal(init.credentials,'omit');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.ok(sites.some(s => url.startsWith('https://' + s.host + '/')));
    switch (++i) {
      case 1: return new Response(expected,{headers});
      case 2: return new Response(expected,{headers});
      case 3: return new Response(expected,{headers:{...headers,'set-cookie':'unused'}});
      case 4: return new Response('untrusted response',{status:302,headers:{location:'https://example.invalid/elsewhere'}});
      case 5: return new Response(expected,{headers});
      case 6: throw Error('untrusted exception');
      case 7: return new Response('',{headers:{...headers,'content-type':'text/css'}});
      default: return new Response(null,{status:404});
    }
  });
  assert.deepEqual(results.slice(0,7).map(r=>r.result),['ok','release content differs','check privacy headers',
    'unexpected HTTP response','wrong file type','request failed','incomplete file']);
  assert.doesNotMatch(JSON.stringify(results),/untrusted|unused|elsewhere/);
  assert.equal(new Set(results.map(r=>r.url)).size,sites.length * (pages.length + publicAssets.length));
});

test('adult project stops open the right DAO section in the selected reading view', () => {
  const dao = read('public/dao.html');
  for (const [stop, section] of [['dao', 'constitution'], ['review', 'senate'], ['testnet', 'validators']]) {
    assert.ok(dao.includes('<section id="' + section + '"'));
    for (const site of sites) {
      if (!isGrown(site)) { assert.throws(() => stopFor(site, stop)); continue; }
      const view = site.key === 'seniors' ? '?slow=1' : '';
      assert.equal(stopFor(site, stop).href, 'https://gameoflife.digital/dao.html' + view + '#' + section);
    }
  }
});
