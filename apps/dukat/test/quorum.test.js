import assert from 'node:assert/strict';
import test from 'node:test';
import { goesOn, standing } from '../src/lib/quorum.ts';

test('four equal validators can do without one, and not without two', () => {
	assert.deepEqual([0, 1000, 2000].map((away) => standing(4000, away, 1000)), ['safe', 'tight', 'still']);
	assert.equal(standing(3000, 0, 1000), 'tight', 'exactly two thirds are not enough');
	assert.equal(standing(4100, 0, 1100), 'safe');
	assert.equal(standing(1000, 0, 1000), 'tight', 'the only one is needed');
	assert.equal(goesOn(3000, 1000), false);
});
