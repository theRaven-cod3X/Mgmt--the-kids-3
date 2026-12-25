import assert from 'node:assert/strict';
import test from 'node:test';

const { CAT, DOG, EARTH, MOMENTS, STORY, SPEAKERS, VOICE, fitting, line, next, question } = await import('../tools/dukat-chain/cmd/dukat-wallet/page/lines.js');

test('the Dog and the Cat have a line for every moment, short enough for the model and free of promises', () => {
  assert.equal(new Set(Object.values(MOMENTS)).size, Object.keys(MOMENTS).length);
  const all = [...STORY];
  for (const voice of [DOG, CAT]) for (const m of Object.values(MOMENTS)) { if (voice === DOG ? m === MOMENTS.race : m > 25 && m < MOMENTS.race) continue; const numbers = fitting(voice, m, 0); assert.ok(numbers.length, `${voice} ${m}`); for (const n of numbers) all.push(line(voice, m, n)); }
  for (const m of [MOMENTS.start, MOMENTS.ready]) all.push(line(EARTH, m, 1));
  assert.equal(new Set(all).size, all.length); for (const text of all) { assert.ok(text.length <= 160, text); assert.doesNotMatch(text, /DUKT|coin|price|buy|hurry|come back|stake|bet\b/i); }
  assert.equal(line(EARTH, MOMENTS.city, 1), null); assert.equal(line(9, 1, 1), null); assert.deepEqual(Object.keys(SPEAKERS).map(Number), [2, 3, 4, ...new Set(Object.values(VOICE).filter((v) => v > EARTH))]);
});

test('no line comes twice in a row, and the model only gets approved lines', () => {
  let last = 0; const heard = []; for (let k = 0; k < 8; k++) { const n = next(DOG, MOMENTS.press, last); assert.notEqual(n, last); heard.push(last = n); } assert.deepEqual(heard, [1, 2, 3, 4, 1, 2, 3, 4]);
  assert.equal(next(CAT, MOMENTS.sent, 1), 1, 'where there is one line, it is said again'); assert.equal(next(EARTH, MOMENTS.city), 0);
  const q = question(CAT, MOMENTS.press, 2); assert.equal(q.written, true); assert.deepEqual(q.moves.map((m) => m.id), ['1', '3', '4']); for (const { id, does } of q.moves) assert.equal(does, line(CAT, MOMENTS.press, Number(id)));
});
