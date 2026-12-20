import test from 'node:test';
import assert from 'node:assert/strict';
import { boardMetadata, rankOf, verdictOf } from '../public/governance.js';
import { checkLinks, juryGame, practiceFrames } from '../public/jury.js';
import { pictureFacts } from '../public/jury-card.js';
import { appealGame } from '../public/jury-appeal.js';

function complete(match) {
  for (let i = 0; i < 3; i++) {
    assert.equal(appealGame(match.read()), null);
    match.choose(verdictOf(match.read().count));
    match.move(match.page, 1);
    assert.equal(appealGame(match.read()), null);
    match.move(match.page, 1);
  }
  return match.read();
}

test('the appeal targets the one contested practice story, preserving all three jury results', () => {
  const scene = complete(juryGame());
  const { board } = scene.world;
  const { story, members, eligible, signatures, quorum, opens, closes, effective } = appealGame(scene).read();
  assert.equal(scene.results[story].verdict, 'contested');
  assert.equal(board.traits[story].verdict, 'contested');
  assert.deepEqual([members, eligible, signatures, quorum], [203, 200, 10, 20]);
  assert.deepEqual([opens, closes, effective], [21, 35, 38]);
  const replace = patch => ({ ...scene, world: { ...scene.world, board: { ...board, ...patch } } });
  assert.equal(appealGame(replace({ id: 'outside' })), null);
  assert.equal(appealGame(replace({ traits: [] })), null);
  for (const patch of [{ type: 'Epoch' }, { value: 'another story' }, { verdict: 'false' }]) {
    const traits = board.traits.map((t, i) => i === story ? { ...t, ...patch } : t);
    assert.equal(appealGame(replace({ traits })), null);
  }
});

test('one abstention meets turnout, a tie fails, and only an adopted appeal changes rank after the wait', async () => {
  const match = juryGame(), scene = complete(match);
  const card = pictureFacts(scene), original = scene.world.board;
  const history = await match.history();
  const game = appealGame(scene, () => 0.99);
  const examples = [
    [{ yes: 10, no: 9, abstain: 1 }, 'passes'],
    [{ yes: 10, no: 10, abstain: 0 }, 'tie'],
    [{ yes: 10, no: 9, abstain: 0 }, 'turnout'],
  ];
  for (const [round, [votes, prediction]] of examples.entries()) {
    const step = game.read();
    assert.deepEqual(step.votes, votes);
    assert.equal(step.round, round);
    assert.equal(step.total, 3);
    assert.equal(step.outcome, null);
    assert.equal(step.choice, null);
    assert.equal(game.boardAt(38), original);
    assert.equal(game.choose(round, prediction), true);
    assert.equal(game.read().choice, prediction);
    assert.equal(game.read().outcome, null);
    assert.equal(game.reveal(round), true);
    const result = game.read();
    assert.equal(result.outcome, prediction);
    assert.equal(result.resultDay, prediction === 'passes' ? 38 : 35);
    assert.equal(result.score, round + 1);
    assert.equal(result.before, 147);
    assert.equal(result.after, round === 0 ? 152 : 147);
    for (const day of [0, 21, 34, 35, 37]) assert.equal(game.boardAt(day), original);
    const board = game.boardAt(38);
    if (round === 0) {
      const current = original.traits[step.story];
      assert.deepEqual(board.traits.slice(0, 3), original.traits);
      assert.deepEqual(board.traits[3], { ...current, verdict: 'true', decidedAt: Date.UTC(2031, 1, 8) });
      assert.equal(board.traits.length, 4);
      assert.equal(board.revisions, original.revisions);
      const effective = boardMetadata(board).attributes.filter(a => a.trait_type === 'Myth');
      assert.equal(effective.length, 3);
      assert.equal(effective[step.story].verdict, 'true');
    } else assert.equal(board, original);
    assert.equal(rankOf(board), result.after);
    assert.deepEqual(game.boardAt(40), board);
    assert.deepEqual(pictureFacts(match.read()), card);
    assert.deepEqual(match.read(), scene);
    assert.equal(game.next(round), round < 2);
  }
  assert.deepEqual(await match.history(), history);
  assert.equal(await checkLinks(scene.frames, history), true);
});

test('all six orders work on a single saved mosaic, independent of answers and stale inputs', () => {
  const record = { level: 0, size: 32, generations: 4, levels: '0'.repeat(1024), id: 'unused' };
  const scene = complete(juryGame(practiceFrames([record], record)));
  const orders = new Set();
  for (const a of [0, 0.4, 0.7]) for (const b of [0, 0.6]) {
    const random = [a, b];
    const game = appealGame(scene, () => random.shift());
    const outcomes = [];
    for (let round = 0; round < 3; round++) {
      assert.equal(game.next(round), false);
      assert.equal(game.reveal(round), false);
      assert.equal(game.choose(round, 'unknown'), false);
      assert.equal(game.choose(round - 1, 'tie'), false);
      assert.equal(game.choose(round, 'turnout'), true);
      assert.equal(game.choose(round, 'tie'), true);
      assert.equal(game.next(round), false);
      assert.equal(game.reveal(round - 1), false);
      assert.equal(game.reveal(round), true);
      assert.equal(game.choose(round, 'passes'), false);
      assert.equal(game.reveal(round), false);
      const { before, after, outcome } = game.read();
      assert.equal(before, 19);
      assert.equal(after, outcome === 'passes' ? 24 : 19);
      assert.equal(game.boardAt(38).revisions.length, 1);
      assert.equal(JSON.stringify(game.read()).includes('unused'), false);
      outcomes.push(outcome);
      assert.equal(game.next(round), round < 2);
      assert.equal(game.next(round), false);
    }
    assert.equal(game.read().score, 1);
    orders.add(outcomes.join());
  }
  assert.equal(orders.size, 6);
});
