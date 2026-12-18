import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES } from '../public/api.js';
import { encode } from '../public/bech32.js';
import { PIP_FAQ, PIP_RETHINK } from '../public/pip-chat.js';
import { createPipClient } from '../public/pip-the-bot.js';
import { pipGrantMessage } from '../public/pip-proof.js';

const adult = () => ({ gate: 'ok', ageGroup: '25-44', pin: 'local', session: 'a'.repeat(43), cryptoReady: true });
const balance = (active = false, remaining = active ? 5 : 0) => ({
  enabled: true, day: new Date().toISOString().slice(0, 10), active, remaining,
});
const address = encode('neutron', Array(32).fill(1));
const challenge = (seconds = 180) => {
  const nonce = 'b'.repeat(32), expiresAt = new Date(Date.now() + seconds * 1000).toISOString();
  return { nonce, expiresAt, message: pipGrantMessage({ address, nonce, expiresAt }) };
};
function mock(t, respond) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body), path = url.split('/').at(-1);
    calls.push({ path, body, options });
    const data = await respond(path, body);
    return typeof data === 'number' ? new Response(null, { status: data }) : Response.json(data);
  });
  return calls;
}
function wallet(t, overrides = {}) {
  const ops = [];
  const provider = {
    enable: async chain => { ops.push(['enable', chain]); },
    getKey: async chain => { ops.push(['getKey', chain]); return { bech32Address: address }; },
    signArbitrary: async (...args) => {
      ops.push(['sign', ...args]);
      return { pub_key: { value: Buffer.alloc(33, 2).toString('base64') }, signature: Buffer.alloc(64, 1).toString('base64') };
    }, ...overrides,
  };
  globalThis.window = { keplr: provider, leap: provider };
  t.after(() => { delete globalThis.window; });
  return ops;
}

test('young, locked and detached players have no chat or grant requests', async t => {
  const calls = mock(t, () => balance(true)), ops = wallet(t);
  for (const changes of [{ ageGroup: '13-17' }, { gate: 'young' }, { pin: null }, { detached: true }]) {
    const client = createPipClient({ ...adult(), ...changes }, () => !changes.detached);
    await client.refresh();
    await client.refresh('keplr');
    assert.equal(await client.ask('What is your name?'), null);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(ops, []);
});

test('public questions work offline and never include a nickname, session or prior messages', async t => {
  const calls = mock(t, () => { throw new Error('offline'); });
  for (const changes of [{ session: null }, { sessionUntil: 'malformed' }, { sessionUntil: '2020-01-01T00:00:00Z' }, { cryptoReady: false }]) {
    const client = createPipClient({ ...adult(), ...changes }, () => true);
    await client.refresh();
    await client.ask('Tell me more about the garden.');
    const reply = await client.ask('Who are you, Pip?');
    assert.equal(reply.answer, PIP_FAQ[0].answer);
    assert.equal(await reply.suggestion, PIP_FAQ[0].next);
  }
  assert.equal(calls.length, 4);
  for (const { body, options } of calls) {
    assert.deepEqual(body, { messages: [{ from: 'you', text: PIP_FAQ[0].question }], language: 'en', adult: true });
    assert.equal(options.headers.authorization, undefined);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
  }
});

test('Neutron proof uses explicit testnet signing and separates proof, identity and conversation', async t => {
  const proof = challenge(), player = adult(), ops = wallet(t);
  const calls = mock(t, path => ({ credits: balance(), challenge: proof, grant: balance(true), chat: { reply: 'Hello!', remaining: 4 } })[path]);
  const client = createPipClient(player, () => true);
  await client.refresh();
  assert.equal(client.state(), 'verify');
  await client.ask('Local until verified');
  assert.deepEqual(ops, []);
  await client.refresh('leap');
  assert.deepEqual(ops, [['enable', 'pion-1'], ['getKey', 'pion-1'], ['sign', 'pion-1', address, proof.message]]);
  assert.equal(client.state(), 'active');
  assert.equal((await client.ask('Explain the board.')).answer, 'Hello!');
  assert.equal(client.remaining, 4);
  assert.deepEqual(calls.map(c => c.path), ['credits', 'challenge', 'grant', 'chat']);
  assert.deepEqual(calls[0].body, { adult: true });
  assert.deepEqual(calls[1].body, { adult: true, address });
  assert.deepEqual(Object.keys(calls[2].body).sort(), ['adult', 'nonce', 'publicKey', 'signature']);
  assert.deepEqual(calls[3].body, { adult: true, language: 'en', messages: [{ from: 'you', text: 'Explain the board.' }] });
  for (const { options } of calls) {
    assert.equal(options.headers.authorization, 'Bearer ' + player.session);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.referrerPolicy, 'no-referrer');
  }
});

test('a tampered challenge, bad nonce, invalid dates or a player switch cannot get signed', async t => {
  const ops = wallet(t);
  let proof, player;
  const calls = mock(t, path => {
    if (path === 'credits') return balance();
    if (!proof) player.session = null;
    return proof || challenge();
  });
  for (proof of [{ ...challenge(), message: 'Unexpected words' }, { ...challenge(), nonce: 'small' }, challenge(-1), challenge(800), null]) {
    player = adult();
    const client = createPipClient(player, () => true);
    await client.refresh();
    await client.refresh('keplr');
    assert.notEqual(client.state(), 'active');
  }
  assert.equal(ops.some(([op]) => op === 'sign'), false);
  assert.equal(calls.some(({ path }) => path === 'grant'), false);
});

test('only approved open replies supply context and the last answer leaves free questions available', async t => {
  const fixed = PIP_FAQ[0];
  const answers = [{ reply: 'A', remaining: 4 }, { moderated: 'unkind', remaining: 4 }, { fallback: true, reply: PIP_RETHINK, remaining: 4 },
    { topic: fixed.id, next: 'life', reply: fixed.answer }, { reply: 'B', remaining: 0 }];
  const calls = mock(t, path => path === 'credits' ? balance(true) : answers.shift());
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  await client.ask('First');
  await client.ask('Filtered');
  await client.ask('Fallback');
  assert.equal(await (await client.ask(fixed.question)).suggestion, 'life');
  assert.equal(calls.at(-1).options.headers.authorization, undefined);
  assert.equal((await client.ask('Second')).answer, 'B');
  assert.deepEqual(calls.at(-1).body.messages.map(m => m.text), ['First', 'A', 'Second']);
  assert.equal(client.state(), 'empty');
  await client.ask('No more answers');
  assert.equal(calls.length, 6);
  assert.equal((await client.ask(fixed.question)).answer, fixed.answer);
});

test('leaving a chat cancels its request without refreshing or delivering a late answer', async t => {
  const deferred = Promise.withResolvers();
  const calls = mock(t, path => path === 'credits' ? balance(true) : deferred.promise);
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  const pending = client.ask('Can you help me draw a shape?');
  const signal = calls.at(-1).options.signal;
  assert.equal(signal.aborted, false);
  client.dispose();
  assert.equal(signal.aborted, true);
  deferred.resolve({ reply: 'Late answer', remaining: 4 });
  assert.equal(await pending, null);
  assert.equal(await client.ask('Another question'), null);
  assert.deepEqual(calls.map(c => c.path), ['credits', 'chat']);
});

test('the client discards late answers and fails closed on a malformed allowance', async t => {
  const player = adult();
  mock(t, path => {
    if (path === 'credits') return balance(true);
    player.session = 'b'.repeat(43);
    return { reply: 'From another player', remaining: 4 };
  });
  const client = createPipClient(player, () => true);
  await client.refresh();
  assert.equal(await client.ask('Hello'), null);
  assert.equal(client.open(), false);
  for (const bad of [balance(false, 4), balance(true, 6), balance(true, -1), { ...balance(), day: '2026-02-31' }, { ...balance(), active: 1 }]) {
    assert.equal(SHAPES.pipCredits(bad), false);
  }
  for (const bad of [{}, { reply: null, voiceless: { until: '2026-02-31' } }, { reply: 'text', remaining: 0.5 }, { reply: 'text', fallback: 'true' }, { reply: 'text', next: 'unknown' }]) {
    assert.equal(SHAPES.chat(bad), false);
  }
});

test('failed grants and exhausted or expired sessions cannot activate live chat', async t => {
  wallet(t);
  let live = false, failure = 409;
  const calls = mock(t, path => {
    if (path === 'credits') return balance(live);
    if (path === 'challenge') return challenge();
    return failure;
  });
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  await client.refresh('keplr');
  assert.equal(client.state(), 'verify');
  assert.match(client.notice, /No confirmed grant/);
  await client.ask('Can you help me draw a shape?');
  assert.equal(calls.some(({ path }) => path === 'chat'), false);
  live = true;
  await client.refresh();
  failure = 401;
  await client.ask('Another question');
  assert.equal(client.state(), 'sign-in');
  await client.ask('Never send this one');
  assert.equal(calls.filter(({ path }) => path === 'chat').length, 1);
});
