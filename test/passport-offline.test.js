// Pip's passport without a connection: crossroads/sw.js, the page that starts it (offline.js) and the list it keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { GAME_PAGES, HOME_PAGES, PAGES, shell, source } from '../scripts/passport-offline.mjs';
import { FLAG_NAMES } from '../crossroads/flags.js';
import { HIDDEN } from '../crossroads/passport-core.js';

const file = (name) => new URL('../crossroads/' + name, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8');
const origin = 'https://malign.io';

/** A browser's worker and Cache Storage, with malign.io behind it. `device` is shared by two versions of the worker. */
function worker({ text = read('sw.js'), device = new Map(), origin = 'https://malign.io', folder = '/', moved = false } = {}) {
  const handlers = {}, asked = [], state = { offline: false, broken: '', full: false, moved };
  let active = false;
  const context = {
    URL, Response,
    self: {
      location: { origin, pathname: folder + 'sw.js' }, addEventListener(type, act) { handlers[type] = act; },
      async skipWaiting() { active = true; }, clients: { async claim() {} },
    },
    caches: {
      async keys() { return [...device.keys()]; },
      async delete(name) { return device.delete(name); },
      async open(name) {
        if (!device.has(name)) device.set(name, new Map());
        const kept = device.get(name);
        return {
          async put(path, response) { if (state.full) throw new Error('Storage is full'); kept.set(path, response.body); },
          async match(path) { return kept.get(path); },
          async keys() { return [...kept.keys()].map((path) => ({ url: origin + path })); },
        };
      },
    },
    async fetch(request, options) {
      const url = new URL(request.url || request, origin);
      asked.push({ url: url.href, options });
      if (state.offline) throw new Error('Offline');
      // malign.io once its server forwards the passport and its neighbours to malign.me/makers/.
      if (state.moved && /^\/(?:passport|music|heroes|games|family|game-night|party)\.html$/.test(url.pathname)) return { ok: false, status: 0, type: 'opaqueredirect', redirected: false, headers: new Headers() };
      const ok = url.pathname !== state.broken;
      const response = { ok, status: ok ? 200 : 503, type: 'basic', redirected: false, headers: new Headers(), body: 'live ' + url.pathname, clone: () => response };
      return response;
    },
  };
  runInNewContext(text, context);
  const trigger = (type, event = {}) => new Promise((resolve, reject) => {
    let waits = false;
    handlers[type]({ ...event, waitUntil(work) { waits = true; work.then(resolve, reject); } });
    if (!waits) resolve(undefined);
  });
  const visit = (path, how = {}) => {
    let answer;
    handlers.fetch({ request: { url: new URL(path, origin).href, method: 'GET', headers: new Headers(), ...how }, respondWith(promise) { answer = promise; } });
    return answer;
  };
  return { device, state, asked, trigger, visit, active: () => active, kept: () => device.get([...device.keys()].at(-1)) };
}
const nextVersion = () => read('sw.js').replace(/const VERSION = '[^']+'/, "const VERSION = 'next'");

test('the worker names today’s files and carries their fingerprint', () => {
  assert.equal(read('sw.js'), source(), 'run node scripts/passport-offline.mjs');
  assert.match(read('sw.js'), /const VERSION = '[0-9a-f]{16}';/);
});

test('every page where a stamp or a hidden star is earned is in the copy, with all it loads', () => {
  const files = shell();
  // passport-badges.js needs a browser, so its table is read as text.
  const ways = read('passport-badges.js').split('export const STAMP_WAY')[1].split('\n')[0].match(/[\w-]+\.html/g);
  assert.ok(ways.length > 4);
  for (const way of ways) assert.ok(PAGES.includes(way), way);
  for (const page of HIDDEN) assert.ok(PAGES.includes(page + '.html'), page);
  for (const name of files) {
    assert.ok(existsSync(file(name)), name);
    if (!/\.(?:html|js|css)$/.test(name)) continue;
    // What is certainly loaded, found in another way than the script finds it.
    const text = read(name), loads = name.endsWith('.html') ? /<(?:script|link|img)\b[^>]*? (?:src|href)="([\w.-]+)"/g
      : name.endsWith('.css') ? /url\(["']?([\w-]+\.\w+)["']?\)/g : /^import .*?['"]\.\/([\w.-]+)['"];/gm;
    for (const [, needed] of text.matchAll(loads)) assert.ok(files.includes(needed), `${name} loads ${needed}`);
  }
  for (const name of ['christmas.css', 'passport-menu.js', 'offline.js']) assert.ok(files.includes(name), name + ' is loaded by a script');
});

test('no page for grown-ups, no answer about an age and no language is in the copy everybody gets', () => {
  assert.doesNotMatch(shell().join('\n'), /rooftop|community|age-answer|^words-|sw\.js/m);
});

test('after one visit the passport and its games open offline, with any question, # or language in the address', async () => {
  const one = worker();
  await one.trigger('install');
  await one.trigger('activate');
  assert.ok(one.active());
  one.state.offline = true;
  for (const name of ['', ...shell()]) assert.equal(await one.visit('/' + name), 'live /' + name);
  for (const path of ['/passport.html#new', '/passport.html?slow=1', '/cs/passport.html', '/ar/passport.html?slow=1#new']) assert.equal(await one.visit(path), 'live /passport.html');
  assert.equal(await one.visit('/de/'), 'live /');
});

test('a visitor who is online gets today’s page, checked with the server', async () => {
  const one = worker();
  await one.trigger('install');
  const before = [...one.kept()];
  assert.equal((await one.visit('/passport.html?slow=1')).body, 'live /passport.html');
  assert.equal(one.asked.at(-1).options.cache, 'no-cache');
  assert.deepEqual([...one.kept()], before, 'a page seen later is not mixed into the copy');
});

test('a new version replaces the whole copy, brings the languages along and leaves other caches alone', async () => {
  const first = worker();
  await first.trigger('install');
  await first.trigger('message', { data: 'cs' });
  await first.visit('/words-ar.js');
  first.device.set('another-app', new Map());
  const old = [...first.device.keys()][0];
  const second = worker({ text: nextVersion(), device: first.device });
  await second.trigger('install');
  assert.ok(first.device.has(old), 'the old copy stays until the new one takes over');
  await second.trigger('activate');
  assert.deepEqual([...first.device.keys()].sort(), ['another-app', 'pip-passport-next']);
  const kept = first.device.get('pip-passport-next');
  for (const path of ['/', '/passport.html', '/words-cs.js', '/words-ar.js']) assert.ok(kept.has(path), path);
});

test('an update that does not arrive whole leaves the old copy in use', async () => {
  for (const fault of [{ broken: '/passport.js' }, { offline: true }, { full: true }]) {
    const first = worker();
    await first.trigger('install');
    const old = [...first.device.keys()][0], second = worker({ text: nextVersion(), device: first.device });
    Object.assign(second.state, fault);
    await assert.rejects(second.trigger('install'));
    assert.equal(second.active(), false);
    assert.deepEqual([...first.device.keys()], [old], 'half a copy is not left behind');
    assert.ok(first.device.get(old).has('/passport.js'));
  }
  // A language that is gone does not hold back the update.
  const first = worker();
  await first.trigger('install');
  await first.trigger('message', { data: 'cs' });
  const second = worker({ text: nextVersion(), device: first.device });
  second.state.broken = '/words-cs.js';
  await second.trigger('install');
  assert.ok(second.active());
});

test('only a language word is taken from a page, and only for a language that exists', async () => {
  const one = worker();
  await one.trigger('install');
  const before = one.asked.length;
  for (const data of [null, 7, {}, ['cs'], '', '../passport', 'cs.js?x=', 'talk-cs']) await one.trigger('message', { data });
  assert.equal(one.asked.length, before);
  const languages = Object.keys(FLAG_NAMES).join('|');
  assert.ok(read('sw.js').includes(`^\\/(?:${languages})(?=\\/)`), 'the languages of flags.js, in the same order');
});

test('the worker only reads malign.io’s own listed files, and never touches the passport', async () => {
  const one = worker();
  await one.trigger('install');
  for (const { url, options } of one.asked) {
    assert.equal(new URL(url).origin, origin);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
  }
  for (const path of ['/age-answer.html?from=https://malign.me/', '/rooftop.html', '/community.html', '/unknown', 'https://malign.me/', 'https://gameoflife.digital/passport.html']) {
    assert.equal(one.visit(path), undefined, path);
  }
  assert.equal(one.visit('/passport.html', { method: 'POST' }), undefined);
  for (const name of ['sw.js', 'offline.js']) assert.doesNotMatch(read(name).replace("AWAY = 'https://malign.me/makers'", '').replace("PLAY_AWAY = 'https://malign.tech/games'", ''), /localStorage|indexedDB|sendBeacon|method:|body:|https?:|pip\.age|importScripts/, name);
});

test('the copy is made only for somebody who opens or has a passport, or put Pip on the home screen', () => {
  const code = read('offline.js');
  assert.match(code, /^if \(isGames\(location\.hostname, location\.pathname\) \|\| location\.pathname\.endsWith\('\/passport\.html'\) \|\| keptPassport\(\) \|\| matchMedia\('\(display-mode: standalone\)'\)\.matches\) void start\(\);$/m);
  assert.match(read('shell.js'), /if \(playRoom && readPass\(saved\('pip\.pass'\) \|\| ''\)\) \{[^}]*'offline\.js'/, 'in the games’ folder only a pilot with a passport loads it');
  assert.match(code, /detail === 'made'\) void start\(\)/);
  assert.equal(code.match(/postMessage\(/g).length, 1);
  assert.match(code, /language = document\.documentElement\.lang;[\s\S]*postMessage\(language\)/);
  assert.doesNotMatch(code, /fetch\(/);
});

test('malign.me/makers/ keeps the passport and its neighbours in its own folder, and nothing of the garden or of Mars', async () => {
  const one = worker({ origin: 'https://malign.me', folder: '/makers/' });
  await one.trigger('install');
  await one.trigger('activate');
  await one.trigger('message', { data: 'cs' });
  one.state.offline = true;
  for (const name of shell(HOME_PAGES)) assert.equal(await one.visit('/makers/' + name), 'live /makers/' + name);
  for (const path of ['/makers/passport.html#new', '/de/makers/passport.html', '/makers/passport.html?slow=1']) assert.equal(await one.visit(path), 'live /makers/passport.html');
  assert.equal(await one.visit('/makers/words-cs.js'), 'live /makers/words-cs.js');
  for (const path of ['/', '/passport.html', '/words-cs.js', '/kids-talk.html', '/makers/', '/makers/index.html', '/makers/muses.html', '/shell.js']) assert.equal(one.visit(path), undefined, path);
  assert.match(read('offline.js'), /register\('\/makers\/sw\.js', \{ scope: '\/', updateViaCache: 'none' \}\)/);
});

test('before the server forwards the passport malign.io keeps it offline, and afterwards an offline visitor is sent to its new home', async () => {
  const before = worker();
  await before.trigger('install');
  assert.ok(before.kept().has('/passport.html'));
  const after = worker({ text: nextVersion(), device: before.device, moved: true });
  await after.trigger('install');
  await after.trigger('activate');
  assert.ok(after.active(), 'a page that moved does not hold back the copy');
  assert.ok(!after.kept().has('/passport.html') && !after.kept().has('/family.html') && after.kept().has('/map.html'));
  assert.equal((await after.visit('/passport.html')).type, 'opaqueredirect', 'online the browser follows the server');
  after.state.offline = true;
  const sent = await after.visit('/passport.html#new');
  assert.equal(sent.status, 302);
  assert.equal(sent.headers.get('location'), 'https://malign.me/makers/passport.html');
  for (const [old, now] of [['games.html', ''], ['family.html', 'family.html'], ['game-night.html', 'game-night.html'], ['party.html', 'party.html']])
    assert.equal((await after.visit('/' + old)).headers.get('location'), 'https://malign.tech/games/' + now);
});

test('malign.tech/games/ keeps the full games in its own folder, and nothing of the workshop or the garden', async () => {
  const one = worker({ origin: 'https://malign.tech', folder: '/games/' });
  await one.trigger('install');
  await one.trigger('activate');
  await one.trigger('message', { data: 'cs' });
  one.state.offline = true;
  for (const name of shell(GAME_PAGES)) if (name !== 'games.html') assert.equal(await one.visit('/games/' + name), 'live /games/' + name);
  for (const path of ['/games/', '/de/games/', '/games/#view-kids']) assert.equal(await one.visit(path), 'live /games/');
  assert.equal(await one.visit('/games/words-cs.js'), 'live /games/words-cs.js');
  for (const path of ['/', '/garden/', '/shell.js', '/words-cs.js', '/teens-talk.html', '/games/passport.html', '/games/map.html']) assert.equal(one.visit(path), undefined, path);
});
