import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { api } from '../public/api.js';
import { createDeskAuth, hasMetaMask } from '../public/chamber-auth.js';
import { encode } from '../public/bech32.js';
import { siweMessage } from '../server/eth.js';
import { daoMessage } from '../server/dao.js';

const eth = '0x' + '1a'.repeat(20), address = encode('cosmos', Array(32).fill(2));
const other = encode('cosmos', Array(32).fill(1));
const iso = offset => new Date(Date.now() + offset).toISOString();
const signed = (method, session = method) => ({ method, session, userId: 'player', expiresAt: iso(30 * 86400000) });
function challenge(action, changes = {}) {
  const at = Date.now(), domain = 'gameoflife.digital';
  const nonce = 'b'.repeat(action === 'login' ? 24 : 32), expiresAt = new Date(at + 300000).toISOString();
  const times = { nonce, uri: 'https://' + domain + '/', issuedAt: new Date(at).toISOString(), expiresAt };
  const message = action === 'login'
    ? siweMessage({ ...times, domain, address: eth, statement: 'Sign in to PIP the Bot LLM. Signing costs nothing and moves no funds.', ...changes })
    : daoMessage({ ...times, action, address, ...changes });
  return { nonce, message, expiresAt };
}
function fixture(t) {
  const old = { window: globalThis.window, location: globalThis.location };
  const calls = [], revoked = [], times = [];
  const child = { close() {}, postMessage(data) { calls.push(data); } };
  globalThis.location = { origin: 'https://gameoflife.digital' };
  globalThis.window = Object.assign(new EventTarget(), {
    open: () => child, setInterval, clearInterval,
    setTimeout: (callback, delay) => times.push({ callback, delay }), clearTimeout() {},
    ethereum: Object.assign(new EventEmitter(), { isMetaMask: true, request: async ({ method }) => {
      calls.push(method);
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [eth];
      assert.equal(method, 'personal_sign');
      return '0x' + '1'.repeat(130);
    } }),
    keplr: {
      enable: async chain => assert.equal(chain, 'cosmoshub-4'),
      getKey: async () => ({ bech32Address: address }),
      signArbitrary: async (chain, account, message) => {
        assert.equal(chain, 'cosmoshub-4');
        assert.equal(account, address);
        calls.push(message);
        return { pub_key: { value: Buffer.alloc(33, 2).toString('base64') }, signature: Buffer.alloc(64).toString('base64') };
      },
    },
  });
  window.leap = { ...window.keplr };
  const message = (type, credential) => window.dispatchEvent(Object.assign(new Event('message'),
    { source: child, origin: location.origin, data: { type, credential } }));
  const authorize = () => { message('vn-firebase-ready'); message('vn-firebase-credential', 'proof'); };
  t.after(() => { for (const [k,v] of Object.entries(old)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Offline test'); });
  t.mock.method(api, 'signOut', async key => { revoked.push(key); });
  t.mock.method(api, 'account', async () => ({ userId: 'player' }));
  t.mock.method(api, 'walletChallenge', async () => challenge('login'));
  t.mock.method(api, 'signInWithWallet', async () => signed('metamask'));
  t.mock.method(api, 'daoChallenge', async (a, action) => challenge(action));
  t.mock.method(api, 'daoJoin', async () => ({ address }));
  t.mock.method(api, 'daoLeave', async () => null);
  const locks = [];
  const desk = createDeskAuth(() => locks.push(true));
  return { calls, revoked, locks, desk, authorize, times };
}

test('passive wallet discovery, explicit MetaMask sign-in and immediate account-change lock', async t => {
  const { desk, calls, revoked, locks, times } = fixture(t);
  assert.equal(hasMetaMask(), true);
  assert.deepEqual(desk.providers(), ['keplr', 'leap']);
  assert.equal(desk.session(), null);
  await assert.rejects(desk.join('keplr'));
  assert.deepEqual(calls, []);
  await desk.login('metamask', false);
  assert.equal(desk.session(), 'metamask');
  assert.equal(times[0].delay, 2147483647);
  assert.equal(calls.filter(s => s === 'personal_sign').length, 1);
  window.ethereum.emit('accountsChanged', [eth]);
  assert.equal(desk.session(), 'metamask');
  window.ethereum.emit('accountsChanged', []);
  assert.equal(desk.session(), null);
  assert.deepEqual(revoked, ['metamask']);
  assert.equal(locks.length, 1);
  assert.equal(window.ethereum.listenerCount('accountsChanged'), 0);
});

test('Firebase uses the existing popup, discards late replies and revokes each session on exit', async t => {
  const { desk, calls, revoked, authorize } = fixture(t);
  const pending = Promise.withResolvers(), started = Promise.withResolvers();
  t.mock.method(api, 'signInWithFirebase', async credential => { assert.equal(credential, 'proof'); started.resolve(); return pending.promise; });
  const late = desk.login('firebase', true);
  authorize();
  await started.promise;
  assert.deepEqual(calls, [{ type: 'vn-firebase-open', large: true }]);
  await desk.logout();
  await desk.login('metamask', false);
  pending.resolve(signed('firebase'));
  await assert.rejects(late);
  assert.equal(desk.session(), 'metamask');
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(desk.session(), null);
  assert.deepEqual(revoked, ['firebase', 'metamask']);
});

test('Firebase expiry locks without a foreground request', async t => {
  const { desk, times, locks, authorize, revoked } = fixture(t);
  t.mock.method(api, 'signInWithFirebase', async () => signed('firebase'));
  const login = desk.login('firebase', false);
  authorize();
  await login;
  assert.equal(desk.session(), 'firebase');
  t.mock.method(Date, 'now', () => Infinity);
  times[0].callback();
  assert.equal(desk.session(), null);
  assert.deepEqual(revoked, ['firebase']);
  assert.equal(locks.length, 1);
});

test('pagehide revokes an issued token even while the last MetaMask check is pending', async t => {
  const { desk, revoked } = fixture(t);
  const started = Promise.withResolvers(), response = Promise.withResolvers();
  api.signInWithWallet.mock.mockImplementationOnce(async () => {
    window.ethereum.request = () => { started.resolve(); return response.promise; };
    return signed('metamask');
  });
  const attempt = desk.login('metamask', false);
  await started.promise;
  assert.equal(desk.session(), null);
  window.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(revoked, ['metamask']);
  response.resolve([eth]);
  await assert.rejects(attempt);
  assert.equal(desk.session(), null);
  assert.equal(revoked.length, 1);
});

test('Keplr and Leap sign only the authenticated, nameless membership action requested', async t => {
  const { desk } = fixture(t);
  await desk.login('metamask', false);
  await desk.join('keplr');
  await assert.rejects(desk.leave('leap', other));
  await desk.leave('leap', address);
  assert.deepEqual(api.daoChallenge.mock.calls.map(c => c.arguments), [
    [address, 'join', '', '', 'metamask'], [address, 'leave', '', '', 'metamask'],
  ]);
  for (const method of [api.daoJoin, api.daoLeave]) {
    const [account, proof, key] = method.mock.calls[0].arguments;
    assert.equal(account, address);
    assert.equal(key, 'metamask');
    assert.deepEqual(Object.keys(proof).sort(), ['nonce', 'publicKey', 'signature']);
  }
  await desk.logout();
});

test('altered domains, actions and extra names are refused before asking the wallet', async t => {
  const { desk, calls } = fixture(t);
  api.walletChallenge.mock.mockImplementationOnce(async () => challenge('login', { domain: 'other.invalid' }));
  await assert.rejects(desk.login('metamask', false));
  assert.ok(!calls.includes('personal_sign'));
  await desk.login('metamask', false);
  api.daoChallenge.mock.mockImplementationOnce(async () => challenge('leave'));
  await assert.rejects(desk.join('keplr'));
  api.daoChallenge.mock.mockImplementationOnce(async () => challenge('join', { name: 'Unexpected' }));
  await assert.rejects(desk.join('leap'));
  assert.ok(!calls.some(s => s.includes('Address:')));
  assert.equal(api.daoJoin.mock.callCount(), 0);
  await desk.logout();
});

test('a late Cosmos signature cannot act after the wallet or game session changes', async t => {
  const { desk, revoked } = fixture(t);
  await desk.login('metamask', false);
  const sign = window.keplr.signArbitrary;
  window.keplr.signArbitrary = async (...args) => { window.keplr.getKey = async () => ({ bech32Address: other }); return sign(...args); };
  await assert.rejects(desk.join('keplr'));
  assert.equal(desk.session(), null);
  await desk.login('metamask', false);
  api.account.mock.mockImplementationOnce(async () => ({ userId: 'another' }));
  await assert.rejects(desk.leave('leap', address));
  assert.equal(desk.session(), null);
  assert.equal(api.daoJoin.mock.callCount() + api.daoLeave.mock.callCount(), 0);
  assert.equal(revoked.length, 2);
});
