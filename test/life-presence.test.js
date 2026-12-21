import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { workshop } from '../scripts/compute-demo.mjs';
import { load, openJournal } from '../scripts/validator-runtime.mjs';
import { challenge, attest, verifyPresence } from '../server/life-chain/presence.js';
import { build, genesis, network, signVote } from '../server/life-chain/protocol.js';
import { openNode } from '../server/life-chain/node.js';
import { cliOptions, operators } from './support/compute-nodes.js';

const now = Date.UTC(2027, 4, 1);

test('presence binds a short-lived nonce to one network, head and active stake distribution', () => {
  const { roster, signer } = workshop(6);
  const { set, initial } = network(roster, genesis(roster, now));
  const req = challenge(set, initial, now);
  const check = (proofs, at = now) => verifyPresence(set, initial, req, proofs, at);
  const attestations = roster.map(({ operator }) => attest(set, initial, req, operator, signer, () => now));
  assert.equal(check(attestations.slice(0, 4)).quorum, false, 'exactly two thirds cannot finalize');
  const report = check(attestations.slice(0, 5));
  assert.equal(report.stakeFraction, '5000000000/6000000000');
  assert.equal(report.quorum, true);
  assert.equal(report.allPresent, false);
  assert.deepEqual(report.missing, ['node-06']);
  assert.deepEqual(check(attestations.slice().reverse()), check(attestations));
  assert.equal(check(attestations).allPresent, true);
  assert.equal(check(attestations).hardwareVerified, false);
  assert.equal(check(attestations).independentOperatorsVerified, false);

  const first = attestations[0];
  assert.throws(() => check([first, first]));
  assert.throws(() => check([{ ...first, operator: 'node-02' }]));
  assert.throws(() => check([{ ...first, data: 'extra' }]));
  assert.throws(() => check(attestations, now - 1));
  assert.throws(() => check(attestations, now + 300000));
  assert.throws(() => verifyPresence(set, initial, challenge(set, initial, now), attestations, now));
  const shifted = structuredClone(initial);
  shifted.staking.accounts['node-01'].bonded = '1001000000';
  assert.throws(() => verifyPresence(set, shifted, req, attestations, now));
  const changed = network(roster, genesis(roster, now));
  assert.throws(() => verifyPresence(changed.set, changed.initial, req, attestations, now));
  const { proposal, next } = build(set, initial, { stake: [], work: null, fault: null }, now + 1000);
  assert.throws(() => verifyPresence(set, next, req, attestations, now + 1000));
  const vote = signVote(set, proposal, first.operator, signer);
  assert.throws(() => check([{ ...first, signature: vote.signature }]));
  assert.throws(() => attest(set, initial, req, first.operator, (_, bytes) => signer('node-02', bytes), () => now));
});

test('refuse wrong contexts before calling the external signer and recheck expiry after it returns', () => {
  const { roster, signer } = workshop();
  roster[0].until = now + 500;
  const { set, initial } = network(roster, genesis(roster, now));
  const req = challenge(set, initial, now);
  assert.equal(req.expires, now + 500);
  let calls = 0;
  const sign = (operator, bytes) => {
    calls++;
    assert.match(bytes.toString(), /^pip-life-presence\/1\nattest\nnode-01\n[a-f0-9]{64}\n$/);
    return signer(operator, bytes);
  };
  for (const delta of [{ protocol: 'other' }, { height: 1 }, { chain: 'other' }, { tip: 'other' }, { activeSet: '' },
    { expires: req.expires + 1 }, { issued: now - 1 }, { nonce: '0' }, { extra: 'extra' }]) {
    assert.throws(() => attest(set, initial, { ...req, ...delta }, 'node-01', sign, () => now));
  }
  assert.throws(() => attest(set, initial, req, 'node-99', sign, () => now));
  assert.equal(calls, 0);
  assert.throws(() => attest(set, initial, req, 'node-01', sign, () => calls ? req.expires : now));
  assert.equal(calls, 1);
});

test('four external operator processes attest without modifying their journals or requiring an observer signer', cliOptions, async t => {
  const fixture = await operators(t, 'life-presence.mjs');
  if (!fixture) return;
  const { nodes, root, run, packet } = fixture;
  const home = join(root, nodes[0]);
  const roster = load(join(home, 'roster.json'));
  const start = genesis(roster, Date.now());
  const net = network(roster, start);
  const script = fileURLToPath(new URL('../scripts/life-presence.mjs', import.meta.url));
  const observer = (args, opts = {}) => promisify(execFile)(process.execPath, [script, ...args], {
    timeout: 15000, env: { PIP_LAB_HOME: home, PIP_LAB_NODE: nodes[0], ...opts },
  });
  const snapshots = new Map();
  for (const node of nodes) {
    const dir = join(root, node);
    const path = join(dir, 'life-chain.sqlite');
    writeFileSync(join(dir, 'genesis.json'), JSON.stringify(start));
    if (node === nodes[0]) {
      await assert.rejects(observer(['challenge']));
      assert.equal(existsSync(path), false, 'a read-only check cannot create a missing journal');
    }
    const db = openJournal(dir, 'life-chain.sqlite');
    try { openNode(db, net, node, { init: true }); } finally { db.close(); }
    const readOnly = openJournal(dir, 'life-chain.sqlite', { readOnly: true });
    try { assert.throws(() => readOnly.exec('CREATE TABLE unexpected(id TEXT)')); } finally { readOnly.close(); }
    snapshots.set(path, readFileSync(path));
  }
  const badPin = packet('pin', { height: 1, tip: net.initial.tip });
  await assert.rejects(observer(['challenge'], { PIP_LIFE_PIN: badPin }));
  const request = packet('challenge', JSON.parse((await observer(['challenge'])).stdout));
  await assert.rejects(observer(['attest', request]));
  const proofs = await Promise.all(nodes.map(async n => packet(n, await run(n, 'attest', request))));
  const { stdout } = await observer(['verify', request, ...proofs]);
  assert.deepEqual(JSON.parse(stdout).present, nodes);
  await assert.rejects(observer(['verify', request, proofs[0], proofs[0]]), { code: 1 });
  await assert.rejects(observer(['verify', request, ...proofs.slice(0, 3)]), err =>
    err.code === 2 && JSON.parse(err.stdout).missing[0] === nodes[3]);
  for (const [path, snapshot] of snapshots) assert.deepEqual(readFileSync(path), snapshot);
});
