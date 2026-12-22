import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createOffice, NANO, VOICE_CAP_USD } from '../server/office.js';
import { get as httpGet } from 'node:http';
import { giftsCounted, monthlyCosts } from '../public/support-costs.js';
import { fundraiserRows, poolStatus } from '../public/support-data.js';
import { readGiftsCounted, readMonthlyCosts } from '../server/running-costs.js';
import { lovePool } from '../server/love-pool.js';
import { projectTransfer } from '../server/project-transfer.js';
import { createServer } from '../server/server.js';
import { pipPost } from './support/pip-session.js';

async function start(t, options = {}) {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, pipChat: null, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port + '/api/pip';
}

test('the public inventory is exactly the five domains, VPS, optional mail and backup charges', () => {
  const file = JSON.parse(readFileSync(new URL('../server/running-costs.json', import.meta.url), 'utf8'));
  const config = monthlyCosts(file);
  assert.deepEqual(readMonthlyCosts(), config, 'an invalid public file must not ship');
  assert.deepEqual(Object.keys(config.monthlyEurCents), ['hostingerKvm', 'gameoflife.digital', 'malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'forumMail', 'vpsBackups']);
  const date = '2026-01-15';
  const check = (v, d = date) => monthlyCosts({ lastVerified: d, monthlyEurCents: { ...config.monthlyEurCents, hostingerKvm: v } });
  assert.equal(check(0).monthlyEurCents.hostingerKvm, 0);
  assert.equal(check(123).monthlyEurCents.hostingerKvm, 123);
  for (const raw of [0.2, -1, NaN, Infinity, '0', undefined, [], Number.MAX_SAFE_INTEGER]) assert.throws(() => check(raw));
  for (const invalid of [null, '2026-02-29', '9999-12-01', 'not-a-date', '2026-02-01T00:00:00Z']) assert.throws(() => check(123, invalid));
  assert.throws(() => monthlyCosts({ ...file, notes: 'private' }), /^Error: Review the monthly cost items, EUR cents and verification date\.$/);
  assert.throws(() => monthlyCosts({ ...file, monthlyEurCents: { ...file.monthlyEurCents, invoice: 'private' } }));
});

test('coarse bands include held money, pauses, the combined ceiling and disabled ChatGPT', () => {
  const voice = { month: '2027-01', cap: 20 * NANO, left: 20 * NANO, dayLeft: NANO };
  for (const [left, expected] of [[20, 4], [19.99, 4], [15, 3], [10, 2], [5, 1], [0, 0]]) {
    const pool = lovePool({ ...voice, left: left * NANO }, true, true);
    assert.deepEqual(pool, { state: left ? 'open' : 'month', quarter: expected, month: voice.month,
      voiceUsd: 20, maxVoiceUsd: 20, maxTotalUsd: 40, costs: readMonthlyCosts(), gifts: readGiftsCounted() });
  }
  assert.equal(lovePool(voice, true, false).state, 'day');
  assert.equal(lovePool({ ...voice, dayLeft: 0 }, true, true).state, 'day');
  assert.equal(lovePool(voice, false, true).quarter, null);
  assert.equal(lovePool({ ...voice, cap: 0 }, true, true).state, 'offline');
});

test('the Support page accepts what this server sends', async t => {
  const base = await start(t, { pipChat: async () => { throw new Error('not called'); } });
  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => real(new URL(url, base), options));
  const data = await poolStatus(new AbortController().signal);
  assert.equal(data?.state, 'open');
  assert.equal(data.voiceUsd, VOICE_CAP_USD);
});

test('a same-site GET is read-only and excludes logs, counts, transfers and known identifiers', async t => {
  let day = 1;
  const now = () => new Date(Date.UTC(2027, 0, day));
  const office = createOffice({ dbPath: ':memory:', now, caps: { voice: 900, guardian: 900 }, prices: { example: { in: 1000, out: 1000 } } });
  const base = await start(t, { now, office, pipChat: async () => { throw new Error('not called'); } });
  const url = base + '/love-pool';
  const turn = { model: 'example', bodyBytes: 799, maxOutput: 1, purpose: 'chat' };
  const exposed = async () => {
    const res = await fetch(url);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const data = await res.json();
    assert.deepEqual(Object.keys(data).sort(), ['costs', 'gifts', 'maxTotalUsd', 'maxVoiceUsd', 'month', 'quarter', 'state', 'voiceUsd']);
    return data;
  };
  assert.equal((await exposed()).quarter, 4);
  for (day = 1; day <= 4; day++) {
    const ticket = office.purse.open('voice', turn);
    assert.ok(ticket.ok);
    office.purse.close(ticket, { outcome: 'ok', usage: { prompt_tokens: 999, completion_tokens: 1 } });
  }
  const last = office.purse.open('voice', turn);
  assert.ok(last.ok);
  const before = office.usage.summary();
  assert.equal((await exposed()).quarter, 3);
  assert.deepEqual(office.usage.summary(), before);
  office.purse.close(last, { outcome: 'error' });
  assert.equal((await exposed()).quarter, 4);
  for (const origin of ['https://malign.me', 'https://malign.tech', 'https://shop.malign.me', 'https://shop.malign.tech', 'null']) {
    assert.equal((await fetch(url, { headers: { origin } })).status, 403);
  }
  assert.equal((await fetch(url + '?details=true')).status, 400);
  assert.notEqual((await fetch(url, { method: 'POST' })).status, 200);
  assert.equal((await (await fetch(await start(t) + '/love-pool')).json()).state, 'offline');
});

test('transfer instructions stay off without independent review, a project recipient and a valid checksum', () => {
  const review = { PIP_OPENBANK_REVIEW: 'verified-project-organisation', PIP_OPENBANK_ENABLED: '1' };
  for (const options of [{}, review, { ...review, PIP_OPENBANK_IBAN: 'invalid' }, { ...review, PIP_OPENBANK_RECIPIENT: 'unexpected\nvalue' }]) {
    assert.equal(projectTransfer(options), null);
  }
});

test('a transfer reveal requires two explicit choices and sends no other fields', async t => {
  const base = await start(t);
  const ask = (body, origin) => pipPost(base, '/openbank', body, null, origin);
  assert.equal((await fetch(base + '/openbank')).status, 404);
  assert.equal((await ask({ adult: false, reveal: true })).status, 403);
  assert.equal((await ask({ adult: true, reveal: true }, 'https://malign.me')).status, 403);
  for (const body of [{ adult: true }, { adult: true, reveal: 1 }, { adult: true, reveal: true, message: 'extra' }]) {
    assert.equal((await ask(body)).status, 400);
  }
  const body = { adult: true, reveal: true };
  assert.deepEqual(await (await ask(body)).json(), { available: false });
  // Opaque in-memory sentinels. No bank details, even in test fixtures.
  const enabled = await start(t, { transfer: { recipient: 'fixture', account: 'sentinel', extra: 'private' } });
  const info = await pipPost(enabled, '/openbank', { ...body, reveal: false });
  assert.deepEqual(await info.json(), { available: true });
  const show = await pipPost(enabled, '/openbank', body);
  assert.equal(show.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await show.json(), { available: true, recipient: 'fixture', account: 'sentinel' });
  assert.doesNotMatch(await (await fetch(enabled + '/love-pool')).text(), /fixture|sentinel|private/);
});

test('only the pinned public fundraiser entries reach the adult gift card', () => {
  const pin = 'a'.repeat(64);
  const approved = { role: 'fundraiser', vault: 'founder', chain: 'cosmos', address: 'fixture'.repeat(4) };
  const manifest = { format: 'violent-night-wallets/v1', sha256: pin, wallets: [approved] };
  assert.deepEqual(fundraiserRows(manifest, pin), [{ chain: 'Cosmos', address: approved.address }]);
  for (const bad of [null, '', pin.slice(1), 'b'.repeat(64)]) assert.deepEqual(fundraiserRows(manifest, bad), []);
  for (const patch of [{ format: 'v2' }, { sha256: null }, { wallets: {} }, { wallets: [null] }]) {
    assert.deepEqual(fundraiserRows({ ...manifest, ...patch }, pin), []);
  }
  for (const patch of [{ vault: 'treasury' }, { role: 'owner' }, { chain: '__proto__' }, { address: 'not public' }]) {
    assert.deepEqual(fundraiserRows({ ...manifest, wallets: [{ ...approved, ...patch }] }, pin), []);
  }
});

test('direct requests on a youth Host cannot read gift, wallet or pool routes', async t => {
  const base = await start(t);
  const get = (host, path) => new Promise((resolve, reject) => {
    httpGet(new URL(path, base), { headers: { host } }, res => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
  assert.equal(await get('gameoflife.digital', '/support.html'), 200);
  assert.equal(await get('www.gameoflife.digital', '/api/pip/love-pool'), 200);
  for (const host of ['malign.me', 'malign.tech', 'shop.malign.me', 'shop.malign.tech', 'www.malign.me', 'www.malign.tech',
    'Kids.malign.io:443', 'teens.malign.shop', 'raven.malign.me.', 'raven.malign.tech', 'malign.io', 'malign.shop']) {
    for (const path of ['/', '/index.html', '/app.js', '/sw.js', '/firebase-access.html', '/pip-chat.js',
      '/support.html?adult=1', '/support-data.js', '/support.css', '/%73upport.html']) {
      assert.equal(await get(host, path), 404, host + path);
    }
    for (const path of ['/api/config', '/api/dao/wallets', '/api/pip/love-pool', '/api/pip/openbank', '/api/pip/chat']) {
      assert.equal(await get(host, path), 403, host + path);
    }
  }
});

test('gifts received are one hand-counted month in whole EUR cents, or not counted yet', () => {
  const file = JSON.parse(readFileSync(new URL('../server/gifts-received.json', import.meta.url), 'utf8'));
  assert.deepEqual(giftsCounted(file), readGiftsCounted(), 'an invalid public file must not ship');
  assert.deepEqual(giftsCounted({ month: null, eurCents: null }), { month: null, eurCents: null });
  const now = new Date(Date.UTC(2026, 11, 20));
  assert.deepEqual(giftsCounted({ month: '2026-11', eurCents: 3550 }, now), { month: '2026-11', eurCents: 3550 });
  assert.deepEqual(giftsCounted({ month: '2026-12', eurCents: 0 }, now), { month: '2026-12', eurCents: 0 });
  for (const bad of [{ month: '2027-01', eurCents: 1 }, { month: '2026-13', eurCents: 1 }, { month: '2026-11', eurCents: null },
    { month: null, eurCents: 5 }, { month: '2026-11', eurCents: 1.5 }, { month: '2026-11', eurCents: -1 }, { month: '2026-11', eurCents: '5' },
    { month: '2026-11', eurCents: 5, donor: 'private' }, { month: '2026-11' }, null, []]) {
    assert.throws(() => giftsCounted(bad, now), JSON.stringify(bad));
  }
});
