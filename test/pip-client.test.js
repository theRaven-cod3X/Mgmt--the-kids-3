import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES } from '../public/api.js';
import { encode } from '../public/bech32.js';
import { PIP_FAQ, PIP_RETHINK } from '../public/pip-chat.js';
import { inEveryLanguage } from '../public/i18n.js';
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

test('a reviewed variant uses the prepared answer and sends nothing', async t => {
  const calls = mock(t, () => { throw new Error('offline'); });
  const client = createPipClient(adult(), () => true);
  const beep = PIP_FAQ.find(q => q.id === 'beep');
  assert.deepEqual(await client.ask('How does Beep choose a bet?'), { answer: beep.answer, next: beep.next });
  assert.deepEqual(calls, []);
});

test('every prepared answer stays offline for guests and players with an active session', async t => {
  const calls = mock(t, () => { throw new Error('offline'); });
  for (const changes of [{ session: null }, { sessionUntil: 'malformed' }, { sessionUntil: '2020-01-01T00:00:00Z' }, { cryptoReady: false }, {}]) {
    const client = createPipClient({ ...adult(), ...changes }, () => true);
    for (const { id, question, answer, next } of PIP_FAQ) {
      assert.deepEqual(await client.ask(question), { answer, next });
      assert.deepEqual(await client.ask(question, () => true, id), { answer, next });
    }
    assert.equal((await client.ask('Who are you, Pip?')).answer, PIP_FAQ[0].answer);
  }
  assert.deepEqual(calls, []);
});

test('the base allowance has no wallet prerequisites, even when a grant is also offered', async t => {
  const calls = mock(t, path => path === 'credits' ? { ...balance(true, 3), limit: 3, granted: false, canGrant: true } :
    { reply: 'Use Bigger and slower.', remaining: 2 });
  const player = { ...adult(), cryptoReady: false };
  const ops = wallet(t);
  const client = createPipClient(player, () => true);
  await client.refresh();
  assert.equal(client.state(), 'active');
  assert.equal(client.canGrant, true);
  await client.refresh('keplr');
  assert.deepEqual(ops, []);
  assert.equal((await client.ask('How do I make the text bigger?')).answer, 'Use Bigger and slower.');
  assert.equal(client.remaining, 2);
  assert.deepEqual(calls.map(c => c.path), ['credits', 'chat']);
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
    { reply: fixed.answer, topic: fixed.id, next: fixed.next, remaining: 4 }, { reply: 'B', remaining: 0 }];
  const calls = mock(t, path => path === 'credits' ? balance(true) : answers.shift());
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  await client.ask('First');
  await client.ask('Filtered');
  await client.ask('Fallback');
  assert.equal((await client.ask(fixed.question)).next, fixed.next);
  assert.equal(calls.length, 4);
  assert.equal((await client.ask('A new wording for a known question')).answer, fixed.answer);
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

test('pasting any translated question stays free and only a new question refreshes yesterday’s balance', async t => {
  let reads = 0;
  const calls = mock(t, path => path === 'credits' ?
    (++reads === 1 ? { ...balance(true, 0), day: '2024-01-01' } : balance(true, 1)) :
    { reply: 'Use Bigger and slower.', remaining: 0 });
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  for (const { question, answer, next } of PIP_FAQ) {
    for (const [locale, text] of Object.entries(inEveryLanguage(question))) {
      assert.deepEqual(await client.ask(text), { answer, next }, locale);
    }
  }
  assert.equal(calls.length, 1);
  const first = 'A message composed while out of live turns';
  assert.ok((await client.ask(first)).answer);
  assert.deepEqual(calls.map(c => c.path), ['credits', 'credits']);
  assert.equal(client.remaining, 1);
  assert.equal((await client.ask('Can you help me make this screen larger?')).answer, 'Use Bigger and slower.');
  assert.equal(JSON.stringify(calls).includes(first), false);
  assert.deepEqual(calls.map(c => c.path), ['credits', 'credits', 'chat']);
  assert.equal(client.remaining, 0);
});

test('a live question already expected to go online uses the refreshed day once', async t => {
  let reads = 0;
  const calls = mock(t, path => path === 'credits' ?
    (++reads === 1 ? { ...balance(true, 1), day: '2024-01-01' } : balance(true, 3)) :
    { reply: 'Use Bigger and slower.', remaining: 2 });
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  assert.equal((await client.ask('How do I make the letters larger?')).answer, 'Use Bigger and slower.');
  assert.deepEqual(calls.map(c => c.path), ['credits', 'credits', 'chat']);
  assert.equal(client.remaining, 2);
});

test('the client distinguishes the registered allowance from a verified daily total', () => {
  const ordinary = { ...balance(true, 1), limit: 1, granted: false, canGrant: true };
  const raised = { ...ordinary, limit: 5, granted: true, canGrant: false };
  for (const sample of [ordinary, raised, { ...ordinary, limit: 3, remaining: 0 }, { ...ordinary, active: false, limit: 0, remaining: 0 }]) {
    assert.equal(SHAPES.pipCredits(sample), true);
  }
  for (const bad of [{ ...ordinary, remaining: 2 }, { ...ordinary, active: false }, { ...ordinary, limit: 4 },
    { ...ordinary, granted: 'yes' }, { ...ordinary, canGrant: undefined }, { ...ordinary, enabled: false },
    { ...raised, limit: 3 }, { ...raised, granted: false }, { ...raised, canGrant: true }]) {
    assert.equal(SHAPES.pipCredits(bad), false);
  }
});

test('a shared pause keeps new questions local until a fresh check and never includes them later', async t => {
  const ordinary = { ...balance(true, 3), limit: 3, granted: false, canGrant: true };
  const ops = wallet(t);
  let live = 0;
  const calls = mock(t, path => path === 'credits' ? ordinary : ++live === 1 ?
    { reply: null, voiceless: { until: '2027-01-01' }, remaining: 3 } : { reply: 'All clear.', remaining: 2 });
  const client = createPipClient(adult(), () => true);
  await client.refresh();
  assert.equal((await client.ask('Can we try a different game?')).resting, '2027-01-01');
  assert.equal(client.remaining, 3);
  assert.equal(client.state(), 'unavailable');
  assert.equal(client.canGrant, false);
  await client.ask('A question during the pause');
  await client.refresh('keplr');
  assert.equal((await client.ask(PIP_FAQ[0].question)).answer, PIP_FAQ[0].answer);
  assert.deepEqual(calls.map(c => c.path), ['credits', 'chat']);
  assert.deepEqual(ops, []);
  await client.refresh();
  assert.equal(client.state(), 'active');
  assert.equal((await client.ask('Can we play again?')).answer, 'All clear.');
  assert.deepEqual(calls.at(-1).body.messages, [{ from: 'you', text: 'Can we play again?' }]);
});
