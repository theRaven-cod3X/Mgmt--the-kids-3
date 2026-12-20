import test from 'node:test';
import assert from 'node:assert/strict';
import { juryGame, practiceFrames } from '../public/jury.js';
import { verdictOf } from '../public/governance.js';
import { CARD_WORDS, pictureFacts } from '../public/jury-card.js';
import { inEveryLanguage } from '../public/i18n.js';

function complete(match, correct) {
  for (let i = 0; i < 3; i++) {
    assert.equal(pictureFacts(match.read()), null);
    const verdict = verdictOf(match.read().count);
    match.choose(i < correct ? verdict : verdict === 'true' ? 'false' : 'true');
    assert.ok(match.move(match.page, 1));
    assert.equal(pictureFacts(match.read()), null);
    assert.ok(match.move(match.page, 1));
  }
  return match.read();
}

test('every score can take home the last mosaic, with the same rank for the same world', () => {
  for (let score = 0; score <= 3; score++) {
    const match = juryGame(), end = complete(match, score);
    const picture = pictureFacts(end);
    assert.deepEqual(picture, { levels: end.frames.at(-1).levels, total: 3, score,
      generations: 132, stories: 15, rank: 147 });
    assert.ok(Object.isFrozen(picture));
    assert.ok(match.move(match.page, -1));
    assert.equal(pictureFacts(match.read()), null);
  }
});

test('a practice picture drops player, account, wallet, proof, individual answers and game identifiers', () => {
  const local = { id: 'local', levels: '43'.repeat(512), generations: 13, level: 0, size: 32, name: 'local' };
  const study = practiceFrames([local], local);
  const scene = complete(juryGame(study), 1);
  const extra = { player: {}, address: {}, wallet: {}, account: {}, proof: {}, id: {}, nickname: {}, handle: {}, at: {} };
  const picture = pictureFacts({ ...scene, ...extra, world: { ...scene.world, ...extra } });
  assert.deepEqual(picture, { levels: local.levels, total: 3, score: 1, generations: 13, stories: 15, rank: 28 });
});

test('incomplete or unreadable results never enter the picture maker', () => {
  const scene = complete(juryGame(), 3);
  for (const fields of [{ levels: '' }, { levels: '5'.repeat(1024) }, { levels: '0'.repeat(1023) + '\n' },
    { total: 4 }, { score: 4 }, { score: -1 }, { score: 1.5 }, { world: { ...scene.world, rank: '1' } },
    { world: { ...scene.world, stories: NaN } }, { world: { ...scene.world, generations: Infinity } }]) {
    assert.equal(pictureFacts({ ...scene, ...fields }), null);
  }
});

test('all supported languages cover the picture and download warning', () => {
  const codes = Object.keys(inEveryLanguage('Play'));
  assert.equal(codes.length, 35);
  for (const key of [...Object.values(CARD_WORDS), 'Pip’s world jury', 'Generations', 'Story points',
    'World rank', 'Correct predictions: {n} of {total}.', 'Practice only. No vote is cast, nothing is minted and no funds move.']) {
    const values = inEveryLanguage(key);
    assert.deepEqual(Object.keys(values), codes, key);
    for (const text of Object.values(values)) {
      assert.ok(text.trim());
      assert.deepEqual(text.match(/\{\w+\}/g)?.sort(), key.match(/\{\w+\}/g)?.sort());
    }
  }
});
