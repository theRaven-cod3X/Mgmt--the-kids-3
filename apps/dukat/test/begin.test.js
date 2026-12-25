// The introduction goes on where it was left, and asks nothing twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resume, steps } from '../src/lib/begin.ts';

const is = (wallet, chain, coins) => ({ wallet, chain, coins });
test('an invited person passes what is done already', () => {
	assert.equal(resume('invited', 'invitation', is(false, false, false)), 'invitation');
	assert.equal(resume('invited', 'invitation', is(false, true, false)), 'wallet');
	assert.equal(resume('invited', 'invitation', is(true, true, false)), 'coins');
	assert.equal(resume('invited', 'invitation', is(true, true, true)), 'first');
	assert.equal(resume('own', 'wallet', is(true, true, true)), 'first');
	assert.equal(resume('look', 'end', is(false, false, false)), 'end');
});
test('every way begins and ends alike', () => {
	for (const way of ['invited', 'own', 'look']) {
		assert.deepEqual(steps(way).slice(0, 3), ['hello', 'what', 'way']);
		assert.equal(steps(way).at(-1), 'end');
	}
	assert.ok(steps('own').indexOf('wallet') < steps('own').indexOf('chain'), 'the first coins go to a wallet that is there');
});
