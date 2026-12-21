import test from 'node:test';
import assert from 'node:assert/strict';
import { application } from '../scripts/life-abci.mjs';
import { lifeDemo } from '../scripts/life-demo.mjs';

test('ABCI proposals replay independently of the proposer and advance only on commit', async () => {
  const { proof, frames } = await lifeDemo(18);
  const { start, roster, blocks } = proof;
  const peers = [application({ start, roster }), application({ start, roster })];
  const observer = application({ start, roster });
  for (const { proposal } of blocks) {
    const { height, work, stake, fault } = proposal;
    const batch = work ? { stake, work, fault } : undefined;
    const [leader, other] = height % 2 ? peers : peers.slice().reverse();
    const { tx } = leader.transition({ op: 'prepare', height, batch });
    assert.deepEqual(JSON.parse(tx), proposal);
    const check = { op: 'process', height, tx };
    assert.deepEqual(leader.transition(check), other.transition(check));
    const expected = other.transition(check);
    assert.equal(expected.hash, frames[height - 1].tip);
    assert.equal(expected.beeps, frames[height - 1].beeps);
    assert.throws(() => other.transition({ op: 'commit', height }));
    for (const patch of [{ at: proposal.at + 1 }, { root: proposal.parent },
      { world: { ...proposal.world, generation: 0 } }, { extra: 'unexpected' }]) {
      assert.throws(() => other.transition({ ...check, tx: JSON.stringify({ ...proposal, ...patch }) }));
    }
    // A block-sync observer can independently finalize without having voted.
    for (const app of [...peers, observer]) {
      assert.deepEqual(app.transition({ ...check, op: 'finalize' }), expected);
      assert.throws(() => app.transition(check));
      assert.deepEqual(app.transition({ op: 'commit', height }), expected);
      assert.throws(() => app.transition({ op: 'commit', height }));
      assert.throws(() => app.transition(check));
    }
  }
});
