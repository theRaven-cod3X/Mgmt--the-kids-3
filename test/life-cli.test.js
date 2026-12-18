import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pipTopic } from '../public/pip-chat.js';
import { digest } from '../server/compute/committee.js';
import { cliOptions, operators } from './support/compute-nodes.js';
import { lifeDemo, verifyDemo } from '../scripts/life-demo.mjs';

test('a portable replay verifies all signed generations, points and displayed cells without an operator home', async () => {
  const demo = JSON.parse(JSON.stringify(await lifeDemo(16)));
  assert.deepEqual(verifyDemo(demo), demo);
  assert.equal(demo.frames.at(-1).beeps, 14748);
  assert.equal(Object.keys(demo.mining.paid).length, 16);
  for (const change of [
    copy => copy.frames[0].beeps++,
    copy => copy.frames[1].world.cells = '0',
    copy => copy.proof.blocks[2].votes.length = 2,
    copy => copy.proof.blocks[3].votes[0].signature = copy.proof.blocks[2].votes[0].signature,
    copy => copy.proof.blocks.pop(),
    copy => copy.staking.treasury = '0',
  ]) {
    const altered = structuredClone(demo);
    change(altered);
    assert.throws(() => verifyDemo(altered));
  }
});

test('four independent Life nodes settle one compute job and one bond, then a fresh journal replays their block', cliOptions, async t => {
  const fixture = await operators(t, 'life-chain.mjs');
  if (!fixture) return;
  const { root, nodes, run, packet, replica } = fixture;
  const together = (...args) => Promise.all(nodes.map(id => run(id, ...args)));
  const genesis = await run(nodes[0], 'genesis');
  for (const id of nodes) writeFileSync(join(root, id, 'genesis.json'), JSON.stringify(genesis));
  const initial = await together('init');
  for (const node of initial) {
    assert.equal(node.height, 0);
    assert.equal(node.tip, initial[0].tip);
    assert.equal(node.chain, initial[0].chain);
  }

  const stake = await run(nodes[1], 'stake', 'bond', '1000000');
  await wait(1100); // Keep the first block a full second past genesis.
  const normal = packet('stake', stake);
  const reordered = packet('same-order', Object.fromEntries(Object.entries(stake).reverse()));
  const mined = await Promise.all(nodes.map((id, i) => run(id, 'mine', '4', i % 2 ? normal : reordered)));
  for (const node of mined) {
    assert.equal(node.height, 1);
    assert.equal(node.chain, initial[0].chain);
    assert.notEqual(node.tip, initial[0].tip);
    assert.equal(node.tip, mined[0].tip);
    assert.deepEqual(node.answer, pipTopic('beep'));
  }

  // Every status call starts a new process. Verify the signed work, the stake
  // transaction and the same public world survived on each private journal.
  const restarted = await together('status');
  const first = restarted[0];
  assert.equal(first.world.generation, 1);
  assert.equal(first.nonces['node-02'], 1);
  assert.equal(first.staking.accounts['node-02'].bonded, '1001000000');
  assert.equal(Object.keys(first.mining.paid).length, 1);
  assert.deepEqual(Object.values(first.mining.months), [{
    worker: '666', review: '110', earned: { 'node-02': '55', 'node-03': '666', 'node-04': '55' },
  }]);
  for (const node of restarted) {
    assert.equal(node.height, 1);
    assert.equal(node.tip, mined[0].tip);
    assert.deepEqual(node.world, first.world);
    assert.deepEqual(node.staking, first.staking);
    assert.deepEqual(node.mining, first.mining);
  }
  for (const id of nodes) assert.equal(existsSync(join(root, id, 'pip-lab.sqlite')), false);

  // The replica has just the public roster and genesis. Replaying a block
  // cannot require possession of, or access to, a signing service.
  const readOnly = replica(genesis);
  assert.equal((await readOnly('init')).height, 0);
  const sealed = await run(nodes[0], 'block', '1');
  assert.equal(sealed.proposal.world.generation, 1);
  const tampered = structuredClone(sealed);
  const { cells } = tampered.proposal.world;
  tampered.proposal.world.cells = (cells[0] === '0' ? '1' : '0') + cells.slice(1);
  await assert.rejects(readOnly('apply', packet('tampered', tampered)));
  await assert.rejects(readOnly('apply', packet('no-quorum', { ...sealed, votes: sealed.votes.slice(0, 2) })));
  assert.equal((await readOnly('status')).height, 0);
  const file = packet('block', sealed);
  await readOnly('apply', file);
  await assert.rejects(readOnly('apply', file));
  const restored = await readOnly('status');
  assert.equal(restored.tip, first.tip);
  assert.deepEqual(restored.staking, first.staking);
  assert.deepEqual(restored.mining, first.mining);

  // The Life clock and stake rewards continue with quorum even if a node
  // misses a round. A bare generation earns no compute credit.
  const slot = digest([first.chain, first.tip, null, [], nodes[0], '0']);
  writeFileSync(join(fixture.relay, slot + '-vote-' + nodes[3] + '.json'), '{');
  const second = await Promise.all(nodes.slice(0, 3).map(id => run(id, 'mine', '-')));
  for (const node of second) {
    assert.equal(node.height, 2);
    assert.equal(node.tip, second[0].tip);
    assert.deepEqual(node.mining, first.mining);
    assert.equal(node.answer, null);
    assert.ok(BigInt(node.staking.supply) > BigInt(first.staking.supply));
  }
  const late = nodes[3];
  assert.equal((await run(late, 'status')).tip, first.tip);
  const next = await run(nodes[0], 'block', '2');
  assert.equal(next.proposal.parent, first.tip);
  assert.equal(next.votes.length, 3);
  const caughtUp = await run(late, 'apply', packet('next', next));
  assert.deepEqual(caughtUp, second[0]);
});
