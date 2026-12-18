// Simulate a Tauri app restart without opening a browser, a network connection or a real profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

test('the Android handoff belongs to the adult who started it, even after a restart', async (t) => {
  const data = new Map(), opened = Promise.withResolvers();
  const deepLink = {
    onOpenUrl: async (fn) => { deepLink.deliver = fn; return () => {}; },
    getCurrent: async () => [link],
  };
  const app = {
    location: new URL('http://tauri.localhost/'),
    window: { __TAURI__: { deepLink, opener: { openUrl: async (url) => opened.resolve(new URL(url)) } } },
    localStorage: { setItem: (k, v) => data.set(k, v), getItem: (k) => data.get(k) ?? null, removeItem: (k) => data.delete(k) },
  };
  Object.assign(globalThis, app);
  t.after(() => { for (const key of Object.keys(app)) delete globalThis[key]; });
  const { signInThroughBrowser, resumeSignIn, challengeOf } = await import('../public/app-bridge.js');
  const { api } = await import('../public/api.js');
  const { store } = await import('../public/store.js');
  const owner = { id: 'local-player-one', gate: 'ok', ageGroup: '25-44', pin: {} };
  const other = { ...owner, id: 'local-player-two' };
  let current = owner;
  t.mock.method(store, 'current', () => current);
  const returned = {}, redeem = t.mock.method(api, 'appRedeem', async () => returned);

  const live = signInThroughBrowser({ playerId: owner.id });
  const page = await opened.promise;
  const saved = data.get('app.signIn'), pending = JSON.parse(saved);
  assert.equal(pending.playerId, owner.id);
  assert.deepEqual([...page.searchParams.keys()], ['state', 'challenge']);
  assert.equal(page.searchParams.get('challenge'), await challengeOf(pending.verifier));
  assert.equal(page.searchParams.get('state'), pending.state);
  const code = randomBytes(32).toString('base64url');
  const link = page.origin + '/app/return?' + new URLSearchParams({ state: pending.state, code });
  current = other;
  deepLink.deliver([link]);
  await assert.rejects(live, { reason: 'cancelled' });
  assert.equal(redeem.mock.callCount(), 0);

  // Restore the snapshot Android left behind. A different local player cannot consume it.
  data.set('app.signIn', saved);
  assert.equal(await resumeSignIn(other.id), null);
  assert.equal(await resumeSignIn(owner.id), null);
  current = null;
  assert.equal(await resumeSignIn(owner.id), null);
  current = { ...owner, pin: null };
  assert.equal(await resumeSignIn(owner.id), null);
  current = { ...owner, ageGroup: '16-17' };
  assert.equal(await resumeSignIn(owner.id), null);
  assert.equal(redeem.mock.callCount(), 0);
  assert.equal(data.get('app.signIn'), saved);
  current = owner;
  assert.equal(await resumeSignIn(owner.id), returned);
  assert.deepEqual(redeem.mock.calls[0].arguments, [code, pending.verifier]);
  assert.equal(data.has('app.signIn'), false);
  assert.equal(await resumeSignIn(owner.id), null);

  for (const invalid of [{ playerId: undefined }, { until: Date.now() - 1 }, { verifier: [pending.verifier] }]) {
    data.set('app.signIn', JSON.stringify({ ...pending, ...invalid }));
    assert.equal(await resumeSignIn(owner.id), null);
    assert.equal(data.has('app.signIn'), false);
  }
  // A handoff can be interrupted while reading the link or waiting for the server.
  data.set('app.signIn', saved);
  const reading = resumeSignIn(owner.id);
  current = other;
  assert.equal(await reading, null);
  assert.equal(redeem.mock.callCount(), 1);
  current = owner;
  redeem.mock.mockImplementationOnce(async () => { current = other; return returned; });
  assert.equal(await resumeSignIn(owner.id), null);
  assert.equal(redeem.mock.callCount(), 2);
});
