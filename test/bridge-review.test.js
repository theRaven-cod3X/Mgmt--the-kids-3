import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  assert.equal(report.outside, '9000000');
  assert.equal(report.due, '10000000');
  assert.equal(report.difference, '0');
  assert.equal(report.routes.find(r => r.chain === 'ethereum').remaining, '375000');
  snapshot.home.locked = '9999999';
  assert.deepEqual(reconcileBridge(snapshot).hold, ['shortfall']);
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
  assert.equal(report.routes[1].gross, '1500000');
  assert.equal(report.due, '10000000');
});

test('keeps units exact beyond Number.MAX_SAFE_INTEGER and rejects malformed snapshots', () => {
  const snapshot = example();
  snapshot.home.locked = '9007199254740993';
  snapshot.routes[0].outside = '9007199249740993';
  assert.equal(reconcileBridge(snapshot).difference, '0');
  for (const edit of [
    x => x.routes.pop(), x => x.routes.push(x.routes[0]), x => { x.routes[1] = x.routes[2]; },
    x => { x.routes[1].chain = 'cosmos'; }, x => { x.home.chain = 'missing'; },
    x => { x.unit = 'DKT'; }, x => { x.home.height = '0'; }, x => { x.routes[1].height = 1; },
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

test('the offline command can read the documented fixture without printing arbitrary content', () => {
  const check = input => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/check-bridge.mjs', import.meta.url)), input], { encoding: 'utf8' });
  const result = check(fileURLToPath(fixture));
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).result, 'RECONCILED');
  const failed = check('unpublished-location');
  assert.equal(failed.status, 2);
  assert.doesNotMatch(failed.stdout + failed.stderr, /unpublished-location/);
});
