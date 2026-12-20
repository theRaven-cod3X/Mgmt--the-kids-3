// Use five distinct, empty Wasm modules with a one-letter custom section each.
// No real approvals, operator data, signatures or network requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTRACTS } from '../scripts/dao-deploy.mjs';
import { template } from '../scripts/dao-network-review.mjs';
import { account } from '../scripts/dao-rehearsal.mjs';

const reviewTime = Date.UTC(2040, 0, 3, 12);
const clock = 'data:text/javascript,' + encodeURIComponent(
  'globalThis.Date = class extends Date { constructor(...args) { super(...(args.length ? args : [' + reviewTime + '])); } };',
);

function fixture(t, rehearsal = true, creationFee = '15untrn') {
  const root = mkdtempSync(join(tmpdir(), 'trial-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const wasm = join(root, 'artifacts'), out = join(root, 'plan'), input = join(root, 'codes.json');
  mkdirSync(wasm);
  const codes = Object.fromEntries(CONTRACTS.map((name, i) => {
    const bytes = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 0, 2, 1, 65 + i]);
    writeFileSync(join(wasm, name + '.wasm'), bytes);
    return [name, { code_id: 501 + i, checksum: createHash('sha256').update(bytes).digest('hex') }];
  }));
  writeFileSync(input, JSON.stringify(codes, null, 2) + '\n');
  const args = ['--chain-id', 'pion-1', '--creator', account(7), '--codes', input, '--grab', account(1),
    '--take', account(2), '--give', account(3), '--initial', account(7) + ',' + account(8), '--registrar', account(9),
    '--daily-cap', '10', '--gas', '100', '--gas-price', '0.07', ...(creationFee ? ['--creation-fee', creationFee] : []),
    '--uri', 'https://example.invalid/fixture', '--out', out, ...(rehearsal ? ['--rehearsal'] : [])];
  const run = (command, flags) => {
    const result = spawnSync(process.execPath, ['--import', clock, 'scripts/dao-deploy.mjs', command, ...flags], { encoding: 'utf8' });
    const text = result.stdout + result.stderr;
    for (const value of [root, 'neutron1', 'example.invalid', codes.dao_members.checksum]) {
      assert.equal(text.includes(value), false, 'keep private inputs out of diagnostics');
    }
    return { status: result.status, text };
  };
  assert.equal(run('plan', args).status, 0);
  const flags = [...args, '--wasm-dir', wasm];
  const verify = (override = flags) => run('verify-plan', override);
  return { codes, input, out, wasm, flags, verify };
}

function reportFor(codes, creation) {
  const report = template();
  for (const [index, slot] of [report.A, report.B].entries()) {
    const block = (height, digit, second) => ({
      rpcHeight: height, rpcId: digit.repeat(64), rpcTime: '2040-01-03T11:58:0' + second + 'Z',
      restHeight: height, restId: digit.repeat(64),
    });
    Object.assign(slot, {
      observedAt: '2040-01-03T12:00:00Z', noticeSource: 'S' + (index + 1), operatorSupport: 'confirmed',
      rpcProvider: 'P' + (index + 1), restProvider: 'P' + (index + 3), rpcHttps: 'confirmed', restHttps: 'confirmed',
      rpcChainId: 'pion-1', restChainId: 'pion-1',
      genesisSha256: '2cbb264125915270e5f2fccf3c8ef9578f432c4a5ba7c9b0c536ba80922678be',
      release: 'v98.0.1-testnet', cli: 'v98.0.1-testnet', first: block('60001000', '6', 0), second: block('60001001', '7', 1),
      builds: Object.fromEntries(CONTRACTS.map(name => [name, codes[name].checksum])),
      wasm: 'confirmed', tokenFactory: 'confirmed', upload: 'confirmed', instantiate2: 'confirmed',
      fees: { denomination: 'untrn', gas: '100', price: '0.07', creation },
    });
  }
  return report;
}

test('network review binds both unsigned files to the five builds and exact fee terms', t => {
  const { codes, flags, input, wasm, verify } = fixture(t);
  const file = join(input, '..', 'observations.json');
  const opts = [...flags, '--network-review', file];
  const report = reportFor(codes, '15');
  const save = data => writeFileSync(file, JSON.stringify(data));
  save(report);
  const before = readFileSync(file);
  assert.match(verify(opts).text, /agree with the exact builds and fee terms/);
  assert.equal(verify(opts).status, 0);
  assert.deepEqual(readFileSync(file), before);
  // Both prices round up to 7 untrn for 100 gas. Only the observations distinguish them.
  const changePrice = args => args.with(args.indexOf('--gas-price') + 1, '0.061');
  assert.equal(verify(changePrice(flags)).status, 0);
  const otherPrice = verify(changePrice(opts));
  assert.equal(otherPrice.status, 1);
  assert.match(otherPrice.text, /plan and reviewed fee terms/);
  for (const field of ['gas', 'creation']) {
    const otherFee = reportFor(codes, '15');
    for (const row of [otherFee.A, otherFee.B]) row.fees[field] = field === 'gas' ? '101' : '0';
    save(otherFee);
    assert.match(verify(opts).text, /plan and reviewed fee terms/);
    assert.equal(verify(opts).status, 1);
  }
  for (const [change, detail] of [
    [r => { r.A.observedAt = '2040-01-02T12:00:00Z'; }, /UTC day/],
    [r => { r.B.upload = 'unknown'; }, /account permissions/],
    [r => { r.A.builds.dao_timelock = r.B.builds.dao_timelock = 'a'.repeat(64); }, /local Wasm builds/],
  ]) {
    const edited = reportFor(codes, '15');
    change(edited);
    save(edited);
    const result = verify(opts);
    assert.equal(result.status, 1);
    assert.match(result.text, detail);
  }
  writeFileSync(file, ' '.repeat(8193));
  assert.equal(verify(opts).status, 2);
  save(report);
  truncateSync(join(wasm, 'dao_timelock.wasm'), 16 * 1024 * 1024 + 1);
  const tooLarge = verify(opts);
  assert.equal(tooLarge.status, 1);
  assert.match(tooLarge.text, /local Wasm builds/);
});

test('an unsigned plan with no creation funds needs an explicitly reviewed zero', t => {
  const { codes, flags, input, verify } = fixture(t, false, '');
  const file = join(input, '..', 'observations.json');
  const opts = [...flags, '--network-review', file];
  writeFileSync(file, JSON.stringify(reportFor(codes, '0')));
  assert.equal(verify(opts).status, 0);
  writeFileSync(file, JSON.stringify(reportFor(codes, '15')));
  assert.equal(verify(opts).status, 1);
  writeFileSync(file, JSON.stringify(reportFor(codes, 'unknown')));
  assert.equal(verify(opts).status, 1);
});

test('verify-plan checks the exact pair and the five matching files without writing, on either clock', t => {
  for (const rehearsal of [false, true]) {
    const { out, verify } = fixture(t, rehearsal);
    const snapshot = () => readdirSync(out).map(name => {
      const file = join(out, name);
      return [name, statSync(file, { bigint: true }).mtimeNs, readFileSync(file)];
    });
    const before = snapshot(), result = verify();
    assert.equal(result.status, 0);
    assert.match(result.text, /Offline match/);
    assert.deepEqual(snapshot(), before);
  }
});

test('verify-plan compares named artifacts and rejects drift in either plan file, even formatting', t => {
  const { out, wasm, verify } = fixture(t);
  const addresses = join(out, 'addresses.json'), tx = join(out, 'genesis-tx.json');
  const before = readFileSync(addresses, 'utf8');
  writeFileSync(addresses, before.trimEnd());
  const altered = verify();
  assert.equal(altered.status, 1);
  assert.match(altered.text, /addresses\.json differs/);
  assert.equal(readFileSync(addresses, 'utf8'), before.trimEnd());
  writeFileSync(addresses, before);
  const signed = JSON.parse(readFileSync(tx, 'utf8'));
  signed.signatures.push('unexpected');
  writeFileSync(tx, JSON.stringify(signed, null, 2) + '\n');
  const signedResult = verify();
  assert.equal(signedResult.status, 1);
  assert.match(signedResult.text, /genesis-tx\.json differs/);
  assert.doesNotMatch(signedResult.text, /addresses\.json/);
  for (const name of CONTRACTS) writeFileSync(join(wasm, name + '.wasm'), 'changed');
  const different = verify();
  assert.equal(different.status, 1);
  for (const name of CONTRACTS) assert.ok(different.text.includes(name + ': Wasm checksum differs'));
});

test('verify-plan recomputes from independent inputs including roles, IDs, fees, metadata and clock', t => {
  const { codes, input, flags, verify } = fixture(t);
  for (const [option, value] of [
    ['--creator', account(10)], ['--grab', account(11)], ['--registrar', account(12)],
    ['--initial', account(7)], ['--uri', 'https://example.invalid/other'],
    ['--gas-price', '0.08'], ['--creation-fee', '16untrn'],
  ]) {
    assert.equal(verify(flags.with(flags.indexOf(option) + 1, value)).status, 1, option);
  }
  // Two equal-sized pools can still have the wrong recipients.
  const swapped = flags.with(flags.indexOf('--grab') + 1, account(3)).with(flags.indexOf('--give') + 1, account(1));
  assert.equal(verify(swapped).status, 1);
  assert.equal(verify(flags.filter(f => f !== '--rehearsal')).status, 1);
  assert.equal(verify(flags.with(flags.indexOf('--chain-id') + 1, 'other')).status, 2);
  codes.dao_members.code_id = 700;
  writeFileSync(input, JSON.stringify(codes));
  assert.equal(verify().status, 1);
});

test('verify-plan requires complete, unambiguous code records, existing inputs and explicit directories', t => {
  const { codes, input, flags, out, wasm, verify } = fixture(t);
  const entry = codes.dao_members, original = JSON.stringify(codes);
  for (const source of [
    '{', original.replace('{', '{"dao_members":' + JSON.stringify(entry) + ','),
    original.replace('"code_id":501', '"code_id":502,"code_id":501'),
    JSON.stringify({ ...codes, extra: entry }),
    JSON.stringify({ ...codes, dao_members: { ...entry, extra: 1 } }),
    JSON.stringify({ ...codes, dao_members: { ...entry, code_id: codes.dao_assembly.code_id } }),
    JSON.stringify({ ...codes, dao_members: { ...entry, checksum: codes.dukat_token.checksum } }),
  ]) {
    writeFileSync(input, source);
    assert.equal(verify().status, 2);
  }
  writeFileSync(input, original);
  assert.equal(verify().status, 0);
  assert.equal(verify(flags.slice(0, -2)).status, 2);
  assert.equal(verify(flags.filter(f => f !== '--out' && f !== out)).status, 2);
  assert.equal(verify([...flags, '--wasm-dir', wasm]).status, 2);
  assert.equal(verify([...flags, '--rest', 'https://example.invalid']).status, 2);
  rmSync(join(wasm, 'dao_timelock.wasm'));
  assert.equal(verify().status, 2);
  rmSync(out, { recursive: true });
  assert.equal(verify().status, 2);
  assert.throws(() => statSync(out), { code: 'ENOENT' });
});
