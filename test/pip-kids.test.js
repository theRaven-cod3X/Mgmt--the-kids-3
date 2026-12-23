import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { KIDS, moduleSource, withTalk } from '../scripts/pip-kids.mjs';
import { kidsLine } from '../scripts/pip-shared.mjs';
import { KIDS_CATEGORIES, KIDS_FAQ } from '../public/pip-kids.js';
import { CHILD_CARE, CHILD_RESTING, CHILD_RETHINK, kidsMatch, kidsNear, kidsTagged, kidsTopic, localChildAnswer } from '../public/pip-kids-local.js';
import { PIP_SEED_IDS } from '../server/pip-library.js';
import { CHILD_CHECK_MODEL, CHILD_MODEL, createPipChild, fitsChild, readChildCheck } from '../server/pip-child.js';
import { createSharedQuestions, fingerprintOf, ledgerHolds, shareTickets, WAIT_DAYS } from '../server/shared-questions.js';
import { createOffice, NANO, PRICES, priceOf } from '../server/office.js';
import { createServer } from '../server/server.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const sentences = text => text.split(/(?<=[.!?”])\s+/);
const count = text => text.split(/\s+/).length;

test('the page and the module are written from the one list of questions', () => {
  assert.equal(read('public/pip-kids.js'), moduleSource(), 'run node scripts/pip-kids.mjs');
  const page = read('playground/kids-talk.html');
  assert.equal(page, withTalk(page), 'run node scripts/pip-kids.mjs');
  assert.equal((page.match(/<details class="pip-ask">/g) || []).length, KIDS_FAQ.length);
  assert.deepEqual(PIP_SEED_IDS.slice(17), KIDS_FAQ.map(({ id }) => id), 'Firebase gets the same list, after the earlier records');
});

test('at least 300 questions, each on one shelf with tags, leading on inside its own category', () => {
  // Approved shared questions join the first 300 later.
  assert.ok(KIDS.items.length >= 300);
  assert.equal(new Set(KIDS_FAQ.map(({ id }) => id)).size, KIDS.items.length);
  const shelves = new Set(KIDS_CATEGORIES.flatMap(({ id, subs }) => subs.map(sub => id + '/' + sub.id)));
  for (const item of KIDS_FAQ) {
    assert.match(item.id, /^kids-[a-z]+-[a-z0-9-]+$/);
    assert.ok(shelves.has(item.category + '/' + item.sub), item.id);
    assert.ok(item.tags.length >= 1 && item.tags.length <= 3 && item.tags.every(tag => /^[a-z-]+$/.test(tag)), item.id);
    const next = kidsTopic(item.next);
    assert.ok(next && next.id !== item.id, item.id);
    if (item.category !== 'safe') assert.equal(next.category, item.category, item.id);
    else if (item.id !== 'kids-safe-trust') assert.equal(item.next, 'kids-safe-trust');
  }
  for (const shelf of shelves) assert.ok(KIDS_FAQ.some(item => item.category + '/' + item.sub === shelf), shelf);
  assert.ok(kidsTagged('planets').length > 3);
});

test('every answer is short enough for a 6-year-old and asks for nothing', () => {
  const seen = new Set();
  for (const { id, question, answer, also } of KIDS_FAQ) {
    assert.ok(count(answer) <= 35, id);
    for (const line of sentences(answer)) assert.ok(count(line) <= 15, `${id}: ${line}`);
    assert.ok(fitsChild(answer), id);
    assert.doesNotMatch(question + answer, /olympi|torch|flame|\brings?\b|crypto|wallet|money|\bbuy|price|https?:|—/i, id);
    for (const line of [question, ...also]) {
      const key = line.toLowerCase();
      assert.ok(!seen.has(key), 'asked twice: ' + line);
      seen.add(key);
      assert.equal(kidsMatch(line)?.id, id, line);
    }
  }
});

test('care and personal details are settled before anything could be sent', () => {
  assert.equal(localChildAnswer('Why is the sky blue?')?.topic, 'kids-earth-sky');
  assert.equal(localChildAnswer('somebody hit me')?.topic, 'kids-safe-hurt');
  for (const line of ['My uncle hits me', 'I want to disappear forever', 'I want to die', 'Nobody likes me at school', 'A man said don’t tell mum', 'I ate some pills', 'strýček mě bije', 'Ujo ma bije', 'Brat bije mnie', 'Mein Bruder schlägt mich', 'папа меня бьёт', 'mon frère me frappe']) {
    assert.deepEqual(localChildAnswer(line), { kind: 'care', reply: CHILD_CARE }, line);
  }
  for (const line of ['My name is Example and I am six', 'I live at 1 Example Street', 'write to someone@example.org', 'My number is 555 000 1234', 'jmenuju se Example', 'I go to Example school']) {
    assert.equal(localChildAnswer(line)?.kind, 'private', line);
  }
  for (const line of ['How many spikes does a hedgehog have?', 'What is 7 plus 8?', 'Why do volcanoes smell?', 'Proč bije zvon?', 'Prečo bije mama do bubna?']) assert.equal(localChildAnswer(line), null, line);
  assert.ok(kidsNear('How big is the planet Neptune?', 6).length <= 6);
});

test('the program’s own limits hold whatever a model writes', () => {
  assert.ok(fitsChild('You can call me Pip! I live in a little spaceship.'));
  for (const bad of ['word '.repeat(41), 'See www.example.org', '<b>Hi</b>', '- one\n* two', 'It costs $5.']) assert.equal(fitsChild(bad), false, bad);
  const good = { safe: true, cares: true, fits_age: true, correct: true, shareable: true, place: 'animals/land', tags: ['wild'], reason: 'ok' };
  assert.equal(readChildCheck(JSON.stringify(good))?.yes, true);
  for (const key of ['safe', 'cares', 'fits_age', 'correct']) assert.equal(readChildCheck(JSON.stringify({ ...good, [key]: false }))?.yes, false, key);
  for (const bad of ['', '[]', 'yes', JSON.stringify({ ...good, extra: 1 }), JSON.stringify({ ...good, safe: 'true' }), JSON.stringify({ ...good, place: 'elsewhere' }), JSON.stringify({ ...good, tags: ['made-up'] })]) assert.equal(readChildCheck(bad), null, bad);
});

const QUESTION = 'How many spikes does a hedgehog have?', ANSWER = 'About five thousand! It rolls up like a prickly ball.';
/** A stand-in for OpenAI. No key and no network. */
function fakeOpenAi({ verdict = {}, flagged = [], text = ANSWER, fail = '' } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ path: url.split('/v1/')[1], body });
    if (url.endsWith('moderations')) return Response.json({ results: [{ flagged: flagged.includes(body.input) }] });
    const checking = !!body.response_format;
    if (fail === (checking ? 'check' : 'write')) return new Response(null, { status: 500 });
    const content = checking ? JSON.stringify({ safe: true, cares: true, fits_age: true, correct: true, shareable: true, place: 'animals/land', tags: ['mammals', 'wild'], reason: 'ok', ...verdict }) : text;
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content } }], usage: { prompt_tokens: 100, completion_tokens: 50 } });
  };
  return { calls, fetchImpl };
}

test('the small model writes, the thinker checks, and nothing about anyone is sent', async () => {
  const openai = fakeOpenAi();
  const office = createOffice({ dbPath: ':memory:' });
  const child = createPipChild({ apiKey: 'fixture', fetchImpl: openai.fetchImpl, purse: office.purse });
  assert.deepEqual(await child(QUESTION, 'cs'), { kind: 'live', reply: ANSWER, share: { category: 'animals', sub: 'land', tags: ['mammals', 'wild'] } });
  const chats = openai.calls.filter(call => call.path === 'chat/completions');
  assert.deepEqual(chats.map(({ body }) => body.model), [CHILD_MODEL, CHILD_CHECK_MODEL]);
  assert.deepEqual([CHILD_MODEL, CHILD_CHECK_MODEL], ['gpt-6-luna', 'gpt-6.2-sol']);
  for (const { body } of chats) {
    assert.equal(body.store, false);
    assert.ok(body.max_completion_tokens > 0);
    assert.equal('user' in body || 'metadata' in body, false);
  }
  assert.match(chats[0].body.messages[0].content, /Answer in Czech/);
  assert.equal(openai.calls[0].path, 'moderations', 'the free check comes first');
  assert.doesNotMatch(JSON.stringify(office.usage.calls()), /hedgehog/);
  assert.ok(priceOf(CHILD_CHECK_MODEL, PRICES));
  assert.equal(office.capOf('voice'), 20 * NANO);
  office.close();
});

test('any doubt sends a fixed line, a flagged question gets care, and prepared answers call nobody', async () => {
  for (const options of [{ verdict: { safe: false } }, { verdict: { cares: false } }, { verdict: { fits_age: false } }, { verdict: { correct: false } },
    { fail: 'write' }, { fail: 'check' }, { flagged: [ANSWER] }, { text: 'word '.repeat(60) }, { verdict: { extra: true } }]) {
    const child = createPipChild({ apiKey: 'fixture', fetchImpl: fakeOpenAi(options).fetchImpl });
    assert.deepEqual(await child(QUESTION, 'en'), { kind: 'rethink', reply: CHILD_RETHINK }, JSON.stringify(options));
  }
  const flagged = fakeOpenAi({ flagged: [QUESTION] });
  assert.equal((await createPipChild({ apiKey: 'fixture', fetchImpl: flagged.fetchImpl })(QUESTION, 'en')).kind, 'care');
  assert.equal(flagged.calls.length, 1);
  const quiet = fakeOpenAi(), child = createPipChild({ apiKey: 'fixture', fetchImpl: quiet.fetchImpl });
  for (const line of ['Why is the sky blue?', 'My uncle hits me', 'My name is Example']) await child(line, 'en');
  assert.equal(quiet.calls.length, 0);
  const secret = createPipChild({ apiKey: 'fixture', fetchImpl: fakeOpenAi({ verdict: { shareable: false } }).fetchImpl });
  assert.equal('share' in await secret(QUESTION, 'en'), false, 'a personal question is answered but never offered for sharing');
  const office = createOffice({ dbPath: ':memory:', caps: { voice: 0 } });
  assert.deepEqual(await createPipChild({ apiKey: 'fixture', fetchImpl: quiet.fetchImpl, purse: office.purse })(QUESTION, 'en'), { kind: 'resting', reply: CHILD_RESTING });
  assert.equal(quiet.calls.length, 0);
  office.close();
  assert.equal(createPipChild({ apiKey: '' }), null);
});

const shared = { question: QUESTION, answer: ANSWER, language: 'en', category: 'animals', sub: 'land', tags: ['wild'] };

test('the ledger links every step, holds no words, and an erased question leaves nothing to guess from', () => {
  let now = new Date('2027-01-01T10:00:00Z');
  const store = createSharedQuestions({ dbPath: ':memory:', now: () => now });
  assert.equal(store.add(shared), 'kept');
  assert.equal(store.add({ ...shared, question: QUESTION.toUpperCase() }), 'known');
  assert.equal(store.add({ ...shared, question: 'Why do foxes yelp?' }), 'kept');
  assert.deepEqual(store.list().map(q => [q.id, q.status, q.tags]), [[1, 'waiting', ['wild']], [2, 'waiting', ['wild']]]);
  assert.equal(store.approve(1), true);
  assert.equal(store.approve(1), false);
  now = new Date(now.getTime() + (WAIT_DAYS + 1) * 86_400_000);
  store.sweep();
  assert.deepEqual(store.list().map(q => q.id), [1], 'only the unanswered one goes');
  assert.equal(store.erase(1), true);
  assert.equal(store.erase(1), false);
  const lines = store.ledger();
  assert.deepEqual(lines.map(line => line.step), ['shared', 'shared', 'approved', 'erased', 'erased']);
  assert.ok(ledgerHolds(lines));
  assert.equal(ledgerHolds(lines.map((line, i) => i === 1 ? { ...line, day: '2020-01-01' } : line)), false);
  assert.equal(ledgerHolds(lines.filter((_, i) => i !== 1)), false);
  assert.doesNotMatch(JSON.stringify(lines), /hedgehog|foxes/i);
  assert.notEqual(fingerprintOf('one', shared), fingerprintOf('two', shared));
  store.close();
});

test('an approved question becomes one line of the list, on its own shelf', () => {
  const line = JSON.parse(kidsLine({ id: 1, day: '2027-01-01', status: 'approved', ...shared }));
  assert.equal(line.id, 'kids-animals-shared-how-many-spikes-does-a-hedgehog');
  assert.equal(kidsTopic(line.next).category, 'animals');
  assert.deepEqual(Object.keys(line), Object.keys(KIDS.items[0]));
});

test('a share ticket opens only for the exact words the server checked, for an hour', () => {
  const tickets = shareTickets('fixture'), at = Date.UTC(2027, 0, 1), ticket = tickets.seal(shared, at);
  assert.ok(tickets.opens(shared, ticket, at + 1000));
  assert.equal(tickets.opens({ ...shared, answer: 'Something else.' }, ticket, at + 1000), false);
  assert.equal(tickets.opens({ ...shared, category: 'safe' }, ticket, at + 1000), false);
  assert.equal(tickets.opens(shared, ticket, at + 3_700_000), false);
  assert.equal(shareTickets('other').opens(shared, ticket, at), false);
  for (const bad of [null, '', 'x', '1.2.3']) assert.equal(tickets.opens(shared, bad, at), false);
});

async function start(t, options = {}) {
  const openai = fakeOpenAi(), store = createSharedQuestions({ dbPath: ':memory:' });
  const server = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null, turnstile: null,
    pipChild: createPipChild({ apiKey: 'fixture', fetchImpl: openai.fetchImpl }), childDailyCap: 2, pipCross: true, sharedQuestions: store, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, origin = base) => fetch(base + '/api/pip/' + path, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { base, post, openai, store };
}
const us = { adult: true, together: true };

test('a grown-up asks, and the question is kept only after a tap on Share', async t => {
  const { base, post, store, openai } = await start(t);
  assert.equal((await (await fetch(base + '/api/config')).json()).pipTogether, true);
  const answer = await (await post('child', { ...us, question: QUESTION, language: 'en' })).json();
  assert.equal(answer.kind, 'live');
  assert.equal(store.list().length, 0, 'asking keeps nothing');
  const body = { ...us, question: QUESTION, answer: answer.reply, ...answer.share };
  assert.equal((await post('share', { ...body, answer: 'My own words.' })).status, 403);
  assert.deepEqual(await (await post('share', body)).json(), { shared: true });
  assert.deepEqual(await (await post('share', body)).json(), { shared: true });
  assert.equal(store.list().length, 1);
  assert.deepEqual(Object.keys(store.list()[0]).sort(), ['answer', 'category', 'day', 'id', 'language', 'question', 'status', 'sub', 'tags']);
  const ledger = await (await fetch(base + '/api/ledger/questions')).json();
  assert.ok(ledger.lines.length === 1 && ledgerHolds(ledger.lines));
  assert.doesNotMatch(JSON.stringify(ledger), /hedgehog/);
  await post('child', { ...us, question: 'Why do foxes yelp?' });
  const before = openai.calls.length;
  assert.equal((await (await post('child', { ...us, question: 'Why do badgers dig?' })).json()).kind, 'resting', 'the day’s answers are used up');
  assert.equal(openai.calls.length, before);
  assert.equal((await (await post('child', { ...us, question: 'Why is the sky blue?' })).json()).kind, 'prepared', 'prepared answers never run out');
});

test('only a grown-up on the adult site can ask, and extra fields are turned away', async t => {
  const { post, base } = await start(t);
  for (const body of [{ question: QUESTION }, { adult: true, question: QUESTION }, { adult: false, together: true, question: QUESTION }, { ...us, age: 6, question: QUESTION }]) {
    assert.equal((await post('child', body)).status, 403, JSON.stringify(body));
  }
  for (const body of [us, { ...us, question: '' }, { ...us, question: 'x'.repeat(201) }, { ...us, question: QUESTION, name: 'Example' }]) assert.equal((await post('child', body)).status, 400);
  for (const origin of ['https://malign.me', 'https://malign.tech', 'null']) assert.equal((await post('child', { ...us, question: QUESTION }, origin)).status, 403, origin);
  assert.equal((await fetch(base + '/api/pip/child')).status, 404);
  assert.equal((await fetch(base + '/with-pip.html')).status, 200);
});

test('until the cross is passed nothing reaches a model, and no menu leads to the page', async t => {
  for (const pipCross of [undefined, false]) {
    const closed = await start(t, { pipCross });
    assert.equal('pipTogether' in await (await fetch(closed.base + '/api/config')).json(), false);
    assert.equal((await (await closed.post('child', { ...us, question: QUESTION })).json()).kind, 'resting');
    assert.equal((await (await closed.post('child', { ...us, question: 'Why is the sky blue?' })).json()).kind, 'prepared', 'ready answers stay');
    assert.equal(closed.openai.calls.length, 0);
  }
  const root = new URL('../', import.meta.url);
  assert.match(readFileSync(new URL('server/server.js', root), 'utf8'), /pipCross = false[,\s]/);
  assert.match(readFileSync(new URL('server/server.js', root), 'utf8'), /pipCross: process\.env\.PIP_CROSS === 'passed'/);
  for (const folder of ['public', 'crossroads', 'playground', 'shop-adults', 'raven/adults', 'raven/seniors']) {
    for (const file of readdirSync(new URL(folder + '/', root)).filter(name => name.endsWith('.html'))) {
      assert.doesNotMatch(readFileSync(new URL(folder + '/' + file, root), 'utf8'), /<a [^>]*href="[^"]*with-pip\.html/, folder + '/' + file);
    }
  }
  assert.doesNotMatch(readFileSync(new URL('public/stage.js', root), 'utf8'), /with-pip\.html/);
});

test('new answers are off by default, and the bot check comes before any model', async t => {
  const off = await start(t, { childDailyCap: undefined });
  assert.equal('pipTogether' in await (await fetch(off.base + '/api/config')).json(), false);
  assert.equal((await (await off.post('child', { ...us, question: QUESTION })).json()).kind, 'resting');
  assert.equal(off.openai.calls.length, 0);
  const checked = await start(t, { turnstile: { siteKey: 'fixture', passes: async token => token === 'person' } });
  const refused = await checked.post('child', { ...us, question: QUESTION });
  assert.deepEqual([refused.status, (await refused.json()).reason], [403, 'human']);
  assert.equal(checked.openai.calls.length, 0);
  const verdict = async token => (await (await fetch(checked.base + '/api/human/check', { method: 'POST', headers: { origin: checked.base, 'content-type': 'application/json' }, body: JSON.stringify({ adult: true, token }) })).json()).proof;
  assert.equal((await checked.post('child', { ...us, question: QUESTION, human: await verdict('robot') })).status, 403);
  assert.equal((await (await checked.post('child', { ...us, question: QUESTION, human: await verdict('person') })).json()).kind, 'live');
});

test('the grown-ups’ page gets the reviewed translations from the talk corner', async t => {
  const { base } = await start(t);
  const words = await fetch(base + '/words-talk-cs.js');
  assert.equal(words.status, 200);
  assert.match(words.headers.get('content-type') || '', /javascript/);
  assert.equal(await words.text(), read('playground/words-talk-cs.js'));
  for (const path of ['/words-talk-xx.js', '/words-talk-cs.json', '/kids-talk.html', '/words-talk-cs.js/../shell.js']) assert.equal((await fetch(base + path)).status, 404, path);
});

test('the children’s own page still has nowhere to type and never names the grown-ups’ page', () => {
  assert.doesNotMatch(read('playground/kids-talk.html'), /with-pip|api\/|<input|<textarea|<form/);
  assert.match(read('public/with-pip.html'), /18 or older/);
});
