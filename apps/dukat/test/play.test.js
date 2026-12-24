// The rules of the quests, the puzzles and the exam. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { alive, dice, place, step } from '../src/lib/tiny.ts';
import { DUEL, pip, PUZZLES, today } from '../src/lib/puzzles.ts';
import { CHAPTERS, hearts, isDone, levelOf, LEVELS, news, offered, QUESTS, STAR_XP, xpOf } from '../src/lib/quests.ts';
import { EXAM } from '../src/lib/exam.ts';
import { ICONS } from '../src/lib/icons.ts';
import { replay, stagesOf, Walk } from '../src/lib/board.ts';
import { covered, PATTERNS, turned } from '../src/lib/patterns.ts';

const nobody = { wallet: false, coins: false, staked: false, member: false, voted: false, answered: false, proposed: false, worlds: 0, side: 0, round: 0, mail: false, carried: 0, wins: 0, node: false, signs: false, height: 0, clean: false, company: 0, hearts: 0, stars: 0, allStars: PUZZLES.length * 3, counts: {} };
const all = Object.fromEntries(QUESTS.map((q) => [q.id, 1]));

/** Runs a board as src/lib/life.svelte.ts does, until it repeats or the puzzle's time is over. */
function run(cells, { side, until }) {
	const squares = alive(cells);
	const seen = new Map([[cells.join(''), 0]]);
	for (let generation = 1; generation <= until; generation++) {
		cells = step(cells, side);
		if (!alive(cells)) return { squares, generation, alive: 0, every: 0, settled: 0 };
		const settled = seen.get(cells.join(''));
		if (settled !== undefined) return { squares, generation, alive: alive(cells), every: generation - settled, settled };
		seen.set(cells.join(''), generation);
	}
	return { squares, generation: until, alive: alive(cells), every: 0, settled: 0 };
}
const pattern = (name) => PATTERNS.find((p) => p.name === name).rows;

test('a small board lives by the rule, also across its edges', () => {
	const glider = place(pattern('Glider'), 8);
	let cells = glider;
	for (let i = 0; i < 32; i++) cells = step(cells, 8);
	assert.deepEqual(cells, glider);
	assert.equal(alive(step(place(['##'], 6), 6)), 0);
});

test('every puzzle can be solved with three stars, and an empty hand gets none', () => {
	const best = { still: ['##', '##'], blink: ['###'], travel: pattern('Glider'), goodbye: ['#....', '##...', '.....', '.#...', '###..'], beat: ['##########'], bang: pattern('R-pentomino'), long: pattern('Acorn') };
	for (const p of PUZZLES) {
		const cells = place(best[p.id], p.side);
		assert.ok(alive(cells) <= p.most, p.id);
		assert.equal(p.judge(run(cells, p)), 3, p.id);
		assert.equal(p.judge(run(place(['#'], p.side), p)), 0, p.id + ' with one square');
	}
	const travel = PUZZLES.find((p) => p.id === 'travel');
	assert.equal(travel.judge(run(place(pattern('Spaceship'), 32), travel)), 2);
	const beat = PUZZLES.find((p) => p.id === 'beat');
	assert.equal(beat.judge(run(place(pattern('Glider'), 32), beat)), 0, 'a glider flies, so it is no beat');
});

test('Pip draws the same on every computer, keeps to the rule and can be beaten', () => {
	const days = Array.from({ length: 28 }, (_, i) => pip('2027-02-' + String(i + 1).padStart(2, '0')));
	for (const d of days) {
		assert.equal(alive(d.cells), DUEL.most);
		assert.ok(d.alive > 0 && d.alive < 160);
	}
	assert.deepEqual(pip('2026-12-24'), pip('2026-12-24'));
	assert.notDeepEqual(days[0].cells, days[1].cells);
	assert.equal(dice('Pip')(), dice('Pip')());
	assert.equal(today(new Date(2026, 0, 5)), '2026-01-05');
});

test('a day can always be won with twelve squares', () => {
	const roll = dice('player');
	for (const day of ['2026-12-24', '2026-12-25', '2026-12-30', '2027-01-01', '2027-06-01']) {
		const his = pip(day).alive;
		let best = 0;
		for (let i = 0; i < 400 && best <= his; i++) {
			let cells = new Uint8Array(DUEL.side ** 2);
			while (alive(cells) < DUEL.most) cells[(12 + Math.floor(roll() * 7)) * DUEL.side + 12 + Math.floor(roll() * 7)] = 1;
			for (let g = 0; g < DUEL.until; g++) cells = step(cells, DUEL.side);
			best = Math.max(best, alive(cells));
		}
		assert.ok(best > his, `${day}: ${best} against ${his}`);
	}
});

test('quests have their own names, lead to a room and are not done from the start', () => {
	assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length);
	const rooms = readdirSync(new URL('../src/routes', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => '/' + d.name);
	for (const q of QUESTS) {
		assert.ok(['/', ...rooms].includes(q.at.split('?')[0]), q.at);
		assert.equal(isDone(q, nobody), false, q.id);
	}
	assert.equal(news({}, nobody).length, 0);
});

test('a quest is told once, and XP adds up', () => {
	const facts = { ...nobody, wallet: true, coins: true, counts: { send: 1 } };
	const found = news({}, facts);
	assert.deepEqual(found.map((q) => q.id), ['wallet', 'coins', 'send']);
	const known = { wallet: 1, coins: 1, send: 1 };
	assert.equal(news(known, facts).length, 0);
	assert.equal(xpOf(known, 2), 35 + 2 * STAR_XP);
	// What was done stays done, also when the coins are spent.
	assert.equal(xpOf(known, 0), 35);
});

test('no quest pays for a way to vote, for an amount or for a dangerous button', () => {
	const words = JSON.stringify(CHAPTERS).toLowerCase();
	assert.doesNotMatch(words, /begin again|renew|take back|signing key|more coins|vote yes|vote no/);
	assert.equal(isDone(QUESTS.find((q) => q.id === 'vote'), { ...nobody, voted: true }), true);
});

test('every level can be reached by one person with one computer', () => {
	assert.ok(LEVELS.every((l, i) => !i || l.from > LEVELS[i - 1].from));
	assert.deepEqual([0, 29, 30, 5000].map(levelOf), [0, 0, 1, LEVELS.length - 1]);
	const others = ['company', 'four', 'answer', 'solve', 'widest', 'forever', 'carried', 'earned', 'round']; // these need more people, a newer chain, or luck
	const alone = Object.fromEntries(Object.entries(all).filter(([id]) => !others.includes(id)));
	assert.ok(xpOf(alone, PUZZLES.length * 3) >= LEVELS.at(-1).from);
});

test('the creatures come round again in as many steps as their film has', () => {
	for (const l of LEVELS.filter((l) => l.name !== 'Glider gun')) {
		const start = place(l.rows, l.side);
		let cells = start;
		for (let i = 0; i < l.every; i++) cells = step(cells, l.side);
		assert.deepEqual(cells, start, l.name);
	}
});

test('an older chain is not asked for what it cannot do', () => {
	const newer = QUESTS.filter((q) => !offered(q, nobody)).map((q) => q.id);
	assert.deepEqual(newer, ['widest', 'forever', 'carried', 'earned', 'round']);
	assert.ok(QUESTS.every((q) => offered(q, { ...nobody, mail: true })));
});

test('hearts say what a validator needs', () => {
	const well = { runs: true, signs: true, missed: 0, window: 10000, backupAgeDays: 1, shared: false, freeGb: 50, licenceDays: 900 };
	const full = (c) => hearts({ ...well, ...c }).filter((h) => h.full).map((h) => h.id);
	assert.equal(full({}).length, 5);
	assert.deepEqual(full({ runs: false, signs: false }), ['safe', 'room', 'licence']);
	assert.ok(full({ missed: 100 }).includes('steady') && !full({ missed: 101 }).includes('steady'));
	assert.ok(!full({ backupAgeDays: null }).includes('safe') && !full({ backupAgeDays: 8 }).includes('safe'));
	assert.ok(full({ backupAgeDays: null, shared: true }).includes('safe'));
	assert.ok(!full({ freeGb: 19 }).includes('room') && !full({ licenceDays: 0 }).includes('licence'));
});

test('the exam has five questions with one right answer each', () => {
	assert.equal(EXAM.length, 5);
	for (const q of EXAM) assert.ok(new Set(q.answers).size === 3 && q.right in q.answers && q.why);
	assert.ok(new Set(EXAM.map((q) => q.right)).size > 1);
});

test('every icon is a whole picture', () => {
	for (const [name, rows] of Object.entries(ICONS)) assert.ok(rows.length === 9 && rows.every((r) => /^[.#]{11}$/.test(r)), name);
});

test('a pattern can be turned and goes on across the edges', () => {
	assert.deepEqual(turned(['#..', '##.']), ['##', '#.', '..']);
	assert.deepEqual(covered(['##', '##'], 0, 0, 8).sort((a, b) => a - b), [0, 7, 56, 63]);
});

test('a world can be walked one generation at a time, and its heat adds up', () => {
	const glider = place(pattern('Glider'), 32);
	const boards = [glider];
	for (let i = 0; i < 4; i++) boards.push(step(boards[i], 32));
	const pack = (cells) => {
		const out = new Uint8Array(cells.length / 8);
		cells.forEach((c, i) => c && (out[i >> 3] |= 1 << (i & 7)));
		return Buffer.from(out).toString('base64');
	};
	// Pictures of generation 0 and 8 only: what lies between is worked out.
	const big = place(pattern('R-pentomino'), 64);
	let end = big;
	for (let i = 0; i < 8; i++) end = step(end, 64);
	const none = pack(new Uint8Array(4096));
	const world = { boards: boards.map((b) => b.join('')), match: { color: 2 }, grown: [{ number: 1, side: 64, generations: [0, 8], boards: [pack(big), pack(end)], pip: [none, none], solvers: [pack(big), pack(end)], own: false }] };
	const walk = new Walk(stagesOf(world), 2);
	assert.equal(replay(walk.stages).length, 5 + 10 + 2);
	assert.deepEqual(walk.at({ stage: 1, generation: 8 }), Uint8Array.from(end, (c) => c * 5));
	let cells = big;
	for (let g = 1; g < 8; g++) {
		cells = step(cells, 64);
		assert.deepEqual(walk.at({ stage: 1, generation: g }), Uint8Array.from(cells, (c) => c * 5), 'generation ' + g);
	}
	const { who, strong } = walk.heat({ stage: 0, generation: 4 });
	assert.equal(alive(who.map((c) => (c ? 1 : 0))), new Set(boards.flatMap((b) => [...b.keys()].filter((i) => b[i]))).size);
	assert.ok(Math.max(...strong) <= 1);
	assert.deepEqual(walk.onward({ stage: 0, generation: 4 }, 1), { stage: 1, generation: 0 });
	assert.deepEqual(walk.onward({ stage: 1, generation: 0 }, -1), { stage: 0, generation: 4 });
	assert.equal(walk.onward({ stage: 1, generation: 8 }, 1), null);
});
