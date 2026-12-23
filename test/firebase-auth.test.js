// All credentials are temporary local test data. No connections to Google or the Firebase project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createFirebaseAuth } from '../server/firebase-auth.js';

const config = { projectId: 'pip-the-bot-dbd88', appId: '1:123:web:test', apiKey: 'fixture' };
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const at = 1_800_000_000;
const account = { localId: 'test-player', validSince: String(at - 600) };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function idToken(changes = {}, header = {}) {
  const head = encode({ kid: 'one', alg: 'RS256', typ: 'JWT', ...header });
  const claims = encode({
    aud: config.projectId, iss: 'https://securetoken.google.com/' + config.projectId,
    sub: account.localId, iat: at, auth_time: at, exp: at + 3600,
    firebase: { sign_in_provider: 'password' }, email_verified: true, ...changes,
  });
  const data = head + '.' + claims;
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url');
}

function fixture(override = {}) {
  const requests = [];
  const state = {
    seconds: at,
    certs: () => Response.json({ one: pem }, { headers: { 'cache-control': 'public, max-age=120' } }),
    lookup: () => Response.json({ users: [account] }),
  };
  const auth = createFirebaseAuth({
    ...config, ...override, now: () => new Date(state.seconds * 1000),
    fetchFn: async (url, init) => {
      requests.push({ url, init });
      return init.method === 'POST' ? state.lookup() : state.certs();
    },
  });
  return { ...auth, requests, state };
}

test('Firebase verifies email and Google sign-ins and refuses a phone proof, returning just the UID and checking revocation each time', async () => {
  const { verify, requests } = fixture();
  const tokens = [idToken(), idToken({ firebase: { sign_in_provider: 'google.com' } })];
  const phone = { firebase: { sign_in_provider: 'phone' }, phone_number: '+16505550123' };
  for (const claims of [phone, { ...phone, email_verified: false }]) {
    assert.equal(await verify(idToken(claims)), null);
    assert.equal(await verify(idToken(claims), { removing: true }), null);
  }
  assert.deepEqual(await Promise.all(tokens.map(token => verify(token))), tokens.map(() => account.localId));
  assert.equal(requests.length, 3);
  const [certs, ...lookups] = requests;
  assert.equal(certs.url, 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  assert.equal(certs.init.headers, undefined);
  for (const { url, init } of lookups) {
    assert.equal(url, 'https://identitytoolkit.googleapis.com/v1/accounts:lookup');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.headers['x-goog-api-key'], config.apiKey);
    assert.equal(init.headers['x-firebase-gmpid'], config.appId);
    assert.ok(tokens.includes(JSON.parse(init.body).idToken));
  }
});

test('Firebase refuses wrong configuration, malformed tokens and invalid claims before reaching Google', async () => {
  const token = idToken();
  for (const override of [{ projectId: 'not-this-project' }, { apiKey: '' }, { appId: '' }]) {
    const { verify, requests } = fixture(override);
    assert.equal(await verify(token), null);
    assert.equal(requests.length, 0);
  }
  const { verify, requests } = fixture();
  for (const bad of [null, {}, 2, 'x'.repeat(17000), 'not.a.token', token + '=', token + '.extra',
    idToken({}, { alg: 'none' }), idToken({}, { kid: '' }), idToken({}, { crit: ['unknown'] })]) {
    assert.equal(await verify(bad), null);
  }
  for (const changes of [
    { aud: 'other' }, { iss: 'https://securetoken.google.com/other' }, { sub: ' ' }, { sub: 'x'.repeat(129) },
    { user_id: 'changed' }, { auth_time: at - 301 }, { auth_time: at + 1 }, { auth_time: undefined },
    { iat: at + 1 }, { iat: at - 1 }, { iat: String(at) }, { exp: at }, { exp: at + 3601 }, { exp: undefined },
    { email_verified: false }, { email_verified: 'true' }, { firebase: { sign_in_provider: 'google.com' }, email_verified: false },
    { firebase: { sign_in_provider: 'phone' } }, { firebase: { sign_in_provider: 'phone' }, phone_number: 'invalid' },
    { firebase: { sign_in_provider: 'password', tenant: 'other' } }, { tenant_id: 'other' },
    { firebase: { sign_in_provider: 'anonymous' } },
    { firebase: { sign_in_provider: 'custom' } }, { firebase: null },
  ]) assert.equal(await verify(idToken(changes)), null);
  assert.equal(requests.length, 0);
});

test('Firebase rejects modified signatures and unknown keys, and respects key rotation and expiry', async () => {
  const { verify, requests, state } = fixture();
  const token = idToken(), next = idToken({}, { kid: 'two' });
  const [header, , signature] = token.split('.');
  assert.equal(await verify([header, idToken({ sub: 'another' }).split('.')[1], signature].join('.')), null);
  assert.equal(await verify(next), null);
  assert.equal(requests.length, 1, 'one key fetch, no user lookup');
  state.seconds += 61;
  state.certs = () => Response.json({ two: pem }, { headers: { 'cache-control': 'max-age=90', age: '80' } });
  assert.equal(await verify(next), account.localId);
  state.seconds += 11;
  state.certs = () => new Response(null, { status: 503 });
  assert.equal(await verify(next), null, 'expired keys are not used during a network failure');
});

test('Firebase requires a live, enabled, matching account with a valid revocation boundary', async () => {
  const { verify, state } = fixture();
  const token = idToken({ auth_time: at - 300 });
  for (const users of [[], [account, account], [{ ...account, disabled: true }], [{ ...account, localId: 'other' }],
    [{ ...account, tenantId: 'other' }], [{ ...account, validSince: String(at - 299) }],
    [{ ...account, validSince: undefined }], [{ ...account, validSince: '123x' }]]) {
    state.lookup = () => Response.json({ users });
    assert.equal(await verify(token), null);
  }
  state.lookup = () => Response.json({ users: [{ ...account, validSince: String(at - 300) }] });
  assert.equal(await verify(token), account.localId);
  state.lookup = () => { state.seconds++; return Response.json({ users: [account] }); };
  assert.equal(await verify(token), null, 'proof expired during lookup');
});

test('Firebase rejects network failures and malformed responses without forwarding exceptions', async () => {
  for (const fail of [() => { throw new Error('provider details'); }, () => new Response('bad json'),
    () => new Response(null, { status: 400 }), () => Response.json({})]) {
    for (const stage of ['certs', 'lookup']) {
      const { verify, state } = fixture();
      state[stage] = fail;
      assert.equal(await verify(idToken()), null);
    }
  }
});

test('unverified email proof permits checking removal only, never sign-in', async () => {
  const { verify } = fixture();
  const token = idToken({ email_verified: false });
  assert.equal(await verify(token), null);
  assert.equal(await verify(token, { removing: true }), account.localId);
  assert.equal(await verify(idToken({ aud: 'other' }), { removing: true }), null);
});

test('First Google logins can lack validSince, but malformed or revoked accounts fail', async () => {
  for (const claims of [{ firebase: { sign_in_provider: 'google.com' } }]) {
    const { state, verify, requests } = fixture();
    const token = idToken(claims);
    assert.equal(await verify(token, { reserve: () => false }), null);
    assert.equal(requests.length, 1, 'reserved by another request before the live lookup');
    state.lookup = () => Response.json({ users: [{ localId: account.localId }] });
    assert.equal(await verify(token), account.localId);
    for (const validSince of [null, 0, 'abc', String(at + 1)]) {
      state.lookup = () => Response.json({ users: [{ ...account, validSince }] });
      assert.equal(await verify(token), null);
    }
  }
});

test('Removal is scoped to the freshly verified ID token and a fixed Google endpoint', async () => {
  const { requests, remove, state } = fixture();
  const token = idToken();
  assert.equal(await remove(token), true);
  assert.equal(requests[0].url, 'https://identitytoolkit.googleapis.com/v1/accounts:delete');
  assert.equal(requests[0].init.redirect, 'error');
  assert.deepEqual(JSON.parse(requests[0].init.body), { idToken: token });
  state.lookup = () => { throw new Error('network'); };
  assert.equal(await remove(token), false);
});
