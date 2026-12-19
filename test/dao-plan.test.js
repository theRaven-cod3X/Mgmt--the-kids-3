// Use five distinct, empty Wasm modules with a one-letter custom section each.
// No real approvals, operator data, signatures or network requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTRACTS } from '../scripts/dao-deploy.mjs';
import { account } from '../scripts/dao-rehearsal.mjs';

function fixture(t, rehearsal = true) {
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
    '--daily-cap', '10', '--gas', '100', '--gas-price', '0.07', '--creation-fee', '15untrn',
    '--uri', 'https://example.invalid/fixture', '--out', out, ...(rehearsal ? ['--rehearsal'] : [])];
  const run = (command, flags) => {
    const result = spawnSync(process.execPath, ['scripts/dao-deploy.mjs', command, ...flags], { encoding: 'utf8' });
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
