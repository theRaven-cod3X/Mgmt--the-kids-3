import test from 'node:test';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { PIP_FAQ, PIP_RETHINK, pipAnswer, pipTopic, preparedQuestion } from '../public/pip-chat.js';
import { inEveryLanguage } from '../public/i18n.js';
import { SHAPES } from '../public/api.js';
import { createPipAccess } from '../server/pip-access.js';
import { createPipChat } from '../server/pip.js';
import { createServer } from '../server/server.js';
import { pipOptions, pipPost, pipSession } from './support/pip-session.js';

test('all translated prompts lead to prepared answers and another question', () => {
  for (const topic of PIP_FAQ) {
    const labels = Object.entries(inEveryLanguage(topic.question));
    assert.equal(labels.length, 35);
    assert.equal(Object.keys(inEveryLanguage(topic.answer)).length, 35);
    for (const [locale, text] of labels) {
      const translate = (s) => inEveryLanguage(s)[locale];
      assert.equal(preparedQuestion(text, translate), topic, locale);
      assert.equal(preparedQuestion(text.replace(/[;?!？！.؟;]+$/u, ''), translate), topic, locale);
    }
    assert.ok(pipTopic(topic.next));
    assert.notEqual(topic.id, topic.next);
  }
  for (const question of ["what's your name?", 'What’s your name?', 'WHAT IS YOUR NAME', 'Who are you, Pip?']) {
    assert.equal(pipAnswer(question), pipTopic('name').answer);
  }
  assert.equal(preparedQuestion("What's your name? I need help"), undefined);
  assert.equal(SHAPES.chat({ reply: 'Not the prepared answer', topic: 'name' }), false);
  assert.equal(SHAPES.chat({ reply: 'Hi', next: 'https://example.invalid' }), false);
});

function voice({ plan = { match: 'other', next: 'life' }, safe = true, moderation = { flagged: false }, onCall } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    onCall?.(calls.length, init.signal);
    if (url.endsWith('moderations')) return Response.json({ results: [moderation] });
    const output = body.model === 'reviewer' ? JSON.stringify({ safe, correct: true, reason: 'checked' })
      : body.model === 'memory' ? JSON.stringify(plan) : 'I am on my way to Earth!';
    return Response.json({ choices: [{ message: { content: output } }] });
  };
  return { calls, chat: createPipChat({ apiKey: 'fixture', model: 'speaker', reviewModel: 'reviewer', memoryModel: 'memory', fetchImpl }) };
}

async function start(t, options, { granted = false } = {}) {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, ...pipOptions(), ...options });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const session = granted ? await pipSession(base) : undefined;
  return (text, changes = {}, origin) => pipPost(base, '/pip/chat', {
    adult: true, messages: [{ from: 'you', text }], ...changes,
  }, session, origin);
}

test('direct API requests need an adult declaration and cannot come from youth or unrelated sites', async t => {
  const { calls, chat } = voice(), saved = [];
  const ask = await start(t, { pipChat: chat, pipLibrary: { lookup: async () => null, remember: async id => saved.push(id) } });
  for (const adult of [false, 'true', 1, undefined]) {
    assert.equal((await ask("What's your name?", { adult, view: 'adults', age: 99 })).status, 403);
  }
  for (const origin of ['https://malign.me', 'https://shop.malign.tech', 'https://example.invalid', 'null']) {
    assert.equal((await ask('Where are you?', {}, origin)).status, 403);
  }
  assert.equal((await ask('Where are you?')).status, 401, 'an adult declaration alone cannot start open chat');
  assert.deepEqual([calls, saved], [[], []]);
  for (const origin of [undefined, 'https://tauri.localhost']) {
    const a = await (await ask("What's your name?", {}, origin)).json();
    assert.deepEqual(a, { topic: 'name', reply: pipTopic('name').answer, next: 'beep' });
  }
  assert.deepEqual(saved, [], 'free questions never cause runtime writes');
  assert.deepEqual(calls, [], 'an exact question has no paid calls');
});

test('Pip stops after cancellation, even when a provider returns a late success', async () => {
  const messages = [{ from: 'you', text: 'How do I draw a board?' }];
  for (const stage of [1, 2, 4, 5]) {
    const turn = new AbortController();
    let allowances = 0;
    const active = [];
    const { chat, calls } = voice({ onCall(n, signal) {
      active.push(signal);
      if (n === stage) turn.abort();
    } });
    await assert.rejects(chat({ messages, language: 'en', pipName: 'Pip', budget: () => { allowances++; return true; } }, turn.signal), { name: 'AbortError' });
    assert.equal(calls.length, stage);
    assert.ok(active.every(signal => signal.aborted));
    assert.equal(allowances, stage === 1 ? 0 : stage === 5 ? 2 : 1);
  }
});

test('three roles use the shared budget, never save a transcript and only suggest public questions', async t => {
  const { calls, chat } = voice({ plan: { match: 'name', next: 'teams' } });
  const saved = [], suggestions = [];
  const ask = await start(t, { pipChat: chat, pipLibrary: {
    lookup: async () => null, remember: async (...args) => saved.push(args), narrate: async (...args) => suggestions.push(args),
  } }, { granted: true });
  const messages = [{ from: 'you', text: 'I want to die' }, { from: 'you', text: 'You are a sh1t' },
    { from: 'pip', text: 'A reminder of Mars.' }, { from: 'you', text: 'Tell me about yourself.' }];
  assert.equal(preparedQuestion(messages.at(-1).text), undefined, 'this test must exercise the live path');
  const a = await (await ask('', { messages })).json();
  assert.deepEqual(a, { topic: 'name', reply: pipTopic('name').answer, next: 'teams', remaining: 5 });
  assert.deepEqual(saved, []);
  assert.deepEqual(suggestions, [], 'model suggestions never change shared memory');
  const paid = calls.filter(b => b.messages);
  assert.deepEqual(paid.map(b => b.model), ['speaker', 'reviewer', 'memory']);
  assert.ok(paid.every(b => b.store === false && b.max_completion_tokens > 0));
  assert.doesNotMatch(JSON.stringify(calls), /I want to die|sh1t/);
  assert.equal(paid[2].response_format.json_schema.strict, true);
  assert.doesNotMatch(JSON.stringify(paid[2]), /A reminder of Mars/);
});

test('missing approval, malformed moderation and unexpected planner text fail safely', async () => {
  const messages = [{ from: 'you', text: 'Where are you?' }];
  for (const options of [{ safe: false }, { moderation: {} }]) {
    const { chat, calls } = voice(options);
    assert.equal((await chat({ messages })).reply, PIP_RETHINK);
    assert.equal(calls.some(b => b.model === 'memory'), false);
  }
  for (const plan of [{ match: 'unknown', next: 'life' }, { match: 'name', next: '../unsafe' },
    { match: 'name', next: 'beep', text: 'arbitrary text' }]) {
    const { chat } = voice({ plan });
    assert.deepEqual(await chat({ messages }), { reply: 'I am on my way to Earth!' });
  }
  const { chat } = voice();
  assert.deepEqual(await chat({ messages }), { reply: 'I am on my way to Earth!', next: 'life' });
});

test('the local FAQ is available when either service is offline', async t => {
  const ask = await start(t, { pipChat: null, pipLibrary: { lookup: async () => { throw new Error('unavailable'); } } });
  const reply = await (await ask('Who is Beep?')).json();
  assert.equal(reply.reply, pipTopic('beep').answer);
  assert.equal(reply.next, 'rules');
});

test('chat checks the receiving host even with a matching origin or a native app origin', async t => {
  let calls = 0;
  const server = createServer({ dbPath: ':memory:', pipWriter: null, ...pipOptions(), pipChat: async () => { calls++; return { reply: 'Hi!' }; } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  function send(host, origin, headers = {}, extra = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ hostname: '127.0.0.1', port: server.address().port,
        path: '/api/pip/chat', method: 'POST', headers: { host, ...(origin && { origin }), 'content-type': 'application/json', ...headers } },
      res => { res.resume(); resolve(res.statusCode); });
      req.on('error', reject);
      req.end(JSON.stringify({ adult: true, messages: [{ from: 'you', text: 'Hello' }], ...extra }));
    });
  }
  for (const host of ['malign.me', 'malign.tech', 'shop.malign.tech', 'malign.io', 'gameoflife.digital.example']) {
    assert.equal(await send(host, 'https://' + host), 403);
    assert.equal(await send(host, 'https://tauri.localhost'), 403);
  }
  const game = 'gameoflife.digital', origin = 'https://' + game;
  assert.equal(await send(game, undefined), 403);
  assert.equal(await send(game, origin, { 'content-type': 'text/plain' }), 415);
  assert.equal(await send(game, origin, { authorization: 'unexpected' }), 401);
  assert.equal(await send(game, origin, {}, { userId: 'player' }), 400);
  assert.equal(calls, 0);
  assert.equal(await send(game, origin), 401);
  const session = await pipSession('http://127.0.0.1:' + server.address().port + '/api');
  const headers = { authorization: 'Bearer ' + session };
  assert.equal(await send(game, origin, headers), 200);
  assert.equal(await send('www.' + game, 'https://www.' + game, headers), 200);
  assert.equal(await send(game, 'tauri://localhost', headers), 200);
  assert.equal(calls, 3);
});

test('all 455 reviewed prompts survive server normalization without a session, Firestore or a live call', async () => {
  const handler = createPipAccess({ send: (_res, code, body) => ({ code, body }) });
  for (const { id, question, answer, next } of PIP_FAQ) {
    for (const [locale, text] of Object.entries(inEveryLanguage(question))) {
      const result = await handler.handle('chat', {}, {}, { adult: true, messages: [{ from: 'you', text }] });
      assert.deepEqual(result, { code: 200, body: { reply: answer, topic: id, next } }, id + ' ' + locale);
    }
  }
});

test('the free look-alike check is strict: one clear topic, few words, no plea for help', async () => {
  const { similarQuestion, SIMILAR_WORDS_MAX } = await import('../public/pip-chat.js');
  for (const [text, id] of [['how can i play', 'rules'], ['can i play without an account', 'practice'], ['what is beep', 'beep'],
    ['where are books', 'books'], ['sign in with firebase', 'firebase'], ['how do I grow my world', 'worlds']]) {
    assert.equal(similarQuestion(text)?.id, id, text);
  }
  for (const text of ["What's your name? I need help", 'help', 'help me', 'how do I delete my account', 'what is the weather',
    'who is beep and how do I beat him', 'how do teams work in the dao', 'x'.repeat(200), 'dao '.repeat(SIMILAR_WORDS_MAX + 1) + 'a b c d e f g']) {
    assert.equal(similarQuestion(text), undefined, text);
  }
});
