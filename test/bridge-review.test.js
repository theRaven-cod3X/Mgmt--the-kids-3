import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bridgeBalanced } from '../public/economy.js';
import { reconcileBridge } from '../scripts/check-bridge.mjs';

const fixture = new URL('../bridge/example.json', import.meta.url);
const example = () => JSON.parse(readFileSync(fixture, 'utf8'));

test('bridge rehearsal includes both unsettled directions once, even after reordering', () => {
  const snapshot = example();
  snapshot.routes.reverse();
  const report = reconcileBridge(snapshot);
  assert.equal(report.result, 'RECONCILED');
  assert.deepEqual(report.home, { chain: 'cosmos', height: '101' });
  assert.equal(report.cutoff, snapshot.cutoff);
  assert.equal(report.outside, '9000000');
  assert.equal(report.pendingMint, '250000');
  assert.equal(report.pendingRelease, '750000');
  assert.equal(report.due, '10000000');
  assert.equal(report.difference, '0');
  assert.deepEqual(report.routes, [
    { chain: 'solana', height: '428', paused: false, outside: '1000000', pendingMint: '0',
      pendingRelease: '0', due: '1000000', gross: '0', remaining: '1000000' },
    { chain: 'bnb', height: '372', paused: false, outside: '3000000', pendingMint: '0',
      pendingRelease: '750000', due: '3750000', gross: '750000', remaining: '250000' },
    { chain: 'ethereum', height: '221', paused: false, outside: '5000000', pendingMint: '250000',
      pendingRelease: '0', due: '5250000', gross: '625000', remaining: '375000' },
  ]);
  snapshot.home.locked = '9999999';
  const short = reconcileBridge(snapshot);
  assert.equal(short.result, 'HOLD');
  assert.deepEqual(short.hold, ['shortfall']);
  assert.equal(short.difference, '-1');
  assert.deepEqual(short.routes, report.routes);
  snapshot.home.locked = '10000001';
  assert.deepEqual(reconcileBridge(snapshot).hold, ['unexplained surplus']);
});

test('exposure is counted while paused, opposite directions never net and limits are per route', () => {
  const snapshot = example();
  const [eth, bnb, sol] = snapshot.routes;
  eth.paused = true;
  eth.limit = '625000';
  bnb.outToday = '750000';
  sol.limit = '0';
  const report = reconcileBridge(snapshot);
  assert.deepEqual(report.hold, ['ethereum paused', 'bnb flow limit', 'solana flow limit']);
  assert.equal(report.result, 'HOLD');
  assert.equal(report.routes[0].paused, true);
  assert.equal(report.routes[0].due, '5250000');
  assert.equal(report.routes[0].remaining, '0');
  assert.equal(report.routes[1].gross, '1500000');
  assert.equal(report.due, '10000000');
});

test('a pending mint moves into circulation once and a pending release stays due until settlement', () => {
  const snapshot = example();
  const [eth, bnb] = snapshot.routes;
  eth.pendingMint = '0';
  eth.outside = '5250000';
  bnb.paused = true;
  const waiting = reconcileBridge(snapshot);
  assert.deepEqual(waiting.hold, ['bnb paused']);
  assert.equal(waiting.routes[0].due, '5250000');
  assert.equal(waiting.routes[1].pendingRelease, '750000');
  assert.equal(waiting.routes[1].due, '3750000');
  assert.equal(waiting.difference, '0');
  bnb.paused = false;
  bnb.pendingRelease = '0';
  snapshot.home.locked = '9250000';
  const settled = reconcileBridge(snapshot);
  assert.equal(settled.result, 'RECONCILED');
  assert.equal(settled.routes[1].due, '3000000');
  assert.equal(settled.due, '9250000');
});

test('heights and sums stay exact beyond safe integers and the 128-bit input bound', () => {
  const snapshot = example();
  snapshot.home.locked = '9007199254740993';
  snapshot.routes[0].outside = '9007199249740993';
  assert.equal(reconcileBridge(snapshot).difference, '0');
  const max = 2n ** 128n - 1n;
  snapshot.home.height = snapshot.home.locked = String(max);
  for (const route of snapshot.routes) {
    route.height = route.outside = route.pendingMint = route.pendingRelease = String(max);
  }
  const report = reconcileBridge(snapshot);
  assert.equal(report.home.height, String(max));
  assert.equal(report.routes[0].height, String(max));
  assert.equal(report.routes[0].due, String(3n * max));
  assert.equal(report.due, String(9n * max));
  assert.equal(report.difference, String(-8n * max));
  assert.deepEqual(report.hold, ['shortfall']);
});

test('incomplete or malformed snapshots cannot produce a report', () => {
  for (const edit of [
    x => x.routes.pop(), x => { delete x.routes[1]; }, x => x.routes.push(x.routes[0]), x => { x.routes[1] = x.routes[2]; },
    x => { x.routes[1].chain = 'cosmos'; }, x => { x.home.chain = 'missing'; },
    x => { x.unit = 'DUKT'; }, x => { x.home.height = '0'; }, x => { x.routes[1].height = 1; },
    x => { x.routes[1].paused = 'false'; }, x => { x.routes[1].day = '2026-12-18'; },
    x => { x.cutoff = '2026-02-29T13:00:00Z'; }, x => { x.cutoff = '2026-12-19'; },
    x => { delete x.routes[1].pendingMint; }, x => { x.routes[0].account = 'extra'; },
    x => { x.routes[0].chain = '__proto__'; }, x => { x.format = ''; },
  ]) {
    const bad = example();
    edit(bad);
    assert.throws(() => reconcileBridge(bad));
  }
  for (const value of [-1, null, 2, {}, '01', '-1', '+1', '1e2', '1.0', '1 ', String(2n ** 128n)]) {
    const bad = example();
    bad.routes[1].outside = value;
    assert.throws(() => reconcileBridge(bad));
  }
  assert.throws(() => bridgeBalanced(1n, { ethereum: 2n, bnb: -1n }), RangeError);
  assert.throws(() => bridgeBalanced(-1n, {}), RangeError);
});

const check = input => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/check-bridge.mjs', import.meta.url)), input], { encoding: 'utf8' });

test('the offline command can read the documented fixture without printing arbitrary content', () => {
  const result = check(fileURLToPath(fixture));
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).result, 'RECONCILED');
  const failed = check('unpublished-location');
  assert.equal(failed.status, 2);
  assert.doesNotMatch(failed.stdout + failed.stderr, /unpublished-location/);
});

test('the command accepts equivalent JSON but refuses repeated names at any depth', t => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'snapshot.json');
  const reordered = Object.fromEntries(Object.entries(example()).reverse());
  const text = JSON.stringify(reordered, null, '\t').replaceAll('\n', '\r\n')
    .replace('"height"', '"h\\u0065ight"').replace('13:00:', '13\\u003a00\\u003a');
  writeFileSync(file, text);
  const good = check(file);
  assert.equal(good.status, 0);
  assert.deepEqual(JSON.parse(good.stdout), reconcileBridge(reordered));
  for (const duplicate of [
    text.replace('"unit":', '"unit": "discarded", "unit":'),
    text.replace('"locked":', '"locked": "9999999", "locked":'),
    text.replace('"paused":', '"p\\u0061used": true, "paused":'),
  ]) {
    writeFileSync(file, duplicate);
    const bad = check(file);
    assert.equal(bad.status, 2);
    assert.equal(bad.stdout, '');
    assert.match(bad.stderr, /^Incomplete review\./);
    assert.doesNotMatch(bad.stderr, /discarded|9999999|paused|snapshot\.json/);
  }
});
