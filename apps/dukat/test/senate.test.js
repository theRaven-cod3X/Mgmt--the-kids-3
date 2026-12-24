// The Senate and the common life in words, and what a ballot paper writes. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, election, goesOn, grantRoad, INKS, nameOf, onPaper, readBallot, seatsOnPaper, winner, writeBallot } from '../src/lib/senate.ts';

const candidate = (number, seat, more = {}) => ({ number, seat, addr: 'dukat1candidate' + number, name: 'Candidate ' + number, statement: '', link: null, endorsements: 10, needed: 10, backed: false, stood_down: false, approvals: 0, runoff_votes: 0, ...more });
const vote = (more = {}) => ({
	id: 1, occasion: 'term', term: 1, state: 'voting', vote: 1, opens: 0, closes: 100, votes_end: 200, opened_by: 300, runoff_ends: 400, runoff_opened_by: 500, takes_seat: 900,
	seats: [3, 14, 17], candidates: [candidate(1, 3), candidate(2, 3), candidate(3, 14, { endorsements: 9 }), candidate(4, 17, { stood_down: true }), candidate(5, 3)],
	results: [{ seat: 3, state: 'open', ballots: 0, runoff: [], runoff_ballots: 0 }], sealed: [0, 0], opened: [0, 0], lots: [], may: true, handed: false, shown: false, ...more,
});

test('a ballot is written the one way the contract reads it, and read back', () => {
	assert.equal(writeBallot({ 14: [], 3: [4, 1, 4] }), '3=1,4;14=', 'seats and numbers in order, none twice');
	assert.deepEqual(readBallot('3=1,4;14='), { 3: [1, 4], 14: [] });
	assert.deepEqual(readBallot(''), {});
	assert.equal(writeBallot(readBallot('1=2;27=9')), '1=2;27=9');
});

test('only backed candidates who still stand are on the paper, and a runoff has two', () => {
	assert.deepEqual(onPaper(vote(), 3).map((c) => c.number), [1, 2, 5]);
	assert.deepEqual(seatsOnPaper(vote()), [3], 'one lacks a backer, one stood down');
	const second = vote({ vote: 2, results: [{ seat: 3, state: 'runoff', ballots: 9, runoff: [2, 5], runoff_ballots: 0 }] });
	assert.deepEqual(onPaper(second, 3).map((c) => c.number), [2, 5]);
});

test('every state of an election has a place on its road', () => {
	for (const state of ['soon', 'nominations', 'voting', 'opening', 'ready', 'counted'])
		for (const n of [1, 2]) {
			const road = election(vote({ state, vote: n }), 50);
			assert.ok(road.at < road.stages.length && road.says.length > 7, state);
		}
	assert.equal(election(vote({ state: 'opening' }), 250).stages.length, 4);
	assert.equal(election(vote({ state: 'opening', vote: 2 }), 450).at, 4);
});

test('a counted election stays in view until its winners sit down', () => {
	const counted = vote({ state: 'counted', results: [{ seat: 3, state: 'won', won: 2, ballots: 9, runoff: [], runoff_ballots: 0 }, { seat: 14, state: 'empty', ballots: 9, runoff: [], runoff_ballots: 0 }] });
	assert.ok(goesOn(vote(), 5000) && goesOn(counted, 899) && !goesOn(counted, 900));
	assert.equal(winner(counted, 3).number, 2);
	assert.equal(winner(counted, 14), undefined);
	assert.equal(winner(vote(), 3), undefined);
});

test('a grant tells who can do what next', () => {
	const grant = { stage: 'working', due: 1000, objections_until: null };
	assert.match(grantRoad(grant, 10).says, /first half is paid/);
	assert.match(grantRoad(grant, 1001).says, /send the second half back/);
	assert.match(grantRoad({ ...grant, stage: 'published', objections_until: 50 }, 10).says, /object/);
	assert.match(grantRoad({ ...grant, stage: 'published', objections_until: 50 }, 60).says, /second half paid/);
});

test('names come from the Senate, and an unknown address is shortened', () => {
	const senate = { founder: 'dukat1founder', seats: [{ seat: 1, holder: { addr: 'dukat1holder', name: 'Ana' } }, { seat: 2, holder: null }], elections: [vote()] };
	assert.equal(nameOf('dukat1founder', senate), 'the Founder');
	assert.equal(nameOf('dukat1holder', senate), 'Ana');
	assert.equal(nameOf('dukat1candidate2', senate), 'Candidate 2');
	assert.equal(nameOf('dukat1qqqqqqqqqqqqqqqqqqqqqqqqabcdef', senate), 'dukat1qqqqqq…abcdef');
	assert.equal(COLOURS.length, INKS.length);
});
