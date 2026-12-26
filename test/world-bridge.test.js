import assert from 'node:assert/strict';
import test from 'node:test';

// The part of the page about bridges reads the document only when it is used.
globalThis.document ??= { querySelectorAll: () => [], getElementById: () => null };
const B = await import('../tools/dukat-chain/cmd/dukat-wallet/page/bridge.js');

const east = { x: 100, y: 50, long: 12, east: true }, south = { x: 100, y: 50, long: 12, east: false };

test('a bridge is three squares wide and as long as the chain says', () => {
  for (const [span, turn] of [[east, (a, b) => [a, b]], [south, (a, b) => [b - 50 + 100, a - 100 + 50]]]) {
    let n = 0;
    for (let x = 95; x < 120; x++) for (let y = 45; y < 55; y++) if (B.covers(span, ...turn(x, y))) n++;
    assert.equal(n, 36);
  }
  assert.ok(B.covers(east, 100, 49) && B.covers(east, 111, 51)); assert.ok(!B.covers(east, 112, 50) && !B.covers(east, 99, 50) && !B.covers(east, 100, 52));
  for (const span of [east, south]) { const { x, y } = B.stoneOf(span); assert.ok(!B.covers(span, x, y), 'the stone stands beside it'); const m = B.middleOf(span); assert.ok(B.covers(span, m.x, m.y)); }
});

test('a trip walks only over the bridges that stood when it began', () => {
  const seen = { bridge: 2, bridges: [{ age: 0, span: east, stands: true }, { age: 1, span: south, stands: false }, { age: 2, span: south, stands: true }] };
  const ages = (trip) => B.standing(seen, trip).map((b) => b.age);
  assert.deepEqual(ages(null), [0, 2]); assert.deepEqual(ages({ bridges: 3 }), [0, 2]); assert.deepEqual(ages({ bridges: 1 }), [0]); assert.deepEqual(ages({ bridges: 0 }), []);
  assert.equal(B.present(seen).age, 2);
  assert.deepEqual(B.standing({}, null), [], 'a chain from before the bridges'); assert.equal(B.present({}), undefined);
});

test('what the store lacks is paid with something else, or the role waits', () => {
  const role = { cost: { wood: 200, ore: 100 }, swap: { wood: 320, ore: 40 } };
  assert.deepEqual(B.price(role, { wood: 200, ore: 100 }), { goods: role.cost, swap: false });
  assert.deepEqual(B.price(role, { wood: 330, ore: 40 }), { goods: role.swap, swap: true });
  assert.equal(B.price(role, { wood: 300, ore: 40 }), null);
  assert.deepEqual(B.price({ cost: {}, swap: {} }, {}), { goods: {}, swap: false });
});

test('an answer is written as the chain reads it', () => {
  assert.deepEqual([...Buffer.from(B.written([[5, 0], [11, 11]]), 'base64')], [5, 0xbb]);
});
