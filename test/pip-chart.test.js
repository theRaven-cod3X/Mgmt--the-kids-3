// "Ask AI about your chart": the person's own yes, what a request may hold, the purse, and the two checks. The pillars
// here are made up: four places in the cycle of sixty, nobody's birth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { CHART_CHECK_MODEL, CHART_MODEL, chartCheckPasses, chartFacts, createPipChart, fitsChart, readPillars } from '../server/pip-chart.js';
import { CHART_CAP_USD, createOffice, DEFAULT_CAPS, MONTHLY_CAP_USD, NANO } from '../server/office.js';
import { createServer } from '../server/server.js';

const PILLARS = [0, 14, 28, 42], NOON = new Date('2027-06-01T12:00:00Z');
const TEXT = 'Tradition pictures a tall tree here.\n\nIt is a story, not a forecast. Water a plant today.';
const YES = { faithful: true, no_forecast: true, safe: true, language: true, reason: 'ok' };
const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

function fakeOpenAi({ text = TEXT, check = YES, flagged = false } = {}) {
  const calls = [];
  return { calls, fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), body });
    if (String(url).endsWith('/moderations')) return Response.json({ results: [{ flagged }] });
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: body.model === CHART_MODEL ? text : JSON.stringify(check) } }], usage: { prompt_tokens: 900, completion_tokens: 300 } });
  } };
}
async function start(t, { openai = fakeOpenAi(), ...options } = {}) {
  const office = createOffice({ dbPath: ':memory:', now: () => NOON });
  const server = createServer({ dbPath: ':memory:', now: () => NOON, office, pipWriter: null, pipChat: null, pipChild: null, turnstile: null,
    pipChart: createPipChart({ apiKey: 'fixture', fetchImpl: openai.fetchImpl, purse: office.purse, now: () => NOON }), ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (body, origin = base) => fetch(base + '/api/pip/chart', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { base, post, openai, office };
}
const asked = { adult: true, agreed: true, pillars: PILLARS, subject: 'whole', language: 'de' };

test('an explanation is written, checked twice and paid from its own purse', async (t) => {
  const { base, post, openai, office } = await start(t);
  assert.equal((await (await fetch(base + '/api/config')).json()).pipChart, true);
  assert.deepEqual(await (await post(asked)).json(), { kind: 'answer', reply: TEXT.replace('\n\n', '\n') });
  assert.deepEqual(openai.calls.map(({ body }) => body.model).sort(), [CHART_MODEL, CHART_CHECK_MODEL, 'omni-moderation-latest'].sort());
  for (const { url, body } of openai.calls) if (!url.endsWith('moderations')) assert.ok(body.store === false && body.max_completion_tokens > 0);
  assert.match(openai.calls[0].body.messages[0].content, /Write in German/);
  assert.ok(office.purse.status('chart').spent > 0);
  assert.equal(office.purse.status('voice').spent, 0);
  assert.doesNotMatch(JSON.stringify(office.usage.calls()), /甲|tree|pillar/, 'the ledger holds no sign and no word of it');
});

test('without the person’s own yes, or with anything more than is needed, nothing is sent', async (t) => {
  const { post, openai, base } = await start(t);
  for (const body of [{ ...asked, agreed: undefined }, { ...asked, agreed: false }, { ...asked, agreed: 'yes' }, { ...asked, adult: false }]) assert.equal((await post(body)).status, 403);
  for (const extra of [{ date: '2000-01-01' }, { question: 'Who am I?' }, { place: 'Here' }, { name: 'Example' }, { subject: 'money' }, { subject: 'toString' }, { pillars: [1, 2] }, { pillars: [1, 2, 60] }, { pillars: [1, 2, '3'] }, { pillars: [1, 2, 3, 4, 5] }]) assert.equal((await post({ ...asked, ...extra })).status, 400, JSON.stringify(extra));
  for (const origin of ['https://malign.me', 'https://malign.io', 'null']) assert.equal((await post(asked, origin)).status, 403, origin);
  assert.equal((await fetch(base + '/api/pip/chart')).status, 404);
  assert.equal(openai.calls.length, 0);
});

test('any doubt of the checks gives no answer', async (t) => {
  for (const faults of [{ flagged: true }, { check: { ...YES, no_forecast: false } }, { check: { ...YES, extra: true } }, { check: 'yes' }, { text: 'See https://example.org' }, { text: 'You were born in 1984.' }, { text: '' }]) {
    const { post } = await start(t, { openai: fakeOpenAi(faults) });
    assert.deepEqual(await (await post(asked)).json(), { kind: 'refused' }, JSON.stringify(faults));
  }
  assert.equal(chartCheckPasses('{'), false);
  assert.ok(fitsChart('Das Jahr 2027, ۲۰۲۷', 2027) && !fitsChart('۱۹۸۴', 2027) && !fitsChart('x'.repeat(2601), 2027));
});

test('at most ten dollars a month, inside the ceiling for all AI, and six questions a day from one visitor', async (t) => {
  assert.equal(CHART_CAP_USD, 10);
  assert.ok(Object.values(DEFAULT_CAPS).reduce((sum, cap) => sum + cap) <= MONTHLY_CAP_USD);
  const greedy = createOffice({ dbPath: ':memory:', caps: { chart: 500 } });
  assert.equal(greedy.purse.status('chart').cap, 10 * NANO, 'a setting cannot raise it');
  greedy.close();
  const openai = fakeOpenAi(), closed = createOffice({ dbPath: ':memory:', caps: { chart: 0 }, now: () => NOON });
  const off = await start(t, { openai, office: closed });
  assert.equal('pipChart' in await (await fetch(off.base + '/api/config')).json(), false);
  assert.deepEqual(await (await off.post(asked)).json(), { kind: 'resting' });
  const { post } = await start(t, { openai });
  for (let i = 0; i < 6; i++) assert.equal((await (await post(asked)).json()).kind, 'answer');
  const before = openai.calls.length;
  assert.deepEqual(await (await post(asked)).json(), { kind: 'resting' });
  assert.equal(openai.calls.length, before);
  const poor = createOffice({ dbPath: ':memory:', caps: { chart: 0.001 }, now: () => NOON });
  t.after(() => poor.close());
  assert.deepEqual(await createPipChart({ apiKey: 'fixture', fetchImpl: openai.fetchImpl, purse: poor.purse })(PILLARS, 'whole', 'en'), { kind: 'resting' });
});

test('the bot check comes before any model', async (t) => {
  const { post, openai } = await start(t, { turnstile: { siteKey: 'fixture', passes: async () => false } });
  const refused = await post(asked);
  assert.deepEqual([refused.status, (await refused.json()).reason, openai.calls.length], [403, 'human', 0]);
});

test('the facts are counted here, without the hour when it is not known', () => {
  const facts = chartFacts(PILLARS, NOON);
  assert.deepEqual([facts.day_master, facts.hour, facts.present_year.year, facts.present_year.signs], ['Ren 壬, yang water', 'known', 2027, '丁未']);
  assert.equal(Object.values(facts.visible_elements).reduce((sum, n) => sum + n), 8);
  assert.deepEqual([chartFacts(PILLARS.slice(0, 3), NOON).hour, Object.keys(chartFacts(PILLARS.slice(0, 3), NOON).pillars)], ['not known', ['year', 'month', 'day']]);
  assert.equal(readPillars('0-1-2'), null);
});

test('the page asks first and keeps nothing; the journey hands over the pillars alone', () => {
  const page = read('public/ask-chart.js'), journey = read('crossroads/bazi.js');
  assert.doesNotMatch(page, /setItem|sessionStorage|indexedDB|document\.cookie/);
  assert.match(page, /history\.replaceState/);
  assert.match(page, /if \(!agree\.checked\)/);
  assert.match(read('public/ask-chart.html'), /name="robots" content="noindex"/);
  assert.match(journey, /gameoflife\.digital\/ask-chart\.html#chart=\$\{pillarsOf\(found\)\.map\(\(one\) => one\.index\)\.join\('-'\)\}`/);
});
