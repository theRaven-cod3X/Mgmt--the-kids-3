// The Android app signs in through the phone's browser (server/app-link.js, public/app-bridge.js, public/app-sign-in.js):
// a one-time code for a signed-in player, bound to the app's PKCE challenge, traded once for a session of the app's own.
// And the files that make Android open the app for its link: assetlinks.json and the app's own settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { APP_ID, CODE_MS, RETURN_PATH, fingerprintsFrom, intentLink, s256 } from '../server/app-link.js';
import { SHAPES } from '../public/api.js';
import { SITE_URL } from '../public/config.js';
import { challengeOf, readReturn, signInPage } from '../public/app-bridge.js';
import { MARK, intentFilter, linksOf, withAppLinks } from '../scripts/android-app-links.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
const FINGERPRINT = 'ab'.repeat(32), OTHER = Array(32).fill('0F').join(':');

async function start(options = {}) {
  let clock = Date.parse('2026-12-15T12:00:00Z');
  const server = createServer({ store: createSqliteStore({ dbPath: ':memory:' }), pipWriter: null, pipChat: null, accountSecret: 'a'.repeat(64), requireAccount: true,
    officeDomain: 'gameoflife.digital', now: () => new Date(clock), ...options });
  await new Promise((resolve) => server.listen(0, resolve));
  const root = `http://localhost:${server.address().port}`;
  const call = async (method, p, body, session) => {
    const r = await fetch(root + '/api' + p, { method, headers: session ? { authorization: `Bearer ${session}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  return { root, call, later: (ms) => { clock += ms; }, close: () => new Promise((resolve) => server.close(resolve)) };
}
/** A player signed in in the browser, with a name and a password. */
const signedIn = async (t, name = 'Kind.Owl') => (await t.call('POST', '/account/password', { name, password: 'a long secret 42', create: true })).body;
const pkce = () => { const verifier = randomBytes(32).toString('base64url'); return { verifier, challenge: s256(verifier) }; };

test('a code goes only to a signed-in player, and only for a challenge from the app', async () => {
  const t = await start();
  try {
    const { challenge } = pkce();
    assert.equal((await t.call('POST', '/app/handoff', { challenge })).status, 401);
    assert.equal((await t.call('POST', '/app/handoff', { challenge }, 'x'.repeat(43))).status, 401);
    const me = await signedIn(t);
    for (const bad of [undefined, '', 'short', 'x'.repeat(44), 'a+b/'.repeat(11), 42]) assert.equal((await t.call('POST', '/app/handoff', { challenge: bad }, me.session)).status, 400, String(bad));
    const r = await t.call('POST', '/app/handoff', { challenge }, me.session);
    assert.equal(r.status, 201);
    assert.ok(SHAPES.appCode(r.body));
    assert.match(r.body.code, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Date.parse(r.body.expiresAt) - Date.parse('2026-12-15T12:00:00Z'), CODE_MS);
  } finally { await t.close(); }
});

test('the code and the verifier make a session of the app\'s own, once', async () => {
  const t = await start();
  try {
    const me = await signedIn(t), { verifier, challenge } = pkce();
    const { code } = (await t.call('POST', '/app/handoff', { challenge }, me.session)).body;
    const app = await t.call('POST', '/app/redeem', { code, verifier });
    assert.equal(app.status, 200);
    assert.ok(SHAPES.signIn(app.body), 'the same shape as every other sign-in');
    assert.equal(app.body.userId, me.userId);
    assert.equal(app.body.tag, me.tag);
    assert.equal(app.body.method, 'password');
    assert.notEqual(app.body.session, me.session, 'a session of its own');
    assert.equal((await t.call('GET', '/account', undefined, app.body.session)).status, 200);
    // The browser signs out; the app stays signed in.
    assert.equal((await t.call('DELETE', '/session', undefined, me.session)).status, 204);
    assert.equal((await t.call('GET', '/account', undefined, app.body.session)).status, 200);
    assert.equal((await t.call('POST', '/app/redeem', { code, verifier })).status, 400, 'used once');
  } finally { await t.close(); }
});

test('a wrong verifier is refused and uses the code up; a code runs out after two minutes', async () => {
  const t = await start();
  try {
    const me = await signedIn(t), { verifier, challenge } = pkce();
    const first = (await t.call('POST', '/app/handoff', { challenge }, me.session)).body.code;
    assert.equal((await t.call('POST', '/app/redeem', { code: first, verifier: pkce().verifier })).status, 400);
    assert.equal((await t.call('POST', '/app/redeem', { code: first, verifier })).status, 400, 'one try, right or wrong');
    assert.equal((await t.call('POST', '/app/redeem', { code: first, verifier: challenge })).status, 400, 'the challenge itself is no verifier');
    for (const body of [{}, { code: first }, { verifier }, { code: 'x', verifier }, { code: first, verifier: 'short' }]) assert.equal((await t.call('POST', '/app/redeem', body)).status, 400);
    const second = (await t.call('POST', '/app/handoff', { challenge }, me.session)).body.code;
    t.later(CODE_MS + 1);
    assert.equal((await t.call('POST', '/app/redeem', { code: second, verifier })).status, 400, 'ran out');
    const third = (await t.call('POST', '/app/handoff', { challenge }, me.session)).body.code;
    t.later(CODE_MS - 1000);
    assert.equal((await t.call('POST', '/app/redeem', { code: third, verifier })).status, 200, 'still good just before');
    // An account erased meanwhile gets nothing.
    const fourth = (await t.call('POST', '/app/handoff', { challenge }, me.session)).body.code;
    assert.equal((await t.call('DELETE', '/account', undefined, me.session)).status, 200);
    assert.equal((await t.call('POST', '/app/redeem', { code: fourth, verifier })).status, 400);
  } finally { await t.close(); }
});

test('the app calls the API from its own origin; asking too often is refused', async () => {
  const t = await start();
  try {
    const pre = await fetch(`${t.root}/api/app/redeem`, { method: 'OPTIONS', headers: { origin: 'http://tauri.localhost', 'access-control-request-method': 'POST' } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'http://tauri.localhost');
    const statuses = [];
    for (let i = 0; i < 32; i++) statuses.push((await t.call('POST', '/app/redeem', { code: 'x', verifier: 'y' })).status);
    assert.ok(statuses.includes(429), 'the usual limit for changes');
  } finally { await t.close(); }
});

test('assetlinks.json comes from ANDROID_CERT_SHA256, and is not there without it', async () => {
  assert.deepEqual(fingerprintsFrom(` ${FINGERPRINT}, ${OTHER.toLowerCase()},nonsense,${FINGERPRINT}`), [Array(32).fill('AB').join(':'), OTHER]);
  assert.deepEqual(fingerprintsFrom(undefined), []);
  const before = process.env.ANDROID_CERT_SHA256;
  try {
    process.env.ANDROID_CERT_SHA256 = `${FINGERPRINT},${OTHER}`;
    const t = await start();
    try {
      const r = await fetch(`${t.root}/.well-known/assetlinks.json`);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('content-type'), 'application/json');
      assert.deepEqual(await r.json(), [{ relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: 'digital.gameoflife.violentnight', sha256_cert_fingerprints: [Array(32).fill('AB').join(':'), OTHER] } }]);
    } finally { await t.close(); }
    for (const value of ['', 'not a fingerprint']) {
      process.env.ANDROID_CERT_SHA256 = value;
      const u = await start();
      try { assert.equal((await fetch(`${u.root}/.well-known/assetlinks.json`)).status, 404, JSON.stringify(value)); } finally { await u.close(); }
    }
    delete process.env.ANDROID_CERT_SHA256;
    const w = await start();
    try { assert.equal((await fetch(`${w.root}/.well-known/assetlinks.json`)).status, 404, 'unset'); } finally { await w.close(); }
  } finally { if (before === undefined) delete process.env.ANDROID_CERT_SHA256; else process.env.ANDROID_CERT_SHA256 = before; }
});

test('/app/return, opened in a browser, offers to open the app', async () => {
  const t = await start();
  try {
    const code = randomBytes(32).toString('base64url'), state = randomBytes(16).toString('base64url');
    const r = await fetch(`${t.root}${RETURN_PATH}?code=${code}&state=${state}`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /^text\/html/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
    const html = await r.text();
    assert.ok(html.includes(`href="intent://gameoflife.digital${RETURN_PATH}?code=${code}&#38;state=${state}#Intent;scheme=https;package=${APP_ID};S.browser_fallback_url=`));
    assert.equal(intentLink('h.example', 'a=1', 'https://x.example/?b=2'), `intent://h.example${RETURN_PATH}?a=1#Intent;scheme=https;package=${APP_ID};S.browser_fallback_url=https%3A%2F%2Fx.example%2F%3Fb%3D2;end`);
    assert.doesNotMatch(html, /<script/);
    const odd = await (await fetch(`${t.root}${RETURN_PATH}?code=%22%3E%3Cscript%3E&state=${state}`)).text();
    assert.doesNotMatch(odd, /intent:|<script/, 'nothing odd is written into the page');
    assert.match(odd, /belongs to the Silent Night X app/);
    assert.match(await (await fetch(`${t.root}${RETURN_PATH}?error=cancelled&state=${state}`)).text(), /cancelled/);
  } finally { await t.close(); }
});

test('the app side: its challenge, its sign-in page, and only its own link back', async () => {
  const verifier = randomBytes(32).toString('base64url');
  assert.equal(await challengeOf(verifier), createHash('sha256').update(verifier).digest('base64url'));
  const state = randomBytes(16).toString('base64url'), code = randomBytes(32).toString('base64url');
  const page = new URL(signInPage(state, await challengeOf(verifier), 'possibly-human.1765800000000.' + 'm'.repeat(43)));
  assert.equal(page.origin + page.pathname, SITE_URL + '/app-sign-in.html');
  assert.equal(page.searchParams.get('state'), state);
  assert.equal(page.searchParams.get('verifier'), null, 'the verifier never leaves the app');
  assert.deepEqual(readReturn(`${SITE_URL}/app/return?code=${code}&state=${state}`, state), { code });
  assert.deepEqual(readReturn(`${SITE_URL}/app/return?error=cancelled&state=${state}`, state), { cancelled: true });
  for (const link of [`${SITE_URL}/app/return?code=${code}&state=${state}x`, `https://evil.example/app/return?code=${code}&state=${state}`,
    `${SITE_URL}/app/returned?code=${code}&state=${state}`, `${SITE_URL}/app/return?code=${code}`, 'not a link']) assert.equal(readReturn(link, state), null, link);
  // A whole sign-in as the app makes it, against the server.
  const t = await start();
  try {
    const me = await signedIn(t, 'Brave.Fox');
    const { code: real } = (await t.call('POST', '/app/handoff', { challenge: await challengeOf(verifier) }, me.session)).body;
    const back = readReturn(`${SITE_URL}/app/return?code=${real}&state=${state}`, state);
    assert.ok(back && 'code' in back);
    assert.equal((await t.call('POST', '/app/redeem', { code: back.code, verifier })).body.userId, me.userId);
  } finally { await t.close(); }
});

test('the Android app opens for its link and nothing else: settings, permissions and the manifest', () => {
  const conf = JSON.parse(read('src-tauri/tauri.conf.json')), host = new URL(SITE_URL).host;
  assert.equal(conf.identifier, APP_ID);
  assert.equal(conf.productName, 'Silent Night X');
  assert.equal(conf.build.frontendDist, '../public', 'ship the game with the app for offline play');
  assert.equal(conf.app.withGlobalTauri, true, 'the browser handoff needs the two Tauri plugins');
  assert.deepEqual(linksOf(conf), [{ scheme: ['https'], host, pathPrefix: [RETURN_PATH], appLink: true }], 'the same host as the game');
  const csp = conf.app.security.csp;
  assert.ok(csp.includes(`connect-src 'self' ipc: http://ipc.localhost ${SITE_URL};`));
  assert.doesNotMatch(csp, /accounts\.google\.com/, 'Google sign-in happens in the browser now, not in the app');
  assert.deepEqual(JSON.parse(read('src-tauri/capabilities/default.json')).permissions, ['core:default', 'opener:allow-open-url', 'opener:allow-default-urls', 'deep-link:default']);
  assert.match(read('src-tauri/Cargo.toml'), /^tauri-plugin-deep-link = "2"$/m);
  assert.match(read('src-tauri/src/lib.rs'), /\.plugin\(tauri_plugin_deep_link::init\(\)\)/);
  const manifest = '<manifest>\n    <application>\n        <activity android:name=".MainActivity">\n            <intent-filter>\n            </intent-filter>\n        </activity>\n    </application>\n</manifest>\n';
  const once = withAppLinks(manifest, linksOf(conf));
  assert.equal(withAppLinks(once, linksOf(conf)), once, 'written once');
  assert.equal(once.split(MARK).length, 3);
  assert.ok(once.indexOf(intentFilter(linksOf(conf)[0]).split('\n')[0]) < once.indexOf('</activity>'));
  for (const line of ['android:autoVerify="true"', '<data android:scheme="https" />', `<data android:host="${host}" />`, `<data android:pathPrefix="${RETURN_PATH}" />`, 'android.intent.category.BROWSABLE']) assert.ok(once.includes(line), line);
  assert.equal(withAppLinks(manifest, []), manifest);
});

test('the browser page: no inline script, the house buttons, the sign-in ways a phone has', () => {
  const html = read('public/app-sign-in.html'), js = read('public/app-sign-in.js');
  assert.doesNotMatch(html.replace(/<script type="module" src="app-sign-in\.js"><\/script>/, ''), /<script/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(js, /api\.signInWithGoogle/);
  assert.match(js, /api\.signInWithPassword/);
  assert.match(js, /api\.appHandoff/);
  assert.doesNotMatch(js, /ethereum|MetaMask\(/, 'no wallet sign-in on a phone page');
  assert.match(js, /class: 'btn go big'/);
  assert.match(js, /class: 'btn clay'/);
  assert.match(js, /api\.signOut\(r\.session\)/, 'the session made here ends here');
});
