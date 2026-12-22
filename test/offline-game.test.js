import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { startup } from '../public/boot.js';
import { inEveryLanguage } from '../public/i18n.js';
import { SEATS } from '../public/governance.js';
import { senatorFile } from '../public/senate.js';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const origin = 'https://gameoflife.digital';

test('loading and retry are available in every language even when the main catalogue is missing', () => {
  const keys = ['Pip the Bot is coming.', 'The game could not open. Check your connection and try again.', 'Try again'];
  const words = keys.map(inEveryLanguage);
  const languages = Object.keys(inEveryLanguage('Play'));
  assert.deepEqual(Object.keys(startup).sort(), languages.sort());
  for (const language of languages) assert.deepEqual(startup[language], words.map(row => row[language]), language + ": run node scripts/boot-copy.mjs");
  assert.match(read('index.html'), /<script type="module" src="boot\.js"><\/script>/);
});

// A fresh browser with another application on the same origin. No network or browser dependency.
const previous = ['violent-night-v10', 'violet-night-v14', 'violet-night-v24', 'violet-night-v25', 'violet-night-v26', 'violet-night-v27', 'violet-night-v28', 'violet-night-v29', 'violet-night-v30', 'violet-night-v31', 'violet-night-v32', 'violet-night-v33', 'violet-night-v34', 'violet-night-v35', 'violet-night-v36', 'violet-night-v37', 'violet-night-v38', 'violet-night-v39', 'violet-night-v40', 'violet-night-v41', 'violet-night-v42', 'violet-night-v43', 'violet-night-v44', 'violet-night-v45', 'violet-night-v46', 'violet-night-v47', 'violet-night-v48', 'violet-night-v49', 'violet-night-v50', 'violet-night-v77', 'violet-night-v78', 'violet-night-v86', 'violet-night-v87', 'violet-night-v91', 'violet-night-v93', 'violet-night-v94', 'violet-night-v96'];
function worker() {
  const handlers = {}, entries = new Map(), removed = [];
  let active = false;
  const state = { offline: false, blocked: '', redirect: '', full: false };
  const cache = {
    put(key, response) {
      if (state.full) throw new Error('Storage unavailable');
      entries.set(key, response.url);
    },
    async match(key) { return entries.get(key); },
  };
  runInNewContext(read('sw.js'), {
    URL, Response,
    self: {
      location: { origin }, addEventListener(type, fn) { handlers[type] = fn; },
      async skipWaiting() { active = true; }, clients: { async claim() {} },
    },
    caches: {
      async keys() { return [...previous, state.installed, 'other-app', 'violet-night-library']; },
      async open(name) { state.installed = name; return cache; }, async delete(id) { removed.push(id); },
    },
    fetch: async request => {
      if (state.offline) throw new Error('Offline');
      const url = new URL(request.url || request, origin);
      const response = {
        type: 'basic', status: 200, ok: true, url: url.href,
        redirected: url.pathname === state.redirect,
        headers: new Headers({ 'cache-control': url.pathname === state.blocked ? 'private, no-store' : 'no-cache' }),
        clone: () => response,
      };
      return response;
    },
  });
  const trigger = type => new Promise(resolve => handlers[type]({ waitUntil: resolve }));
  const visit = (path, overrides = {}) => {
    let result;
    handlers.fetch({
      request: { url: new URL(path, origin).href, method: 'GET', ...overrides },
      respondWith(promise) { result = promise; },
    });
    return result;
  };
  return { entries, state, removed, trigger, visit, activated: () => active };
}

test('the offline installation covers the complete game module graph and stylesheet list', async () => {
  const { entries, trigger, activated, removed, state } = worker();
  await trigger('install');
  assert.ok(activated());
  for (const path of ['/', '/index.html', '/boot.js', '/app.js', '/app-bridge.js']) assert.ok(entries.has(path), path);
  for (const path of entries.keys()) {
    if (!/\.(?:html|js)$/.test(path)) continue;
    const source = read(path.slice(1));
    for (const [, file] of source.matchAll(/(?:from\s+|import\s*\(?|(?:src|href)=)['"](?:\.\/)?([\w./-]+\.(?:css|js))['"]/g)) {
      assert.ok(entries.has('/' + file), path + ' requires ' + file);
    }
  }
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(entries.has('/' + icon.src), icon.src);
  await trigger('activate');
  assert.match(state.installed, /^violet-night-v[0-9]+$/);
  assert.ok(!previous.includes(state.installed));
  assert.deepEqual(removed, previous);
});

test('all Senate pages open offline in either reading size without caching language choices', async () => {
  const { entries, trigger, visit, state } = worker();
  await trigger('install');
  await trigger('activate');
  const before = [...entries];
  const pages = ['/senate.html', ...SEATS.map(seat => '/' + senatorFile(seat.key))];
  state.offline = true;
  for (const file of pages) {
    assert.equal(await visit(file + '?lang=ar&slow=1'), origin + file);
    assert.equal(await visit(file + '?slow=0&lang=en'), origin + file);
  }
  state.offline = false;
  for (const file of pages) await visit(file + '?lang=fr&extra=sample');
  assert.deepEqual([...entries], before);
});

test('a fresh installation can open and resize either discussion at a section while offline', async () => {
  const { entries, trigger, visit, state } = worker();
  await trigger('install');
  await trigger('activate');
  state.offline = true;
  const before = [...entries];
  const pages = [['/wiki.html', '#seats'], ['/forum.html', '#room-music']];
  for (const [file, section] of pages) {
    for (const mode of ['?slow=1', '?slow=0', '']) {
      const expected = origin + file + (mode === '?slow=1' ? mode : '');
      assert.equal(await visit(file + mode + section), expected);
    }
  }

  state.offline = false;
  for (const [file, section] of pages) {
    for (const mode of ['?slow=1', '?slow=0', '', '?slow=1&extra=fixture']) {
      const path = file + mode + section;
      assert.equal((await visit(path)).url, origin + path);
    }
  }
  assert.deepEqual([...entries], before);
  const versions = pages.flatMap(([file]) => [file, file + '?slow=1']).sort();
  assert.deepEqual([...entries.keys()].filter(k => /\/(forum|wiki)\.html/.test(k)).sort(), versions);
});

test('a failed or private installation leaves the previous version active', async () => {
  for (const fault of [{ blocked: '/index.html' }, { blocked: '/wiki.html' }, { redirect: '/app.js' }, { full: true }, { offline: true }]) {
    const { state, trigger, activated, removed } = worker();
    Object.assign(state, fault);
    await assert.rejects(trigger('install'));
    assert.equal(activated(), false);
    assert.deepEqual(removed, []);
  }
});

test('only public paths are handled and no private queries or responses enter the cache', async () => {
  const { entries, state, visit } = worker();
  for (const path of ['/firebase-access.html', '/firebase-access.js', '/api/account/firebase/config', '/sso.html', '/app/return', '/app-sign-in.html', '/office.html', '/api/config',
    '/.well-known/openid-configuration', '/other.html', 'https://other.invalid/app.js']) {
    assert.equal(visit(path + '?state=fixture'), undefined, path);
  }
  for (const options of [{ method: 'POST' }, { cache: 'no-store' }, { headers: new Headers({ authorization: 'fixture' }) },
    { headers: new Headers({ range: 'bytes=0-4' }) }]) assert.equal(visit('/app.js', options), undefined);
  for (const path of ['/?invite=fixture', '/app.js?other=fixture', '/community.html?slow=1', '/forum.html?slow=1&extra=fixture']) {
    assert.equal((await visit(path)).url, origin + path);
  }
  state.blocked = '/app.js';
  state.redirect = '/index.html';
  await visit('/app.js'); await visit('/index.html');
  assert.equal(entries.size, 0);
  state.full = true;
  assert.equal((await visit('/styles.css')).status, 200);
  state.full = false;
  await visit('/');
  state.offline = true;
  assert.equal(await visit('/?slow=1'), origin + '/');
  assert.equal((await visit('/forum.html?slow=1')).type, 'error');
  assert.equal(visit('/sso.html', { mode: 'navigate' }), undefined);
});
