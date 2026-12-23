// One account everywhere: MetaMask and a name with a password next to Google, and the game as the forum's and the
// wiki's sign-in (OpenID Connect). No outside service is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, createPublicKey, generateKeyPairSync, randomBytes, scryptSync, verify } from 'node:crypto';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { addressOf, personalHash, publicKeyFor, signHash } from '../server/eth.js';
import { clientsFrom } from '../server/oidc.js';
import { createOffice } from '../server/office.js';
import { retryForumErasures, FORUM_ERASE_DAYS } from '../server/forum-erase.js';
import { hashSecret, secretMatches, hashIsOld, nameKey, newRecoveryCode, SCRYPT } from '../server/sign-in.js';
import { SHAPES } from '../public/api.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const FORUM = { id: 'forum', secret: 'f'.repeat(40), name: 'The forum', redirects: ['https://forum.gameoflife.digital/auth/oidc/callback'] };
const WIKI = { id: 'wiki', secret: 'w'.repeat(40), name: 'The wiki', redirects: ['https://wiki.gameoflife.digital/index.php/Special:PluggableAuthLogin'] };

async function start(options = {}) {
  const server = createServer({ store: createSqliteStore({ dbPath: ':memory:' }), pipWriter: null, pipChat: null, accountSecret: 'a'.repeat(64), requireAccount: true, officeDomain: 'gameoflife.digital',
    oidc: { issuer: 'https://gameoflife.digital', clients: [FORUM, WIKI], privateKeyPem: PEM }, ...options });
  await new Promise((resolve) => server.listen(0, resolve));
  const root = `http://localhost:${server.address().port}`, base = `${root}/api`;
  const call = async (method, p, body, session) => {
    const r = await fetch(base + p, { method, headers: session ? { authorization: `Bearer ${session}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  return { server, root, base, call, close: () => new Promise((resolve) => server.close(resolve)) };
}

test('scrypt for passwords and recovery codes; sign-in names are private and compared kindly', async () => {
  const stored = await hashSecret('correct horse battery');
  assert.match(stored, /^scrypt\$16384\$8\$5\$/, 'N = 2^14, r = 8, p = 5: a minimum setting in the OWASP Password Storage Cheat Sheet');
  assert.deepEqual({ ...SCRYPT }, { N: 16384, r: 8, p: 5 });
  assert.ok(!hashIsOld(stored));
  assert.ok(await secretMatches('correct horse battery', stored));
  assert.ok(!(await secretMatches('correct horse batterY', stored)));
  assert.equal(nameKey('Kind.Owl'), 'kind.owl');
  assert.equal(nameKey('Žába_7'), 'žába_7');
  for (const bad of ['ab', '.owl', 'owl.', 'a b c', 'x'.repeat(33), 42]) assert.equal(nameKey(bad), null, String(bad));
  assert.match(newRecoveryCode(), /^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
});

test('MetaMask: sign once, one account; the address itself is not kept', async () => {
  const t = await start();
  try {
    const key = randomBytes(32), address = addressOf(publicKeyFor(key));
    const signIn = async () => {
      const c = (await t.call('POST', '/account/wallet/challenge', { address })).body;
      assert.match(c.message, /^gameoflife\.digital wants you to sign in with your Ethereum account:/);
      return t.call('POST', '/account/wallet', { nonce: c.nonce, signature: '0x' + signHash(personalHash(c.message), key).toString('hex') });
    };
    const first = await signIn();
    assert.equal(first.status, 201);
    assert.ok(SHAPES.signIn(first.body));
    const again = await signIn();
    assert.equal(again.status, 200);
    assert.equal(again.body.userId, first.body.userId, 'the same wallet is the same player');
    const other = await t.call('POST', '/account/wallet/challenge', { address });
    assert.equal((await t.call('POST', '/account/wallet', { nonce: other.body.nonce, signature: '0x' + signHash(personalHash('something else'), key).toString('hex') })).status, 403);
    assert.equal((await t.call('POST', '/account/wallet/challenge', { address: 'nope' })).status, 400);
    const me = await t.call('GET', '/account', undefined, first.body.session);
    assert.equal(me.body.mfa, 'metamask');
    assert.ok(!JSON.stringify(me.body).toLowerCase().includes(address.slice(2).toLowerCase()));
  } finally { await t.close(); }
});

test('a name whose account could not be made is free again: no password is left behind', async () => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const saveAccount = store.saveAccount.bind(store);
  let down = true;
  store.saveAccount = async (a) => { if (down) throw new Error('storage is down'); return saveAccount(a); };
  const t = await start({ store });
  try {
    assert.equal((await t.call('POST', '/account/password', { name: 'Brave.Fox', password: 'a long secret 42', create: true })).status, 500);
    down = false;
    const made = await t.call('POST', '/account/password', { name: 'Brave.Fox', password: 'a different secret', create: true });
    assert.equal(made.status, 201, 'the name was not left taken');
  } finally { await t.close(); }
});

test('a name and a password: make it, sign in, wrong tries wait, the recovery code is the only way back', async () => {
  const t = await start();
  try {
    const made = await t.call('POST', '/account/password', { name: 'Kind.Owl', password: 'a long secret 42', create: true });
    assert.equal(made.status, 201);
    assert.ok(SHAPES.signIn(made.body));
    const code = made.body.recoveryCode;
    assert.match(code, /^[A-Z2-9-]{23}$/);
    assert.equal((await t.call('POST', '/account/password', { name: 'kind.owl', password: 'another long one', create: true })).body.reason, 'taken', 'names are compared in lower case');
    assert.equal((await t.call('POST', '/account/password', { name: 'Kind.Owl', password: 'short', create: true })).body.reason, 'password');
    const back = await t.call('POST', '/account/password', { name: 'KIND.OWL', password: 'a long secret 42' });
    assert.equal(back.status, 200);
    assert.equal(back.body.userId, made.body.userId);
    assert.equal(back.body.recoveryCode, undefined, 'the code is shown only when it is made');
    for (let i = 0; i < 10; i++) assert.equal((await t.call('POST', '/account/password', { name: 'Kind.Owl', password: 'not the password' })).status, 401);
    assert.equal((await t.call('POST', '/account/password', { name: 'Kind.Owl', password: 'a long secret 42' })).body.reason, 'wait', 'ten wrong tries: the name waits');
    // The recovery code sets a new password, and a new code comes with it.
    const t2 = await start();
    try {
      const m2 = await t2.call('POST', '/account/password', { name: 'Brave.Fox', password: 'first secret here', create: true });
      const r = await t2.call('POST', '/account/password/recover', { name: 'Brave.Fox', recoveryCode: m2.body.recoveryCode.toLowerCase(), password: 'second secret here' });
      assert.equal(r.status, 200);
      assert.notEqual(r.body.recoveryCode, m2.body.recoveryCode);
      assert.equal((await t2.call('GET', '/account', undefined, m2.body.session)).status, 401, 'a recovery signs out whoever was signed in before');
      assert.equal((await t2.call('POST', '/account/password/recover', { name: 'Brave.Fox', recoveryCode: m2.body.recoveryCode, password: 'third secret here' })).status, 401, 'an old code is spent');
      assert.equal((await t2.call('POST', '/account/password', { name: 'Brave.Fox', password: 'second secret here' })).status, 200);
      assert.equal((await t2.call('PUT', '/account/password', { password: 'fourth secret here' }, r.body.session)).status, 403, 'a session alone cannot change the password');
      assert.equal((await t2.call('PUT', '/account/password', { password: 'fourth secret here', current: 'not it at all' }, r.body.session)).status, 403);
      const other = (await t2.call('POST', '/account/password', { name: 'Brave.Fox', password: 'second secret here' })).body.session;
      const changed = await t2.call('PUT', '/account/password', { password: 'fourth secret here', current: 'second secret here' }, r.body.session);
      assert.match(changed.body.recoveryCode, /^[A-Z2-9-]{23}$/);
      assert.equal((await t2.call('GET', '/account', undefined, other)).status, 401, 'a change signs out every other session');
      assert.notEqual((await t2.call('GET', '/account', undefined, r.body.session)).status, 401, 'but not the one that changed it');
      assert.equal((await t2.call('POST', '/account/password', { name: 'Brave.Fox', password: 'fourth secret here' })).status, 200);
      // Erasing the account erases the name and password too: the name is free again.
      assert.equal((await t2.call('DELETE', '/account', undefined, r.body.session)).status, 200);
      assert.equal((await t2.call('POST', '/account/password', { name: 'Brave.Fox', password: 'fourth secret here' })).status, 401);
      assert.equal((await t2.call('POST', '/account/password', { name: 'Brave.Fox', password: 'a brand new one', create: true })).status, 201);
    } finally { await t2.close(); }
  } finally { await t.close(); }
});

test('the forum and the wiki sign in through the game: a code, a signed ID token, a different number for each site', async () => {
  assert.deepEqual(clientsFrom(JSON.stringify([FORUM, { id: 'short', secret: 'x', redirects: ['https://a/'] }, { id: 'plain', secret: 'y'.repeat(40), redirects: ['http://a/'] }])).map((c) => c.id), ['forum']);
  const t = await start();
  try {
    const d = await (await fetch(`${t.root}/.well-known/openid-configuration`)).json();
    assert.equal(d.issuer, 'https://gameoflife.digital');
    assert.equal(d.authorization_endpoint, 'https://gameoflife.digital/sso.html');
    const jwks = await (await fetch(`${t.base}/oidc/jwks`)).json();
    assert.equal((await t.call('GET', `/oidc/client?client_id=forum&redirect_uri=${encodeURIComponent('https://evil.example/cb')}`)).status, 400, 'only its own return address');
    assert.equal((await t.call('GET', `/oidc/client?client_id=forum&redirect_uri=${encodeURIComponent(FORUM.redirects[0])}`)).body.host, 'forum.gameoflife.digital');
    const player = (await t.call('POST', '/account/password', { name: 'Kind.Owl', password: 'a long secret 42', create: true })).body;
    const ask = (client, extra = {}) => ({ client_id: client.id, redirect_uri: client.redirects[0], response_type: 'code', scope: 'openid profile email', state: 's1', nonce: 'n1', ...extra });
    for (const route of ['/oidc/preview', '/oidc/authorize']) {
      assert.equal((await t.call('POST', route, ask(FORUM))).status, 401, 'signed in to the game first');
      assert.equal((await t.call('POST', route, ask(FORUM, { redirect_uri: WIKI.redirects[0] }), player.session)).status, 400);
      for (const age of [{ adult: false }, { ageGroup: '16-17' }, { under16: true, parentalConsent: true }]) {
        assert.equal((await t.call('POST', route, ask(FORUM, age), player.session)).status, 403);
      }
    }
    const preview = (await t.call('POST', '/oidc/preview', ask(FORUM, { adult: true }), player.session)).body;
    assert.deepEqual(Object.keys(preview), ['alias'], 'preview offers no authorization, contact or membership information');
    assert.match(preview.alias, /^Forum[0-9a-f]{15}$/);
    const verifier = randomBytes(32).toString('base64url'), challenge = createHash('sha256').update(verifier).digest('base64url');
    assert.equal((await t.call('POST', '/oidc/authorize', ask(FORUM, { ageGroup: '16-17' }), player.session)).status, 403);
    for (const change of [{ code_challenge: challenge }, { code_challenge_method: 'S256' },
      { code_challenge: challenge, code_challenge_method: 'plain' }, { code_challenge: challenge + '0', code_challenge_method: 'S256' }]) {
      assert.equal((await t.call('POST', '/oidc/authorize', ask(FORUM, change), player.session)).status, 400);
    }
    const a = await t.call('POST', '/oidc/authorize', ask(FORUM, { code_challenge: challenge, code_challenge_method: 'S256' }), player.session);
    const back = new URL(a.body.redirect);
    assert.equal(back.origin + back.pathname, FORUM.redirects[0]);
    assert.equal(back.searchParams.get('state'), 's1');
    const code = back.searchParams.get('code');
    const token = (form, auth) => fetch(`${t.base}/oidc/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...(auth ? { authorization: auth } : {}) }, body: new URLSearchParams(form) });
    const basic = (c) => 'Basic ' + Buffer.from(`${c.id}:${c.secret}`).toString('base64');
    assert.equal((await token({ grant_type: 'authorization_code', code, redirect_uri: FORUM.redirects[0], code_verifier: 'wrong'.repeat(10) }, basic(FORUM))).status, 400, 'PKCE: the wrong verifier');
    const a2 = await t.call('POST', '/oidc/authorize', ask(FORUM, { code_challenge: challenge, code_challenge_method: 'S256' }), player.session);
    const code2 = new URL(a2.body.redirect).searchParams.get('code');
    assert.equal((await token({ grant_type: 'authorization_code', code: code2, redirect_uri: FORUM.redirects[0], code_verifier: verifier }, 'Basic ' + Buffer.from('forum:wrong').toString('base64'))).status, 401);
    const a3 = await t.call('POST', '/oidc/authorize', ask(FORUM, { code_challenge: challenge, code_challenge_method: 'S256' }), player.session);
    const code3 = new URL(a3.body.redirect).searchParams.get('code');
    const ok = await (await token({ grant_type: 'authorization_code', code: code3, redirect_uri: FORUM.redirects[0], code_verifier: verifier }, basic(FORUM))).json();
    assert.equal(ok.token_type, 'Bearer');
    const [head, body, sig] = ok.id_token.split('.');
    const header = JSON.parse(Buffer.from(head, 'base64url'));
    const jwk = jwks.keys.find((k) => k.kid === header.kid);
    assert.ok(verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(sig, 'base64url')), 'signed by the game');
    const claims = JSON.parse(Buffer.from(body, 'base64url'));
    assert.equal(claims.iss, 'https://gameoflife.digital');
    assert.equal(claims.aud, 'forum');
    assert.equal(claims.nonce, 'n1');
    assert.equal(claims.preferred_username, preview.alias);
    assert.equal(claims.name, preview.alias);
    assert.match(claims.email, /^[0-9a-f]{20}@users\.gameoflife\.digital$/, 'an address that is not real');
    assert.equal((await token({ grant_type: 'authorization_code', code: code3, redirect_uri: FORUM.redirects[0], code_verifier: verifier }, basic(FORUM))).status, 400, 'a code works once');
    const info = await (await fetch(`${t.base}/oidc/userinfo`, { headers: { authorization: `Bearer ${ok.access_token}` } })).json();
    assert.deepEqual(info, { sub: claims.sub, preferred_username: preview.alias, name: preview.alias, email: claims.email, email_verified: true, groups: [] });
    // The wiki, by client_secret_post and without PKCE: the same player is another number there.
    const w = await t.call('POST', '/oidc/authorize', ask(WIKI), player.session);
    const wiki = await (await token({ grant_type: 'authorization_code', code: new URL(w.body.redirect).searchParams.get('code'), redirect_uri: WIKI.redirects[0], client_id: 'wiki', client_secret: WIKI.secret })).json();
    const wikiClaims = JSON.parse(Buffer.from(wiki.id_token.split('.')[1], 'base64url'));
    assert.notEqual(wikiClaims.sub, claims.sub, 'the forum and the wiki cannot match their records by it');
    assert.notEqual(wikiClaims.email, claims.email);
    assert.notEqual(wikiClaims.preferred_username, claims.preferred_username);
    assert.match(wikiClaims.preferred_username, /^Wiki[0-9a-f]{15}$/);
    assert.equal(wikiClaims.name, wikiClaims.preferred_username);
    assert.deepEqual((await t.call('POST', '/oidc/preview', ask(WIKI), player.session)).body, { alias: wikiClaims.preferred_username });
    // A code for the forum is no good to the wiki.
    const f2 = await t.call('POST', '/oidc/authorize', ask(FORUM), player.session);
    assert.equal((await token({ grant_type: 'authorization_code', code: new URL(f2.body.redirect).searchParams.get('code'), redirect_uri: WIKI.redirects[0] }, basic(WIKI))).status, 400);
  } finally { await t.close(); }
});

test('a DAO member is shown as one to the forum and the wiki only when they tick it, and never with the wallet', async () => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  /** @type {string[]} */
  const ids = [];
  const saveAccount = store.saveAccount.bind(store);
  store.saveAccount = async (a) => { ids.push(a.id); return saveAccount(a); };
  const t = await start({ store });
  try {
    const player = (await t.call('POST', '/account/password', { name: 'Dao.Owl', password: 'a long secret 42', create: true })).body;
    const claimsOf = async (extra, client = FORUM) => {
      const ask = { client_id: client.id, redirect_uri: client.redirects[0], response_type: 'code', scope: 'openid profile email', state: 's', nonce: 'n', ...extra };
      const basic = 'Basic ' + Buffer.from(`${client.id}:${client.secret}`).toString('base64');
      const a = await t.call('POST', '/oidc/authorize', ask, player.session);
      const r = await (await fetch(`${t.base}/oidc/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: basic },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: new URL(a.body.redirect).searchParams.get('code'), redirect_uri: client.redirects[0] }) })).json();
      const refresh = async () => (await fetch(`${t.base}/oidc/userinfo`, { headers: { authorization: `Bearer ${r.access_token}` } })).json();
      return { id: JSON.parse(Buffer.from(r.id_token.split('.')[1], 'base64url')), info: await refresh(), refresh };
    };
    const before = await claimsOf({ show_dao: true });
    assert.deepEqual(before.id.groups, [], 'not in the DAO: nothing to show');
    const address = 'cosmos1qypqxpq9qcrsszg2pvxq6rs0zqg3yyc5lzv7xu';
    const account = await store.getAccount(ids[ids.length - 1]);
    account.wallet = address;
    await saveAccount(account);
    await store.saveProfile({ address, handle: 'Owl', name: null, publicKey: 'A'.repeat(44), joinedAt: '2026-12-15T00:00:00.000Z' });
    assert.deepEqual((await claimsOf({})).id.groups, [], 'a member who did not tick it looks like everyone else');
    assert.deepEqual((await claimsOf({ show_dao: 'yes' })).id.groups, [], 'only a real yes');
    const shown = await claimsOf({ show_dao: true });
    assert.equal(shown.info.name, before.info.name, 'the alias stays the same when joining the DAO');
    assert.deepEqual(shown.id.groups, ['dao-member']);
    assert.deepEqual(shown.info.groups, ['dao-member']);
    assert.ok(!JSON.stringify(shown).includes(address), 'the wallet is never sent');
    assert.doesNotMatch(JSON.stringify(shown), /Dao\.Owl|A{44}|publicKey|userId|nickname|wallet/i);
    const hidden = await claimsOf({}, WIKI);
    assert.deepEqual(hidden.id.groups, [], 'the forum decision does not apply to the wiki');
    assert.deepEqual(hidden.info.groups, []);
    const wiki = await claimsOf({ show_dao: true }, WIKI);
    assert.deepEqual(wiki.info.groups, ['dao-member']);
    assert.deepEqual((await claimsOf({ show_dao: false })).info.groups, [], 'a new forum sign-in is a new choice');
    assert.deepEqual((await wiki.refresh()).groups, ['dao-member'], 'the new forum choice leaves the wiki alone');
    for (const [site, issued] of [['forum', shown], ['wiki', wiki]]) {
      const oldSub = createHmac('sha256', 'a'.repeat(64)).update(`oidc:v1:${site}:${account.id}`).digest('hex').slice(0, 32);
      assert.equal(issued.info.sub, oldSub, 'existing service account linkage survives the alias change');
      assert.equal(issued.info.email, oldSub.slice(0, 20) + '@users.gameoflife.digital');
    }
    await store.deleteProfile(address);
    assert.deepEqual((await wiki.refresh()).groups, [], 'membership is checked again for the same token');
    assert.deepEqual((await claimsOf({ show_dao: true })).id.groups, [], 'out of the DAO: no longer shown');
  } finally { await t.close(); }
});

test('erasing a game account anonymises its forum account, found only by the forum\'s own number for the player', async () => {
  /** @type {{ url: string, method: string, key: string }[]} */
  const calls = [];
  let known = true, down = false;
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', key: init.headers['api-key'] });
    if (down) throw new Error('the forum is down');
    if (String(url).includes('/u/by-external/oidc/')) return known ? new Response(JSON.stringify({ user: { id: 42 } }), { status: 200 }) : new Response('{}', { status: 404 });
    return new Response('{}', { status: 200 });
  };
  const office = createOffice({ dbPath: ':memory:' });
  const t = await start({ office, forumErase: { forumUrl: 'https://forum.gameoflife.digital', key: 'k'.repeat(64), fetchImpl } });
  try {
    const player = (await t.call('POST', '/account/password', { name: 'Gone.Owl', password: 'a long secret 42', create: true })).body;
    const a = await t.call('POST', '/oidc/authorize', { client_id: 'forum', redirect_uri: FORUM.redirects[0], response_type: 'code', scope: 'openid', state: 's' }, player.session);
    const tok = await (await fetch(`${t.base}/oidc/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(`forum:${FORUM.secret}`).toString('base64') },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: new URL(a.body.redirect).searchParams.get('code'), redirect_uri: FORUM.redirects[0] }) })).json();
    const sub = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64url')).sub;
    const gone = await t.call('DELETE', '/account', undefined, player.session);
    assert.equal(gone.status, 200);
    assert.equal(gone.body.forum, 'anonymised');
    assert.deepEqual(calls.map((c) => `${c.method} ${c.url}`), [`GET https://forum.gameoflife.digital/u/by-external/oidc/${sub}.json`, 'PUT https://forum.gameoflife.digital/admin/users/42/anonymize.json?anonymize_ip=0.0.0.0']);
    known = false;
    const other = (await t.call('POST', '/account/password', { name: 'Never.Forum', password: 'a long secret 42', create: true })).body;
    assert.equal((await t.call('DELETE', '/account', undefined, other.session)).body.forum, 'none', 'never on the forum: nothing to do');
    assert.deepEqual(office.forumErasures.list(), [], 'nothing waits when the forum answered');
    down = true;
    const away = (await t.call('POST', '/account/password', { name: 'Away.Owl', password: 'a long secret 42', create: true })).body;
    const gone2 = await t.call('DELETE', '/account', undefined, away.session);
    assert.equal(gone2.status, 200, 'the game account is erased even when the forum does not answer');
    assert.equal(gone2.body.forum, 'failed');
    const waiting = office.forumErasures.list();
    assert.equal(waiting.length, 1, 'the forum number is kept to try again');
    assert.match(waiting[0].subject, /^[0-9a-f]{32}$/);
  } finally { await t.close(); }
  const plain = await start();
  try {
    const p = (await plain.call('POST', '/account/password', { name: 'Plain.Owl', password: 'a long secret 42', create: true })).body;
    assert.equal((await plain.call('DELETE', '/account', undefined, p.session)).body.forum, 'off', 'no key: the forum is not asked');
  } finally { await plain.close(); }
});

test('without a lasting ACCOUNT_SECRET the name and wallet sign-ins stay off, so no account is made that a restart would lose', async () => {
  const { call, close } = await start({ accountSecret: '', oidc: null });
  try {
    const made = await call('POST', '/account/password', { name: 'kind.owl', password: 'a long password here', create: true });
    assert.equal(made.status, 503);
    assert.equal(made.body.reason, 'off');
    assert.equal((await call('POST', '/account/wallet/challenge', { address: addressOf(publicKeyFor(randomBytes(32))) })).status, 503);
  } finally { await close(); }
  const short = await start({ accountSecret: 'too short', oidc: null });
  try { assert.equal((await short.call('POST', '/account/password', { name: 'kind.owl', password: 'a long password here', create: true })).status, 503); }
  finally { await short.close(); }
});

test('the token endpoint answers a malformed Basic header with invalid_client', async () => {
  const t = await start();
  try {
    const bad = Buffer.from('forum%zz:secret').toString('base64');
    const r = await fetch(`${t.base}/oidc/token`, { method: 'POST', headers: { authorization: `Basic ${bad}`, 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=authorization_code&code=x' });
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error, 'invalid_client');
  } finally { await t.close(); }
});

test('a forum account that could not be anonymised is tried again until it is, and dropped after the last day', async () => {
  const office = createOffice({ dbPath: ':memory:' });
  let at = new Date('2026-12-16T00:00:00.000Z');
  const now = () => at;
  office.forumErasures.add('a'.repeat(32));
  /** @type {string[]} */
  let answers = ['failed'];
  const erase = async () => /** @type {'failed' | 'anonymised'} */ (answers.shift() || 'failed');
  await retryForumErasures({ queue: office.forumErasures, erase, now });
  assert.equal(office.forumErasures.list()[0].tries, 1, 'still waiting after a failure');
  answers = ['anonymised'];
  await retryForumErasures({ queue: office.forumErasures, erase, now });
  assert.deepEqual(office.forumErasures.list(), [], 'done: the number is dropped');
  office.forumErasures.add('b'.repeat(32));
  at = new Date(Date.now() + (FORUM_ERASE_DAYS + 1) * 86_400_000);
  answers = ['failed'];
  await retryForumErasures({ queue: office.forumErasures, erase, now });
  assert.deepEqual(office.forumErasures.list(), [], 'after the last day the number is dropped too');
  office.close();
});

test('only a few password checks run at once, and a full line is told to wait', async () => {
  const { createGate } = await import('../server/sign-in.js');
  const gate = createGate(2, 1);
  const a = await gate.enter(), b = await gate.enter();
  assert.ok(a && b);
  let third = null;
  const waiting = gate.enter().then((out) => { third = out; });
  assert.equal(await gate.enter(), null, 'the line is full');
  assert.equal(third, null, 'still waiting');
  /** @type {() => void} */ (a)();
  await waiting;
  assert.ok(third, 'a place came free');
  /** @type {() => void} */ (b)(); /** @type {() => void} */ (third)();
  const again = await gate.enter();
  assert.ok(again);
});

// A hash as this game made them until December 2026: scrypt with p = 1.
const firstHash = (secret) => { const salt = randomBytes(16); return `scrypt$16384$8$1$${salt.toString('base64url')}$${scryptSync(secret.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 1 }).toString('base64url')}`; };
const nameHash = (name) => createHmac('sha256', 'a'.repeat(64)).update(`google-sub:v1:name:${name}`).digest('hex');

test('an old password hash still opens the account and is made again with the settings of today at that sign-in', async () => {
  const office = createOffice({ dbPath: ':memory:' });
  const t = await start({ office });
  try {
    const made = await t.call('POST', '/account/password', { name: 'Kind.Owl', password: 'a long password here', create: true });
    assert.equal(made.status, 201);
    const hash = nameHash('kind.owl');
    assert.ok(!hashIsOld(office.credentials.get(hash).password), 'a new account starts with the settings of today');
    // as an account made before the change: both hashes with p = 1
    const old = { password: firstHash('a long password here'), recovery: firstHash(made.body.recoveryCode.replace(/-/g, '')) };
    office.credentials.change(hash, old.password, old.recovery);
    assert.ok(hashIsOld(old.password));

    assert.equal((await t.call('POST', '/account/password', { name: 'kind.owl', password: 'not the password' })).status, 401);
    assert.deepEqual(office.credentials.get(hash), old, 'a wrong password changes nothing');
    const back = await t.call('POST', '/account/password', { name: 'kind.owl', password: 'a long password here' });
    assert.deepEqual([back.status, back.body.userId], [200, made.body.userId]);
    const now = office.credentials.get(hash);
    assert.match(now.password, /^scrypt\$16384\$8\$5\$/);
    assert.ok(await secretMatches('a long password here', now.password));
    assert.equal(now.recovery, old.recovery, 'the recovery code is not known at sign-in, so its hash waits');
    assert.equal((await t.call('POST', '/account/password', { name: 'kind.owl', password: 'a long password here' })).status, 200);
    assert.equal(office.credentials.get(hash).password, now.password, 'made again once, not at every sign-in');

    // the old recovery code still works, and using it brings both hashes up to date
    const recovered = await t.call('POST', '/account/password/recover', { name: 'kind.owl', recoveryCode: made.body.recoveryCode, password: 'another long password' });
    assert.equal(recovered.status, 200);
    const after = office.credentials.get(hash);
    assert.ok(!hashIsOld(after.password) && !hashIsOld(after.recovery));
  } finally { await t.close(); }
});

test('a hash is made again only over the one that was checked, so a password changed meanwhile is not undone', () => {
  const office = createOffice({ dbPath: ':memory:' });
  try {
    office.credentials.add('h'.repeat(64), 'old', 'recovery');
    office.credentials.change('h'.repeat(64), 'changed meanwhile', 'recovery 2');
    office.credentials.upgrade('h'.repeat(64), 'old', 'old, made again');
    assert.deepEqual(office.credentials.get('h'.repeat(64)), { password: 'changed meanwhile', recovery: 'recovery 2' });
    office.credentials.upgrade('h'.repeat(64), 'changed meanwhile', 'made again');
    assert.deepEqual(office.credentials.get('h'.repeat(64)), { password: 'made again', recovery: 'recovery 2' });
  } finally { office.close(); }
});

test('a wrong password costs the same work against an old hash as against a new one or a name nobody has', async () => {
  // Processor time of the whole process, not the clock, so a busy machine does not decide the test. The smallest of
  // several tries is the work itself.
  const cost = async (stored) => {
    let least = Infinity;
    for (let i = 0; i < 5; i++) {
      const before = process.cpuUsage();
      assert.equal(await secretMatches('a wrong password', stored), false);
      const used = process.cpuUsage(before);
      least = Math.min(least, used.user + used.system);
    }
    return least;
  };
  const fresh = await cost(await hashSecret('x'.repeat(20))); // also what the stand-in for an unknown name costs
  const old = await cost(firstHash('x'.repeat(20)));
  const ratio = old / fresh;
  assert.ok(ratio > 0.7 && ratio < 1.4, `an old hash took ${ratio.toFixed(2)} of the work of a new one`);
});

test('a flood of sign-ins on an old hash is held by the same gate, and the hash comes out whole', async () => {
  const office = createOffice({ dbPath: ':memory:' });
  const t = await start({ office });
  try {
    const made = await t.call('POST', '/account/password', { name: 'kind.owl', password: 'a long password here', create: true });
    const hash = nameHash('kind.owl');
    office.credentials.change(hash, firstHash('a long password here'), office.credentials.get(hash).recovery);
    const answers = await Promise.all(Array.from({ length: 120 }, () => t.call('POST', '/account/password', { name: 'kind.owl', password: 'a long password here' })));
    const count = (status) => answers.filter((a) => a.status === status).length;
    assert.equal(count(200) + count(429) + count(503), 120, 'signed in, asked to slow down, or told the line is full: nothing else');
    assert.ok(count(200) >= 1 && count(200) <= 30, 'the usual 30 changes a minute still hold');
    assert.ok(count(503) >= 1, 'past 4 at once and 64 waiting the rest are sent away at once');
    assert.ok(answers.filter((a) => a.status === 503).every((a) => a.body.reason === 'busy'));
    assert.ok(answers.filter((a) => a.status === 200).every((a) => a.body.userId === made.body.userId));
    const now = office.credentials.get(hash).password;
    assert.ok(!hashIsOld(now) && await secretMatches('a long password here', now));
  } finally { await t.close(); }
});
