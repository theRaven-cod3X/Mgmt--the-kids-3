import test from 'node:test';
import assert from 'node:assert/strict';
import { accountMethodAllowed, refusedDeclaration } from '../server/adult-access.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { pipOptions, pipPost, pipSignIn } from './support/pip-session.js';

const game = { small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256), guess: 'lives', team: 'red' };

test('local players cannot be upgraded by assertion and provider identities stay distinct', () => {
  const methods = ['password', 'google', 'firebase', 'metamask'];
  for (const method of [...methods, 'guest', 'local', 'child', 'wallet', 'unknown']) {
    assert.equal(accountMethodAllowed(method), methods.includes(method));
    for (const existing of methods) assert.equal(accountMethodAllowed(method, existing), method === existing);
  }
  for (const ageGroup of ['18-24', '25-44', '45-64', '65+']) {
    assert.equal(refusedDeclaration({ answers: { ageGroup } }), null);
  }
  assert.equal(refusedDeclaration({}), null, 'no pressure to send an age');
});

test('parent guidance cannot grant an account or initiate an identity check', async t => {
  const { accountSecret } = pipOptions();
  let calls = 0;
  const server = createServer({ dbPath: ':memory:', accountSecret, requireAccount: true, pipWriter: null, pipChat: null,
    google: { clientId: 'offline', verify() { calls++; return null; } },
    turnstile: { siteKey: 'offline', passes() { calls++; return false; } },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  for (const path of ['/account/google', '/account/password', '/account/wallet/challenge', '/human/check', '/app/redeem', '/pip/chat']) {
    const response = await pipPost(api, path, { adult: true, under16: true, parentConsent: true });
    assert.equal(response.status, 403, path);
    assert.equal((await response.json()).reason, 'ask-parent');
  }
  assert.equal(calls, 0);
});

test('youth and ambiguous declarations stop before team binding, world records, counters and Pip', async t => {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const { accountSecret, google } = pipOptions();
  const calls = [];
  const server = createServer({ store, accountSecret, google, requireAccount: true, pipChat: null,
    pipWriter: async facts => { calls.push(facts); return null; } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  const session = await pipSignIn(api);
  for (const body of [{ adult: false }, { gate: 'young' }, { age: 15 }, { under16: true }, { parentConsent: true },
    { answers: [] }, ...['under-13', '13-15', '16-17', 'unknown', null, ['25-44']].map(ageGroup =>
      ({ adult: true, answers: { ageGroup, value: 'family' } }))]) {
    const response = await pipPost(api, '/mosaics', { ...game, ...body }, session);
    assert.equal(response.status, 403);
    if (body.age === 15 || body.under16) assert.equal((await response.json()).reason, 'ask-parent');
  }
  const copy = await (await fetch(api + '/account/export', { headers: { authorization: 'Bearer ' + session } })).json();
  assert.equal(copy.account.team, null);
  assert.deepEqual(copy.games, []);
  assert.equal((await store.stats()).games, 0);
  assert.deepEqual(calls, []);
  const accepted = await pipPost(api, '/mosaics', { ...game, answers: { ageGroup: '65+', value: 'peace' } }, session);
  assert.equal(accepted.status, 201);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].ageGroup, null);
});
