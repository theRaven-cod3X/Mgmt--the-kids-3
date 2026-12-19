import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { startup } from '../public/boot.js';
import { inEveryLanguage } from '../public/i18n.js';
import { readInvitation } from '../public/invite-code.js';
import { qrSvg } from '../public/qr.js';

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
      async keys() { return ['violent-night-v10', 'violet-night-v14', 'violet-night-v15', 'violet-night-v16', 'violet-night-v17', 'violet-night-v18', 'violet-night-v19', 'violet-night-v20', 'violet-night-v21', 'violet-night-v22', 'violet-night-v23', 'violet-night-v24', 'violet-night-v25', 'violet-night-v26', 'violet-night-v27', 'violet-night-v28', 'violet-night-v29', 'violet-night-v30', 'other-app', 'violet-night-library']; },
      async open() { return cache; }, async delete(id) { removed.push(id); },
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
  const { entries, trigger, activated, removed } = worker();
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
  assert.deepEqual(removed, ['violent-night-v10', 'violet-night-v14', 'violet-night-v15', 'violet-night-v16', 'violet-night-v17', 'violet-night-v18', 'violet-night-v19', 'violet-night-v20', 'violet-night-v21', 'violet-night-v22', 'violet-night-v23', 'violet-night-v24', 'violet-night-v25', 'violet-night-v26', 'violet-night-v27', 'violet-night-v28', 'violet-night-v29']);
});

test('a failed or private installation leaves the previous version active', async () => {
  for (const fault of [{ blocked: '/index.html' }, { redirect: '/app.js' }, { full: true }, { offline: true }]) {
    const { state, trigger, activated, removed } = worker();
    Object.assign(state, fault);
    await assert.rejects(trigger('install'));
    assert.equal(activated(), false);
    assert.deepEqual(removed, []);
  }
});

test('the offline sheet contains six local invitations and no client scripts', () => {
  const sheet = read('invite-cards.html');
  assert.doesNotMatch(sheet, /<(?:script|iframe|style)\b|\s(?:on\w+|style)=/i);
  const cards = Array.from(sheet.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g), match => match[1]);
  assert.equal(cards.length, 6);
  const destinations = cards.map(card => {
    const code = card.match(/<code[^>]*>([^<]+)<\/code>/)?.[1];
    const invitation = readInvitation(code);
    assert.equal(invitation?.kind, 'offline');
    const pixels = qrSvg(code, {level:'Q'}).match(/<path d="[^"]+"/)?.[0];
    assert.ok(card.includes(pixels), 'QR and printed code disagree');
    return invitation.board.game;
  });
  assert.deepEqual(destinations, ['falling', 'beat', 'mail', 'comet', 'seed', 'pip']);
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
