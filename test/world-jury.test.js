import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { RULES, verdictOf } from '../public/governance.js';
import { checkLinks, exampleFrames, juryGame, makeLinks, practiceFrames, practiceJuries, preview } from '../public/jury.js';

const frames = exampleFrames();
const juries = practiceJuries(() => 0);

test('the example is one growing Conway world, from a block through an oscillator to a travelling pattern', () => {
  assert.deepEqual(frames.map(f => f.generations), [1, 2, 132]);
  for (const { levels } of frames) assert.match(levels, /^[0-4]{1024}$/);
  assert.equal(new Set(frames.map(f => f.levels)).size, 3);
  assert.deepEqual(exampleFrames(), frames);
});

test('each practice game has three full fictional juries with three different verdicts', () => {
  for (let i = 0; i <= 100; i++) {
    const juries = practiceJuries(() => i / 101);
    for (const { true: yes, between, false: no } of juries) {
      assert.equal(yes + no + between, RULES.jurySize);
    }
    assert.deepEqual(juries.map(j => verdictOf(j)).sort(), ['contested', 'false', 'true']);
  }
});

test('rank follows revisions and decided stories only, independently of predictions or revisiting a step', async () => {
  const links = await makeLinks(frames);
  let earned = 0;
  for (const [step, jury] of juries.entries()) {
    const before = preview(frames, juries, step, false, links);
    assert.equal(before.board.traits.length, step);
    assert.equal(before.stories, earned);
    earned += RULES.rank[verdictOf(jury)];
    const after = preview(frames, juries, step, true, links);
    assert.equal(after.board.traits.length, step + 1);
    assert.equal(after.rank, frames[step].generations + earned);
    assert.equal(after.board.revisions.length, step + 1);
    assert.deepEqual(after.metadata.history, links.slice(0, step + 1));
    assert.deepEqual(after, preview(frames, juries, step, true, links));
    assert.equal(preview(frames, juries, step, true, null).rank, after.rank);
  }
  const last = preview(frames, juries, 2, true, links);
  assert.equal(last.rank, 147);
  assert.deepEqual(last.metadata.attributes.slice(3).map(a => a.value), ['House', 'Heart', 'Rocket']);
  assert.throws(() => preview(frames, juries, 3, true, links));
  assert.throws(() => preview(frames, juries, 0, true, links.slice(1)));
  assert.throws(() => preview([], juries, 0, false, null));
});

test('each practice revision links only the displayed mosaic, count, position and previous link', async () => {
  const links = await makeLinks(frames);
  for (const [index, frame] of frames.entries()) {
    const payload = JSON.stringify(['pip/world-jury/v1', index, links[index - 1] ?? null, frame.generations, frame.levels]);
    assert.equal(links[index], createHash('sha256').update(payload).digest('hex'));
  }
  const { board } = preview(frames, juries, 2, true, links);
  assert.equal(await checkLinks(frames, board), true);
  assert.equal(await checkLinks(frames.slice(1), board), false);
  assert.equal(await checkLinks([{ ...frames[0], levels: '0'.repeat(1024) }, ...frames.slice(1)], board), false);
  for (const field of [{ prev: null }, { proof: links[0] }, { generations: 3 }]) {
    const revisions = board.revisions.map((r, i) => i === 1 ? { ...r, ...field } : r);
    assert.equal(await checkLinks(frames, { ...board, revisions }), false);
  }
});

test('one selected solo game contributes a single thumbnail, even after three stories', async () => {
  const record = { level: 2, size: 128, ...frames[2], id: 'local', parent: 'other', team: 'example', name: 'example' };
  const study = practiceFrames([record], record);
  assert.deepEqual(study, [frames[2]]);
  const links = await makeLinks(study);
  const { board, metadata } = preview(study, juries, 2, true, links);
  assert.equal(board.revisions.length, 1);
  assert.equal(board.traits.length, 3);
  assert.equal(await checkLinks(study, board), true);
  assert.doesNotMatch(JSON.stringify(metadata), /local|example|other/);
  assert.equal(practiceFrames([record], { ...record }), null);
  for (const invalid of [{ versus: true }, { size: 64 }, { level: 3 }, { generations: 133 },
    { generations: -1 }, { generations: 3.2 }, { levels: '0' }, { levels: '5'.repeat(1024) }]) {
    const item = { ...record, ...invalid };
    assert.equal(practiceFrames([item], item), null);
  }
});

test('choosing, revealing and reading the rules cannot add points twice or skip questions', async () => {
  const match = juryGame();
  assert.equal(await match.history(), null);
  assert.equal(match.move(0, -1), false);
  assert.equal(match.move(0, 1), false);
  assert.equal(match.choose('abstain'), false);
  for (let i = 0; i < 3; i++) {
    const { page, count, round, score } = match.read();
    assert.equal(round, i);
    assert.equal(score, i);
    assert.equal(match.choose(verdictOf(count)), true);
    assert.equal(match.read().page, page);
    assert.equal(match.read().score, i);
    assert.equal(match.move(page, 1), true);
    assert.equal(match.move(page, 1), false);
    assert.equal(match.choose('true'), false);
    assert.equal(match.read().score, i + 1);
    assert.equal(match.move(page + 1, -1), true);
    assert.equal(match.read().score, i);
    assert.equal(match.move(page, 1), true);
    assert.equal(match.move(page + 1, 1), true);
  }
  assert.equal(match.read().score, 3);
  assert.equal(match.read().world.rank, 147);
  assert.equal(match.read().complete, true);
  assert.equal(match.move(6, 1), false);
  assert.equal(await checkLinks(frames, await match.history()), true);
  const retry = juryGame();
  assert.equal(retry.read().score, 0);
  assert.equal(retry.read().choice, null);
  assert.equal(await retry.history(), null);
  for (let i = 0; i < 3; i++) {
    retry.choose(verdictOf(retry.read().count) === 'true' ? 'false' : 'true');
    retry.move(2 * i, 1);
    retry.move(2 * i + 1, 1);
  }
  assert.equal(retry.read().score, 0);
  assert.equal(retry.read().world.rank, match.read().world.rank);
});
