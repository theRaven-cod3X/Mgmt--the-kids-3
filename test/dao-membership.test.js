import test from 'node:test';
import assert from 'node:assert/strict';
import { encode } from '../public/bech32.js';
import { daoMessage, DAO_CHALLENGE_MS } from '../public/dao-words.js';
import { expectedChallenge, membershipRequest, MEMBERSHIP_WORDS, publicationTarget } from '../public/membership.js';
import { inEveryLanguage } from '../public/i18n.js';
import { api } from '../public/api.js';

const address = encode('cosmos', Array(32).fill(3));
const choose = { action: 'join', address, provider: 'fixture', name: '', nameToken: '' };
const publicProfile = { address, name: null, handle: 'Sky', joinedAt: '2026-12-19' };
const alive = () => true;
const signed = async () => ({ publicKey: 'fixture', signature: 'fixture' });

function challenge(change = {}, at = Date.now()) {
  const request = { ...choose, uri: 'https://gameoflife.digital/', nonce: 'a'.repeat(32),
    issuedAt: new Date(at).toISOString(), expiresAt: new Date(at + DAO_CHALLENGE_MS).toISOString(), ...change };
  return { nonce: request.nonce, message: daoMessage(request), expiresAt: request.expiresAt };
}
const service = { daoChallenge: async () => challenge(), daoJoin: async () => publicProfile, daoLeave: async () => null };

test('MetaMask game sign-in and Cosmos membership keep separate challenge formats', async t => {
  const signIn = { ...challenge(), nonce: 'b'.repeat(24) };
  t.mock.method(globalThis, 'fetch', async () => Response.json(signIn));
  assert.deepEqual(await api.walletChallenge('fixture'), signIn);
  await assert.rejects(api.daoChallenge(address, 'join'));
});

test('the words and five-minute window remain compatible with installed wallets', () => {
  const at = Date.parse('2026-12-19T23:59:00Z');
  const named = { ...choose, name: 'Luna', nameToken: 'approved' };
  const proposal = challenge(named, at);
  assert.equal(DAO_CHALLENGE_MS, 300_000);
  assert.equal(proposal.message, [
    'PIP the Bot LLM DAO', 'I want to join the PIP the Bot LLM DAO with this wallet.',
    'Address: ' + address, 'Name: Luna', 'Nonce: ' + 'a'.repeat(32),
    'URI: https://gameoflife.digital/', 'Issued At: 2026-12-19T23:59:00.000Z',
    'Expiration Time: 2026-12-20T00:04:00.000Z', 'Signing this costs nothing and moves no funds.',
  ].join('\n'));
  assert.ok(expectedChallenge(named, proposal, at));
  assert.equal(expectedChallenge(choose, proposal, at), false);
  assert.equal(expectedChallenge(named, proposal, at + 300_000), false);
  assert.equal(expectedChallenge(named, proposal, at - 31_000), false);
  assert.equal(expectedChallenge(named, proposal, NaN), false);
});

test('a different membership, destination, name or clock stops before the wallet', async () => {
  let prompts = 0;
  for (const change of [{ action: 'leave' }, { address: encode('cosmos', Array(32).fill(4)) },
    { name: 'Luna' }, { uri: 'https://example.org/' }, { nonce: 'short' }, { issuedAt: 'yesterday' },
    { expiresAt: '' }, { expiresAt: '2020-12-19T23:59:00.000Z' }]) {
    const reply = await membershipRequest(choose, alive, { ...service, daoChallenge: async () => challenge(change) },
      async () => { prompts++; return signed(); });
    assert.equal(reply.state, 'not-sent');
  }
  assert.equal(prompts, 0);
});

test('closing a review or changing players cancels every remaining membership step', async () => {
  for (let stop = 0; stop <= 3; stop++) {
    const calls = [];
    const result = await membershipRequest(choose, () => calls.length < stop, {
      daoChallenge: async () => { calls.push('request'); return challenge(); },
      daoJoin: async () => { calls.push('submit'); return publicProfile; },
    }, async () => { calls.push('sign'); return signed(); });
    assert.deepEqual(result, { state: 'cancelled' });
    assert.deepEqual(calls, ['request', 'sign', 'submit'].slice(0, stop));
  }
});

test('consent expires while a wallet prompt is open and is never retried automatically', async t => {
  let now = Date.now(), writes = 0;
  t.mock.method(Date, 'now', () => now);
  const api = { ...service, daoJoin: async () => { writes++; return publicProfile; } };
  const result = await membershipRequest(choose, alive, api, async () => { now += DAO_CHALLENGE_MS; return signed(); });
  assert.equal(result.state, 'not-sent');
  assert.equal(writes, 0);
});

test('distinguish cancellation, expired login and a lost acknowledgement', async () => {
  const fail = async () => { throw new Error('unavailable'); };
  const login = async () => { throw Object.assign(new Error(), { status: 401 }); };
  assert.equal((await membershipRequest(choose, alive, service, fail)).state, 'not-sent');
  assert.equal((await membershipRequest(choose, alive, { ...service, daoChallenge: login }, signed)).state, 'sign-in');
  const conflict = async () => { throw Object.assign(new Error(), { status: 409 }); };
  assert.equal((await membershipRequest(choose, alive, { ...service, daoJoin: conflict }, signed)).state, 'conflict');
  for (const daoJoin of [fail, async () => null, async () => ({ ...publicProfile, address: 'other' }),
    async () => ({ ...publicProfile, name: 'unexpected' })]) {
    const result = await membershipRequest(choose, alive, { ...service, daoJoin }, signed);
    assert.deepEqual(result, { state: 'unconfirmed' });
  }
  const leave = { ...choose, action: 'leave' };
  const api = { ...service, daoChallenge: async () => challenge(leave), daoLeave: fail };
  assert.equal((await membershipRequest(leave, alive, api, signed)).state, 'unconfirmed');
  assert.equal((await membershipRequest({ ...leave, nameToken: 'unused' }, alive, api, signed)).state, 'not-sent');
  assert.equal((await membershipRequest({ ...choose, name: 'Luna' }, alive, service, signed)).state, 'not-sent');
});

test('membership destinations distinguish the server, chain and unknown configuration', () => {
  assert.equal(publicationTarget({ enabled: false }), 'server');
  assert.equal(publicationTarget({ enabled: true, contract: null }), 'server');
  const details = { chainId: 'local-1', contract: 'local-contract' };
  assert.deepEqual(publicationTarget({ enabled: true, ...details }), details);
  for (const value of [{}, { enabled: true }, { enabled: true, contract: 'local' },
    { enabled: true, ...details, chainId: 'a\nb' }, { enabled: true, ...details, contract: '' }]) {
    assert.equal(publicationTarget(value), null);
  }
});

test('every language covers the membership review without losing a display name', () => {
  const languages = Object.keys(inEveryLanguage('Play'));
  assert.equal(languages.length, 35);
  for (const sentence of Object.values(MEMBERSHIP_WORDS)) {
    const words = inEveryLanguage(sentence);
    assert.deepEqual(Object.keys(words), languages, sentence);
    for (const line of Object.values(words)) {
      assert.ok(line.trim());
      assert.deepEqual(line.match(/\{\w+\}/g)?.sort(), sentence.match(/\{\w+\}/g)?.sort());
    }
  }
});
