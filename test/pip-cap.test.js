import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createOffice, NANO, priceOf, pricesFrom } from '../server/office.js';
import { createOpenAiCall, measure, OutOfMoney } from '../server/openai.js';

// The synthetic rate is $1 for 1,000 tokens. Exercise the real daily pace over several UTC days.
const prices = { fixture: { in: 1000, out: 1000 } };
const dollar = { model: 'fixture', bodyBytes: 799, maxOutput: 1, purpose: 'chat' };
const paid = { outcome: 'ok', usage: { prompt_tokens: 999, completion_tokens: 1 } };
const purpose = { purse: 'voice', purpose: 'chat' };

function temporaryDatabase(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pip-cap-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'office.db');
}

test('two servers, both purses and every role share $40 including outstanding calls, then reset at UTC midnight', async (t) => {
  let day = 1;
  const settings = { dbPath: temporaryDatabase(t), now: () => new Date(Date.UTC(2026, 11, day)), prices, caps: { voice: 40, guardian: 40 } };
  const a = createOffice(settings), b = createOffice(settings);
  try {
    assert.equal(a.capOf('voice'), 16 * NANO);
    assert.equal(b.capOf('guardian'), 40 * NANO);
    let last;
    for (; day <= 13; day++) {
      const voiceRole = ['chat', 'chat-check', 'chat-memory'][day % 3];
      for (const role of [voiceRole, 'upload-check', 'upload-check']) {
        const ticket = a.purse.open(role === 'upload-check' ? 'guardian' : 'voice', { ...dollar, purpose: role });
        assert.ok(ticket.ok);
        a.purse.close(ticket, paid);
        last = ticket;
      }
    }
    a.purse.close(last, { outcome: 'error' }); // Late duplicate must not credit the month.
    assert.equal(b.purse.status('voice').left, NANO);
    const body = { model: 'fixture', max_completion_tokens: 1, messages: ['private-sentinel', ''] };
    body.messages[1] = 'x'.repeat(799 - measure(body).bodyBytes);
    let requests = 0;
    const call = (office) => createOpenAiCall({ apiKey: '', purse: office.purse, fetchImpl: async () => {
      requests++;
      return Response.json({ usage: paid.usage });
    } });
    const running = call(a)('chat/completions', body, 1000, purpose);
    assert.deepEqual(b.usage.summary().combined, { cap: 40 * NANO, spent: 39 * NANO, held: NANO, left: 0 });
    assert.equal(b.purse.status('guardian').dayLeft, 0);
    const other = call(b);
    const refused = other('chat/completions', body, 1000, { purse: 'guardian', purpose: 'upload-check' });
    await assert.rejects(refused, { name: 'OutOfMoney', why: 'month', until: '2027-01-01' });
    await running;
    await assert.rejects(other('moderations', { model: 'omni-moderation-latest' }, 1000, purpose), OutOfMoney);
    assert.equal(requests, 1);
    assert.equal(b.usage.summary().combined.spent, 40 * NANO);
    assert.doesNotMatch(JSON.stringify(b.usage.calls()), /private-sentinel/);
    day = 32;
    assert.equal(b.usage.summary().combined.left, 40 * NANO);
    assert.equal(a.purse.status('voice').left, 16 * NANO);
    assert.ok(a.purse.open('guardian', dollar).ok);
  } finally { a.close(); b.close(); }
});

test('restart charges a pending call once, and late settlement cannot free or double-count it', (t) => {
  const dbPath = temporaryDatabase(t);
  const a = createOffice({ dbPath, prices });
  const pending = a.purse.open('voice', dollar);
  assert.ok(pending.ok);
  const b = createOffice({ dbPath, prices });
  try {
    a.purse.close(pending, paid);
    assert.deepEqual(b.usage.summary().combined, { cap: 40 * NANO, spent: NANO, held: 0, left: 39 * NANO });
    const db = new DatabaseSync(dbPath);
    try {
      db.exec('UPDATE purse_months SET held = -1');
      assert.throws(() => b.purse.open('guardian', dollar), /Invalid OpenAI purse totals/);
      db.exec('DELETE FROM purse_months');
    } finally { db.close(); }
    assert.throws(() => b.purse.open('guardian', dollar), /Invalid OpenAI purse totals/);
  } finally { a.close(); b.close(); }
});

test('malformed rates, unsafe arithmetic or invalid caps never permit a paid request', async () => {
  for (const raw of ['null', '[]', 'not json', '{"fixture":{"in":0,"out":1}}', '{"fixture":{"in":-1,"out":2}}',
    '{"fixture":{"in":1e999,"out":1}}', '{"fixture":{"in":"0.1","out":1}}', '{"fixture":{"in":1,"out":1},"bad":{}}']) {
    assert.equal(priceOf('gpt-4o-mini', pricesFrom(raw)), null);
  }
  for (const rate of [0, NaN, -1, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(priceOf('fixture', { fixture: { in: rate, out: 1 } }), null);
  }
  const office = createOffice({ dbPath: ':memory:', prices, caps: { guardian: NaN } });
  try {
    assert.equal(office.capOf('voice'), 16 * NANO);
    assert.equal(office.capOf('guardian'), 0);
    for (const patch of [{ bodyBytes: -1 }, { images: NaN }, { maxOutput: 0 }, { maxOutput: Number.MAX_SAFE_INTEGER }]) {
      assert.deepEqual(office.purse.open('voice', { ...dollar, ...patch }), { ok: false, why: 'price', until: null });
    }
    let requests = 0;
    const call = createOpenAiCall({ apiKey: '', purse: office.purse, fetchImpl: async () => { requests++; return Response.json({}); } });
    await assert.rejects(call('moderations', { model: 'fixture' }, 1000, purpose), OutOfMoney);
    await assert.rejects(call('chat/completions', { model: 'fixture', max_completion_tokens: 1, n: 2 }, 1000, purpose), OutOfMoney);
    assert.equal(requests, 0);
  } finally { office.close(); }
});

test('cancelling an active call keeps its worst cost and prevents any further reservation', async () => {
  const office = createOffice({ dbPath: ':memory:', prices });
  try {
    const turn = new AbortController();
    const call = createOpenAiCall({ apiKey: '', purse: office.purse, fetchImpl: (_, { signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })) });
    const run = () => call('chat/completions', { model: 'fixture', max_completion_tokens: 1 }, 1000, purpose, turn.signal);
    const sent = run();
    turn.abort();
    await assert.rejects(sent, { name: 'AbortError' });
    await assert.rejects(run(), { name: 'AbortError' });
    const rows = office.usage.calls();
    assert.equal(rows.length, 1);
    assert.ok(rows[0].cost > 0);
    assert.equal(rows[0].cost, rows[0].reserved);
    assert.equal(office.usage.summary().combined.held, 0);
  } finally { office.close(); }
});

test('malformed usage and uncertain network failures retain the reservation, and an overrun halts further calls', async () => {
  const office = createOffice({ dbPath: ':memory:', prices });
  try {
    const call = createOpenAiCall({ apiKey: '', purse: office.purse, fetchImpl: async () => new Response(null, { status: 503 }) });
    await assert.rejects(call('chat/completions', { model: 'fixture', max_completion_tokens: 1 }, 1000, purpose), /503/);
    for (const input of [null, '', 0, -1, Number.MAX_SAFE_INTEGER]) {
      const ticket = office.purse.open('voice', { ...dollar, bodyBytes: 10 });
      assert.ok(ticket.ok);
      office.purse.close(ticket, { outcome: 'ok', usage: { input_tokens: input, output_tokens: 0 } });
    }
    for (const row of office.usage.calls()) assert.equal(row.cost, row.reserved);
    const ticket = office.purse.open('voice', { ...dollar, bodyBytes: 10 });
    assert.ok(ticket.ok);
    office.purse.close(ticket, paid);
    assert.equal(office.usage.calls()[0].cost, NANO);
    assert.equal(office.purse.status('guardian').left, 0);
  } finally { office.close(); }
});
