// Fictional observations only. The with-CCV archive fingerprint is a public reference.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reviewNetwork, template } from '../scripts/dao-network-review.mjs';
import { CONTRACTS } from '../scripts/dao-deploy.mjs';

const now = new Date('2040-01-03T12:00:00Z');
const check = record => reviewNetwork(JSON.stringify(record, null, 2), now);
const digest = n => String(n).repeat(64);
const sample = (height, n) => ({
  rpcHeight: height, rpcId: digest(n), rpcTime: '2040-01-03T11:58:0' + n + 'Z',
  restHeight: height, restId: digest(n),
});

function pair() {
  const record = template();
  for (const [i, r] of [record.A, record.B].entries()) {
    Object.assign(r, {
      observedAt: '2040-01-03T11:59:0' + i + 'Z', noticeSource: 'S' + (i + 1), operatorSupport: 'confirmed',
      rpcProvider: 'P' + (i + 1), restProvider: 'P' + (3 + i), rpcHttps: 'confirmed', restHttps: 'confirmed',
      rpcChainId: 'pion-1', restChainId: 'pion-1',
      genesisSha256: '2cbb264125915270e5f2fccf3c8ef9578f432c4a5ba7c9b0c536ba80922678be',
      release: 'v98.0.1-testnet', cli: 'v98.0.1-testnet',
      first: sample('9007199254740992', 6), second: sample('9007199254740993', 7),
      builds: Object.fromEntries(CONTRACTS.map((name, j) => [name, digest(j + 1)])),
      wasm: 'confirmed', tokenFactory: 'confirmed', upload: 'confirmed', instantiate2: 'confirmed',
      fees: { denomination: 'untrn', gas: '200', price: '0.0001', creation: '0' },
    });
  }
  return record;
}

test('matches two same-day observations above Number precision and requires an explicit creation fee decision', () => {
  const p = pair();
  assert.deepEqual(check(p), []);
  p.A.restProvider = p.A.rpcProvider; // The second observer must use an independent provider.
  p.A.fees.creation = p.B.fees.creation = '1200';
  assert.deepEqual(check(p), []);
  assert.equal(check(template()).length, 8);
});

test('a disputed notice, shared upstream or incomplete permissions holds the comparison', () => {
  for (const change of [
    { noticeSource: 'S1' }, { rpcProvider: 'P3' }, { restProvider: 'P1' }, { rpcProvider: 'https://example.invalid' },
    { operatorSupport: 'conflict' }, { rpcHttps: 'unknown' }, { restHttps: 'no' }, { wasm: 'unknown' },
    { upload: 'denied' }, { instantiate2: 'unknown' }, { tokenFactory: 'conflict' },
    { restChainId: 'neutron-1' }, { rpcChainId: 'other' }, { release: 'v98.0.2' }, { cli: 'unknown' },
    { observedAt: '2040-01-03T12:00:01Z' }, { observedAt: '2040-01-03T11:57:00Z' },
  ]) {
    const p = pair();
    Object.assign(p.B, change);
    assert.ok(check(p).length, Object.keys(change)[0]);
  }
});

test('matching reports cannot clear a different genesis, retracted release, invalid fee or incomplete build set', () => {
  for (const change of [
    r => { r.genesisSha256 = digest(8); }, r => { r.release = 'v11.0.0-testnet'; }, r => { r.cli = 'unknown'; },
    r => { r.restChainId = r.rpcChainId = 'neutron-1'; }, r => { r.fees.denomination = 'other'; },
    r => { r.fees.price = '0.0'; }, r => { r.fees.gas = '2e6'; }, r => { r.fees.creation = '01'; },
    r => { r.fees.creation = String(1n << 128n); }, r => { r.fees.creation = 'unknown'; },
    r => { r.builds.dao_timelock = r.builds.dao_members; }, r => { r.builds.dukat_token = digest(0); },
  ]) {
    const p = pair();
    change(p.A); change(p.B);
    assert.ok(check(p).length);
  }
  const p = pair();
  p.B.builds.dao_members = digest(8);
  p.B.fees.creation = '12';
  assert.equal(check(p).length, 2);
});

test('requires two advancing RPC blocks, each observed at the requested REST height by both observers', () => {
  for (const change of [
    r => { r.first.rpcHeight = r.first.restHeight = '1912978'; },
    r => { r.second.restHeight = r.first.rpcHeight; }, r => { r.first.restId = r.second.rpcId; },
    r => { r.second.restId = r.second.rpcId = r.first.rpcId; },
    r => { r.second.restHeight = r.second.rpcHeight = r.first.rpcHeight; },
    r => { r.second.restHeight = r.second.rpcHeight = String(1n << 63n); },
    r => { r.second.rpcTime = r.first.rpcTime; }, r => { r.first.rpcTime = '2040-01-02T23:59:59Z'; },
    r => { r.first.rpcTime = '2040-01-03T10:94:00Z'; }, r => { r.first.rpcTime = '2040-01-03T06:00:00-03:00'; },
  ]) {
    const p = pair();
    change(p.A); change(p.B);
    assert.ok(check(p).length);
  }
  const p = pair();
  p.B.second = sample(p.A.second.rpcHeight, 8);
  assert.ok(check(p).length);
});

test('compare both reports with five named local builds before handing them to the operator', t => {
  const dir = mkdtempSync(join(tmpdir(), 'trial-local-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const p = pair();
  const verify = () => reviewNetwork(JSON.stringify(p), now, dir);
  for (const [i, name] of CONTRACTS.entries()) {
    const bytes = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 0, 2, 1, 97 + i]);
    writeFileSync(join(dir, name + '.wasm'), bytes);
    p.A.builds[name] = p.B.builds[name] = createHash('sha256').update(bytes).digest('hex');
  }
  assert.deepEqual(verify(), []);
  const last = join(dir, 'dukat_token.wasm');
  writeFileSync(last, Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
  assert.deepEqual(verify(), ['local Wasm builds']);
  const bytes = Buffer.from('not a Wasm binary');
  writeFileSync(last, bytes);
  p.A.builds.dukat_token = p.B.builds.dukat_token = createHash('sha256').update(bytes).digest('hex');
  assert.deepEqual(verify(), ['local Wasm builds']);
  rmSync(last);
  assert.throws(verify);
});

test('rejects missing, extra, duplicate or untyped fields and never echoes private input', () => {
  const cli = fileURLToPath(new URL('../scripts/dao-network-review.mjs', import.meta.url));
  const run = (action, input = '') => spawnSync(process.execPath, [cli, action], { input, encoding: 'utf8', env: { PATH: '' } });
  const blank = run('template');
  assert.equal(blank.status, 0);
  assert.deepEqual(JSON.parse(blank.stdout), template());
  const hold = run('compare', blank.stdout);
  assert.equal(hold.status, 1);
  assert.match(hold.stderr, /Hold/);
  assert.equal(hold.stdout, '');
  const p = pair();
  delete p.B.builds.dao_members;
  assert.throws(() => check(p));
  p.B = pair().B;
  p.A.fees.creation = 0;
  assert.throws(() => check(p));
  assert.throws(() => reviewNetwork(JSON.stringify(pair()).replace('"A":', '"A":null,"A":'), now));
  assert.throws(() => reviewNetwork(' '.repeat(8192) + JSON.stringify(pair()), now));
  const extra = run('compare', JSON.stringify({ ...pair(), unexpected: 'do-not-echo' }));
  assert.equal(extra.status, 2);
  assert.doesNotMatch(extra.stderr + extra.stdout, /do-not-echo/);
});
