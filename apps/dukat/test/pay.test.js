// The diary of the pay: what came on top of the last look, day by day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lately, noted } from '../src/lib/pay.ts';

const at = (day, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute);

test('the first look counts nothing, and each later one counts what came on top', () => {
	let d = noted(null, { mining: 5, 'stake:a': 2 }, at(25));
	assert.deepEqual(d.days, {});
	d = noted(d, { mining: 5, 'stake:a': 2.5 }, at(25, 12, 1));
	d = noted({ ...d, at: at(26, 0, 0).getTime() }, { mining: 6, 'stake:a': 3 }, at(26, 0, 1));
	assert.deepEqual(d.days, { '2026-12-25': { stake: 0.5 }, '2026-12-26': { mining: 1, stake: 0.5 } });
	assert.equal(d.since, '2026-12-25');
});

test('collecting is no loss, a new validator counts from nothing, and a silent source is left as it was', () => {
	let d = noted(null, { mining: 1, 'stake:a': 4, 'stake:b': 4 }, at(26));
	d = noted(d, { 'stake:a': 0.25, 'stake:b': 4 }, at(26, 12, 1));
	assert.deepEqual(d.days['2026-12-26'], { stake: 0.25 }, 'what lies with another validator is not counted again');
	d = noted(d, { mining: 1.5, 'stake:c': 1 }, at(26, 12, 2));
	assert.deepEqual(d.days['2026-12-26'], { stake: 1.25, mining: 0.5 });
});

test('what came while nobody watched is shared out by time, and a clock that was put back adds it to its day', () => {
	const d = noted(noted(null, { jobs: 0 }, at(20, 12)), { jobs: 4 }, at(22, 12));
	assert.deepEqual(d.days, { '2026-12-20': { jobs: 1 }, '2026-12-21': { jobs: 2 }, '2026-12-22': { jobs: 1 } });
	assert.deepEqual(noted(d, { jobs: 5 }, at(21, 9)).days['2026-12-21'], { jobs: 3 });
});

test('it keeps sixty days and shows the empty ones too', () => {
	let d = noted(null, { jobs: 0 }, new Date(2026, 0, 1));
	for (let i = 1; i <= 80; i++) d = noted({ ...d, at: new Date(2026, 0, 1 + i).getTime() }, { jobs: i }, new Date(2026, 0, 1 + i));
	assert.equal(Object.keys(d.days).length, 60);
	const days = lately(d, new Date(2026, 2, 24, 23), 7);
	assert.deepEqual(days.map((x) => x.at.getDate()), [18, 19, 20, 21, 22, 23, 24]);
	assert.deepEqual(days.map((x) => x.jobs), [1, 1, 1, 1, 1, undefined, undefined]);
});
