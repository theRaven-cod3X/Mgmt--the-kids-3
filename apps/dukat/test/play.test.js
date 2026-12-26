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
import { dig, FIELD, FIRST, found, newest, PACE, pace, rarest, reached, seed, SPECIES } from '../src/lib/fossils.ts';
import { GONE, gone, news as since } from '../src/lib/away.ts';
import { bar, BEATS, pitch } from '../src/lib/music.ts';
import { lines } from '../src/lib/guide.ts';
import { seasonOf } from '../src/lib/season.ts';
import { STORY } from '../src/lib/story.ts';
import { farApart, shares } from '../src/lib/land.ts';
import { continents } from '../src/lib/planet-map.js';
import { covered, MOST, PATTERNS, readPresets, trimmed, turned, WIDEST } from '../src/lib/patterns.ts';

const nobody = { wallet: false, coins: false, staked: false, member: false, voted: false, answered: false, proposed: false, worlds: 0, side: 0, round: 0, mail: false, planets: false, opened: 0, carried: 0, wins: 0, won: 0, lit: 0, lights: 0, node: false, signs: false, height: 0, clean: false, company: 0, hearts: 0, kinds: 0, stars: 0, allStars: PUZZLES.length * 3, counts: {} };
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
	const rooms = readdirSync(new URL('../src/routes', import.meta.url), { recursive: true, withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => (d.parentPath + '/' + d.name).split('/src/routes')[1]);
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
	assert.deepEqual(newer, ['opened', 'widest', 'forever', 'carried', 'earned', 'round']);
	assert.ok(QUESTS.every((q) => offered(q, { ...nobody, mail: true, planets: true })));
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
	// A lantern game has its own six boards, each in the middle of the next, and Beep's squares are the fifth side.
	const side = (n, i) => ({ number: i, side: n, generations: [0, 6], boards: [pack(new Uint8Array(n * n).fill(1)), pack(new Uint8Array(n * n))], pip: [none, none], solvers: [pack(new Uint8Array(n * n).fill(1)), none], own: true });
	const game = { lanterns: { color: 3, rounds: Array(3).fill({}) }, grown: [...[8, 16, 32].map(side), { ...side(64, 4), own: false }] };
	const parts = stagesOf(game);
	assert.deepEqual(parts.map((s) => [s.side, s.game, s.game && s.round]), [[8, true, 1], [16, true, 2], [32, true, 3], [64, false, false]]);
	assert.ok(parts[0].picture(0).every((c) => c === 5));
	assert.match(new Walk(parts, 3).words({ stage: 1, generation: 0 }), /^Round 2 begins on the 16 × 16 board/);
	const { who, strong } = walk.heat({ stage: 0, generation: 4 });
	assert.equal(alive(who.map((c) => (c ? 1 : 0))), new Set(boards.flatMap((b) => [...b.keys()].filter((i) => b[i]))).size);
	assert.ok(Math.max(...strong) <= 1);
	assert.deepEqual(walk.onward({ stage: 0, generation: 4 }, 1), { stage: 1, generation: 0 });
	assert.deepEqual(walk.onward({ stage: 1, generation: 0 }, -1), { stage: 0, generation: 4 });
	assert.equal(walk.onward({ stage: 1, generation: 8 }, 1), null);
});

test('every fossil is known in all its pictures, turned and near the edge', () => {
	for (const s of SPECIES) {
		let cells = place(s.rows, FIELD);
		for (let i = 0; i < 4; i++) {
			assert.deepEqual(found(cells), { [s.id]: 1 }, `${s.name}, picture ${i}`);
			const turnedOne = Uint8Array.from(cells, (_, k) => cells[(k % FIELD) * FIELD + Math.floor(k / FIELD)]);
			assert.deepEqual(found(turnedOne), { [s.id]: 1 }, s.name + ' turned');
			const wrapped = Uint8Array.from(cells, (_, k) => cells[((Math.floor(k / FIELD) + FIELD / 2) % FIELD) * FIELD + ((k + FIELD / 2) % FIELD)]);
			assert.deepEqual(found(wrapped), { [s.id]: 1 }, s.name + ' over the edge');
			cells = step(cells, FIELD);
		}
	}
});

test('a block always gives the same fossils, and only a fingerprint can be dug', () => {
	const hash = '3F'.repeat(8) + '0123456789ABCDEF'.repeat(3);
	const boards = [];
	const one = dig(hash, boards);
	assert.deepEqual(dig(hash), one);
	assert.equal(alive(seed('F'.repeat(64))), 256);
	assert.equal(boards.length, one.generation + 1 + (one.generation < 400 ? 1 : 0));
	for (const bad of ['', 'x'.repeat(64), 'AB']) assert.equal(dig(bad), null);
	assert.equal(rarest({ block: 4, pulsar: 1 }).id, 'pulsar');
	assert.equal(rarest({}), null);
});

test('the story opens page by page, by what really happened', () => {
	assert.equal(new Set(STORY.map((c) => c.id)).size, STORY.length);
	const facts = { ...nobody };
	assert.equal(STORY.filter((c) => c.is(facts)).length, 0);
	Object.assign(facts, { node: true, signs: true, height: 1000, clean: true, company: 4, kinds: 8, counts: { backup: 1, send: 1 } });
	assert.equal(STORY.filter((c) => c.is(facts)).length, STORY.length);
});

test('who was away hears what changed, and nothing else', () => {
	const was = { at: 0, chain: 'a', height: 100, address: 'd', balance: 10, staked: 5, members: 1, worlds: 1, side: 64, carried: 0, signers: 1, proposals: [1] };
	const none = { made: 0, more: false, signs: true, missed: 0, finds: [] };
	assert.deepEqual(since(was, { ...was, chain: 'b' }, none), []);
	assert.deepEqual(since(was, was, none).map((n) => n.care), [true]);
	const all = since(was, { ...was, height: 101, balance: 12.5, worlds: 2, side: 128, carried: 1, members: 2, signers: 2, proposals: [1, 2] }, { made: 1, more: false, signs: true, missed: 2, finds: ['toad'] }).map((n) => n.text);
	assert.equal(all.length, 10);
	assert.ok(all[0].includes('1 block') && all.some((t) => t.includes('2.5 DUKT more')));
	assert.deepEqual([gone(GONE), gone(3 * 86400)], ['3 hours', '3 days']);
});

test('a world is a bar of music', () => {
	const cells = new Uint8Array(32 * 32);
	assert.ok(bar(cells, 32).every((b) => !b.length));
	cells[0] = 2; // the corner at the top left: the first moment, and the highest note
	const one = bar(cells, 32);
	assert.equal(one.length, BEATS);
	assert.deepEqual(one[0].map((n) => [n.step, n.who]), [[14, 2]]);
	assert.ok(bar(new Uint8Array(512 * 512).fill(1), 512).every((b) => b.length === 4));
	assert.ok(pitch(14) < 1100 && pitch(0) > 100);
});

test('the seasons, and the day that is Pip’s', () => {
	const at = (m, d) => seasonOf(new Date(2027, m - 1, d)).id;
	assert.deepEqual([at(1, 1), at(1, 2), at(4, 1), at(7, 1), at(10, 1), at(12, 23), at(12, 24), at(12, 27)], ['birthday', 'winter', 'spring', 'summer', 'autumn', 'winter', 'christmas', 'winter']);
});

test('Pip names what needs a hand first, and never says how to vote or what to buy', () => {
	const calm = { room: '/', wallet: true, chain: true, running: true, waits: false, answers: true, signs: true, late: false, jailed: false, noBackup: false, lowDisk: false, toVote: 1, toAnswer: 1, worlds: 1, fossils: 1, kinds: 1, level: 'Toad', birthday: true, christmas: true };
	assert.equal(lines({ ...calm, running: false })[0].id, 'asleep');
	assert.deepEqual(lines({ ...calm, running: false, late: true, waits: true }).filter((l) => l.care).map((l) => l.id), ['waits']);
	assert.ok(lines({ ...calm, wallet: false, chain: false }).some((l) => l.id === 'hello'));
	for (const room of ['/', '/life', '/worlds', '/land', '/world', '/network', '/stake', '/assembly', '/museum', '/node']) {
		const all = lines({ ...calm, room, running: false, late: true, jailed: true, noBackup: true, lowDisk: true });
		assert.equal(new Set(all.map((l) => l.id)).size, all.length);
		for (const l of all) assert.doesNotMatch(l.text, /vote (yes|no|for|against)|\bbuy\b|\bprofit|\binvest|you should/i);
	}
});

test('another planet has as many continents as the person asked for', () => {
	for (const many of [true, false]) {
		let n = 0;
		const found = continents(farApart(() => `Planet ${n++}`, many)).length;
		assert.ok(many ? found >= 6 : found <= 4, `${many}: ${found}`);
	}
	assert.deepEqual(shares(Uint8Array.from([0, 0, 1, 4])), [50, 25, 0, 0, 25, 0, 0, 0]);
});

test('a drawing becomes a preset without the empty squares around it, and a broken one is left out', () => {
	for (const { name, rows } of PATTERNS) {
		const cells = new Uint8Array(64 * 64);
		for (const i of covered(rows, 32, 32, 64)) cells[i] = 1;
		assert.deepEqual(trimmed(cells, 64), rows, name);
	}
	assert.equal(trimmed(new Uint8Array(64), 8), null);
	const good = { name: 'Mine', rows: ['##', '.#'] };
	assert.deepEqual(readPresets(JSON.stringify([null, 3, { name: 'x', rows: [] }, { name: 'x', rows: ['#', '##'] }, { name: 'x', rows: ['#'.repeat(WIDEST + 1)] }, good])), [good]);
	assert.equal(readPresets(JSON.stringify(Array(MOST + 5).fill(good))).length, MOST);
	for (const text of [null, '{', '7']) assert.deepEqual(readPresets(text), []);
});

test('the block that grows is the newest one with a seed, and its picture follows the clock of the chain', () => {
	const at = (ms) => new Date(ms).toISOString();
	const sealed = (height) => ({ height, hash: `s${height}`, ours: height % 4 === 0 });
	const waits = { height: 11, step: 0, ours: true, waiting: 0, seed: null, start: at(16_000), sealed: sealed(10) };
	const first = newest(null, waits, 6000, 12_000);
	assert.deepEqual(first, { height: 10, hash: 's10', ours: false, sealed: true, since: 10_000, every: 6000 }, 'whoever comes in between sees block 10 where it is now');
	assert.equal(newest(first, waits, 7000, 13_000), first, 'it goes on, and does not begin again');
	const proposed = newest(first, { ...waits, step: 2, seed: 's11' }, 6000, 16_200);
	assert.deepEqual(proposed, { height: 11, hash: 's11', ours: true, sealed: false, since: 16_000, every: 6000 }, 'a proposed block grows at once');
	const done = newest(proposed, { ...waits, height: 12, start: at(22_000), sealed: sealed(11) }, 6000, 17_000);
	assert.deepEqual(done, { ...proposed, sealed: true }, 'and it goes on when it is finished');
	assert.equal(newest(done, { ...waits, height: 40, start: at(190_500), sealed: sealed(39) }, 6000, 190_000).height, 39, 'after a closed window the newest one is there at once, and none in between');
	assert.equal(newest(null, { ...waits, sealed: null }, 6000, 1), null);
	assert.equal(newest(first, waits, 6000, 1000).since, 1000, 'a clock that was set back is no harm');
});

test('a picture has come to rest before the next block comes', () => {
	assert.equal(reached(1000, 100, 1000), 0);
	assert.equal(reached(1000, 100, 1000 + FIRST + 30 * PACE), 30);
	assert.equal(reached(1000, 100, 1e9), 100);
	assert.equal(reached(5000, 100, 1000), 0);
	for (const [ends, every] of [[1, 6000], [130, 6000], [400, 6000], [400, 60_000], [0, 6000]]) assert.equal(reached(0, ends, every - 1000, pace(ends, every)), ends, `${ends} in ${every}`);
	assert.equal(pace(100, 60_000), PACE, 'and it is never hurried without a need');
});
