import test from 'node:test';
import assert from 'node:assert/strict';
import { sizes, MAX_LEVEL } from '../public/life.js';
import { nextSquare } from '../public/zoomboard.js';

const widths = new Set();
for (let level = 0; level <= MAX_LEVEL; ++level) {
  const { small, big } = sizes(level);
  widths.add(small).add(big);
}

test('drawing arrows stay on the same board and never wrap at an edge', () => {
  for (const n of widths) {
    for (let i = 0; i < n * n; ++i) {
      const x = i % n, y = Math.floor(i / n);
      assert.equal(nextSquare(i, n, 'ArrowLeft'), x ? i - 1 : i);
      assert.equal(nextSquare(i, n, 'ArrowRight'), x < n - 1 ? i + 1 : i);
      assert.equal(nextSquare(i, n, 'ArrowUp'), y ? i - n : i);
      assert.equal(nextSquare(i, n, 'ArrowDown'), y < n - 1 ? i + n : i);
    }
  }
});

test('row and board shortcuts work the same on button grids and larger canvas drawings', () => {
  for (const n of widths) {
    const midpoint = Math.floor(n / 2);
    for (let row = 0; row < n; ++row) {
      const i = row * n + midpoint;
      assert.equal(nextSquare(i, n, 'Home'), row * n);
      assert.equal(nextSquare(i, n, 'End'), row * n + n - 1);
      assert.equal(nextSquare(i, n, 'Home', true), 0);
      assert.equal(nextSquare(i, n, 'End', true), n * n - 1);
    }
    for (const key of [' ', 'Enter', 'Tab', 'Escape', '+', '-', '0']) {
      assert.equal(nextSquare(0, n, key), null, key + ' is not cursor movement');
    }
  }
});
