// Synthetic replies only. No endpoint discovery or network access.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { observeNetwork } from '../scripts/dao-network-observe.mjs';
import { reviewNetwork, template } from '../scripts/dao-network-review.mjs';

const clock = () => new Date('2040-01-03T12:00:00.500Z');
const rpc = 'https://rpc.example.invalid/node', rest = 'https://rest.example.invalid';
const first = '9007199254740992', second = '9007199254740993';
const args = ['--rpc', rpc + '/', '--rest', rest, '--first', first, '--second', second];
const one = 'ab'.repeat(32), two = 'cd'.repeat(32);
const expected = {
  ...template().A, observedAt: '2040-01-03T12:00:00Z',
  rpcChainId: 'pion-1', restChainId: 'pion-1', rpcHttps: 'confirmed', restHttps: 'confirmed',
  first: { rpcHeight: first, rpcId: one, rpcTime: '2040-01-03T11:59:54Z', restHeight: first, restId: one },
  second: { rpcHeight: second, rpcId: two, rpcTime: '2040-01-03T12:00:00Z', restHeight: second, restId: two },
};

function replies() {
  return [first, second].flatMap((height, i) => {
    const time = i ? '2040-01-03T12:00:00.5Z' : '2040-01-03T11:59:54.123456789Z';
    const header = { chain_id: 'pion-1', height, time };
    const hash = i ? two : one;
    const commit = { height, block_id: { hash: hash.toUpperCase() } };
    return [
      { result: { signed_header: { header, commit } } },
      { block_id: { hash: i ? hash : Buffer.from(hash, 'hex').toString('base64') },
        ...(i ? { block: { header: { ...header, time: '2040-01-03T12:00:00.500000000Z' } } }
          : { sdk_block: { header: { ...header } } }) },
    ];
  });
}

test('four pinned HTTPS reads produce one slot, leaving every operator decision unknown', async () => {
  const calls = [], queue = replies();
  const record = await observeNetwork(args, async (url, init) => {
    calls.push({ url, ...init });
    const reply = queue.shift();
    return Response.json(reply, { headers: reply.sdk_block ? { 'x-cosmos-block-height': first } : {} });
  }, clock);
  assert.deepEqual(record, expected);
  assert.deepEqual(calls.map(c => c.url), [first, second].flatMap(h => [
    rpc + '/commit?height=' + h, rest + '/cosmos/base/tendermint/v1beta1/blocks/' + h,
  ]));
  assert.equal(new Set(calls.map(c => c.signal)).size, 4);
  for (const [i, c] of calls.entries()) {
    assert.ok(c.signal instanceof AbortSignal);
    assert.equal(c.method, 'GET');
    assert.equal(c.redirect, 'error');
    assert.equal(c.credentials, 'omit');
    assert.equal(c.cache, 'no-store');
    assert.equal(c.referrerPolicy, 'no-referrer');
    assert.equal(c.body, undefined);
    assert.deepEqual(c.headers, i % 2 ? { 'x-cosmos-block-height': i === 1 ? first : second } : {});
  }
  const issues = reviewNetwork(JSON.stringify({ ...template(), A: record, B: record }), clock());
  assert.equal(issues.length, 7);
  assert.ok(!issues.some(issue => issue.includes('advancing blocks')));
  assert.ok(issues.includes('independent HTTPS providers'));
});

test('rejects invalid endpoints and ambiguous or out-of-range heights before making any request', async () => {
  let calls = 0;
  for (const bad of [
    args.slice(2), [...args, '--first', first], ['--rpc', rpc, ...args.slice(0, 2), ...args.slice(4)],
    ['--rpc', 'http://example.invalid', ...args.slice(2)],
    ...['https://example.invalid?ignore', 'https://example.invalid/#ignore', 'https://name@example.invalid']
      .map(value => args.with(3, value)),
    ...['1912979', '-1', '12345678.0', '01', '2e7', second].map(value => args.with(5, value)),
    args.with(7, '1912980'), args.with(7, String(1n << 63n)),
  ]) await assert.rejects(observeNetwork(bad, async () => { calls++; }, clock), /^Error: Usage:/);
  assert.equal(calls, 0);
});

test('requires both chains, requested heights, matching headers, and two distinct canonical block IDs', async () => {
  for (const change of [
    (s, r, t) => { s.header.chain_id = 'other'; },
    (s, r) => { r.sdk_block.header.chain_id = 'other'; },
    s => { s.header.height = Number(first); }, s => { s.commit.height = second; },
    (s, r) => { r.sdk_block.header.height = second; },
    (s, r) => { delete r.sdk_block; },
    (s, r) => { r.block = { header: { ...s.header, height: second } }; },
    s => { s.commit.block_id.hash = Buffer.from(one, 'hex').toString('base64'); },
    (s, r) => { s.commit.block_id.hash = r.block_id.hash = '0'.repeat(64); },
    (s, r) => { s.commit.block_id.hash = r.block_id.hash = two; },
    (s, r) => { r.block_id.hash = two; },
    (s, r) => { r.block_id.hash = r.block_id.hash.slice(0, -1); },
    // Same decoded bytes, different padding bits. Node's base64 decoder alone accepts this.
    (s, r) => { r.block_id.hash = r.block_id.hash.slice(0, -2) + 't='; },
    (s, r) => { r.block_id.hash = Buffer.alloc(33, 1).toString('base64'); },
    (s, r) => { r.sdk_block.header.time = '2040-01-03T11:59:54.123456788Z'; },
  ]) {
    const q = replies();
    change(q[0].result.signed_header, q[1]);
    await assert.rejects(observeNetwork(args, async () => Response.json(q.shift()), clock), /Observation incomplete/);
  }
});

test('UTC times must match down to the nanosecond and advance at review precision', async () => {
  for (const [i, time] of [
    [0, '2040-01-02T23:59:59Z'], [0, '2040-01-03T12:00:00.1Z'], [0, '2040-01-03T24:00:00Z'],
    [0, '2040-01-03T05:33:00-03:00'], [0, '2040-01-03T11:59:54.1234567890Z'],
    [2, '2040-01-03T11:59:53Z'], [2, '2040-01-03T12:00:00.500000001Z'],
  ]) {
    const q = replies();
    q[i].result.signed_header.header.time = time;
    (q[i + 1].sdk_block ?? q[i + 1].block).header.time = time;
    await assert.rejects(observeNetwork(args, async () => Response.json(q.shift()), clock), /Observation incomplete/);
  }
});

test('no partial result on request failure, mismatched REST height, or oversized streamed response', async () => {
  const q = replies();
  let cancelled = false;
  for (const bad of [
    () => { throw Error('unprinted transport detail'); },
    () => Response.redirect(rest), () => new Response('unprinted content'), () => new Response(null, { status: 204 }),
    () => Response.json({ ...q[3], error: 'unprinted detail' }),
    () => Response.json(q[3], { headers: { 'x-cosmos-block-height': first } }),
    () => new Response(new ReadableStream({
      pull(c) { c.enqueue(new Uint8Array(1024 * 1024)); }, cancel() { cancelled = true; },
    })),
  ]) {
    let i = 0;
    await assert.rejects(observeNetwork(args, async () => i === 3 ? bad() : Response.json(q[i++]), clock),
      { message: 'Observation incomplete. Check the two services, heights and UTC day.' });
  }
  assert.ok(cancelled);
});

test('CLI emits only the slot on success and a fixed diagnostic without input on failure', () => {
  const cli = fileURLToPath(new URL('../scripts/dao-network-observe.mjs', import.meta.url));
  const run = (flags, fixture) => {
    const hook = 'const q = ' + JSON.stringify(fixture) + ';' +
      'globalThis.fetch = async () => Response.json(q.shift());' +
      'globalThis.Date = class extends Date { constructor(value = "2040-01-03T12:00:00.500Z") { super(value); } };';
    return spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(hook), cli, ...flags],
      { env: { PATH: '' }, encoding: 'utf8' });
  };
  const success = run(args, replies());
  assert.equal(success.status, 0);
  assert.deepEqual(JSON.parse(success.stdout), expected);
  assert.equal(success.stderr, '');
  const failed = run(args, [{ error: 'suppress-this' }]);
  const invalid = run(args.with(1, rpc + '?suppress-this'), []);
  assert.equal(failed.status, 1);
  assert.equal(invalid.status, 2);
  for (const result of [failed, invalid]) {
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /suppress-this|example\.invalid/);
  }
});
