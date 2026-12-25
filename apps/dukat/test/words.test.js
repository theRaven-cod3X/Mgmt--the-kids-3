// What a tried proposal says, and how typed amounts reach the chain. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speak } from '../src/lib/tongue.ts';
import { called, sides, written } from '../src/lib/words.ts';

const ana = 'dukat1mrn4mcpmg8rth7cpfs2vehxyn7hxphmrrpk9gu';

test('a tried change comes apart into what, before and after', () => {
	assert.deepEqual(sides({ what: 'treasury', before: '1', after: '2', says: 'the treasury: 5 DUKT, then 4.5 DUKT' }), { what: 'the treasury', before: '5 DUKT', after: '4.5 DUKT' });
	assert.equal(sides({ what: 'x', before: '', after: 'y', says: 'a grant for: tea: nothing, then two, or three' }).after, 'two, or three');
	assert.deepEqual(sides({ what: 'x', before: '', after: '', says: 'said in another way' }), { what: 'x', before: 'said in another way', after: '' });
});

test('an address becomes a name, or its short form', () => {
	assert.equal(called(`${ana} gets coins`, new Map([[ana, 'Ana']])), 'Ana gets coins');
	assert.equal(called(`member ${ana}`, new Map()), 'member dukat1mrn4mc…rpk9gu');
	assert.equal(called('it does not hold 99999999000000 udukat, 1234.5 DUKT', new Map()), 'it does not hold 99,999,999 DUKT, 1,234.5 DUKT');
});

test('amounts inside a proposal are read like every other amount', async () => {
	await speak('de');
	const p = { kind: 'ordinary', title: 'Tea, for 2,5', summary: '', amount: '2,5', grants: [{ to: ana, amount: '1,25', purpose: 'a, b' }] };
	const { proposal, amount } = written({ do: 'propose', proposal: p });
	assert.equal(amount, undefined);
	assert.equal(proposal.amount, '2.5');
	assert.deepEqual(proposal.grants, [{ to: ana, amount: '1.25', purpose: 'a, b' }]);
	assert.equal(proposal.title, 'Tea, for 2,5');
	assert.equal('proposal' in written({ do: 'send', amount: '1' }), false);
	await speak('en');
});
