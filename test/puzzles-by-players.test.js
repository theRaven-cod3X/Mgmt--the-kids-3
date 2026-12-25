// Puzzles that players make for each other: the rules, the codes from strangers, and what the browser keeps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const base = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url);
const { EXAMPLES, KEEP, LIMITS, SIDE, add, codeOf, drop, ending, full, has, kept, make, next, read, shelf, solved, solves, ways } = await import(new URL('puzzles.js', base));
const at = (x, y) => y * SIDE + x;
const block = [at(4, 4), at(5, 4), at(4, 5), at(5, 5)];
const pack = (bytes) => `dukat-puzzle-1.${Buffer.from(bytes).toString('base64url')}.`;
const bytesOf = (code) => [...Buffer.from(code.split('.')[1], 'base64url')];

test('a board lives as the Game of Life does, and nothing lives beyond its edge', () => {
  assert.deepEqual(next([at(3, 4), at(4, 4), at(5, 4)]), [at(4, 3), at(4, 4), at(4, 5)]);
  assert.deepEqual(next([at(11, 4), at(0, 5), at(1, 5)]), [], 'the left edge does not touch the right one');
  // Against a plain count of neighbours, on boards that differ.
  let seed = 5; const dice = () => (seed = Math.imul(seed, 1103515245) + 12345 >>> 0) >>> 16;
  for (let k = 0; k < 60; k++) {
    const live = new Set(Array.from({ length: 144 }, (_, i) => i).filter(() => dice() % 3 === 0));
    const want = Array.from({ length: 144 }, (_, i) => i).filter((i) => {
      let n = 0; const x = i % 12, y = Math.floor(i / 12);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < 12 && y + dy >= 0 && y + dy < 12 && live.has(at(x + dx, y + dy))) n++;
      return n === 3 || (n === 2 && live.has(i));
    });
    assert.deepEqual(next([...live]), want);
  }
  assert.equal(ending(block).shape, 'oo/oo'); assert.ok(ending([at(1, 1)]).dead); assert.ok(ending([at(3, 4), at(4, 4), at(5, 4)]).restless);
});

test('a puzzle needs a still end that does not come about without the missing squares', () => {
  for (const [whole, out, why] of [[[], [], /empty/], [[at(1, 1)], [], /Nothing is left/], [[at(3, 4), at(4, 4), at(5, 4)], [], /never stands still/], [block, [], /take one/], [block, block, /Take one/], [block, [0], /Take one/], [block, [at(4, 4)], /ends the same/]]) assert.match(make(whole, out).why, why);
  const { puzzle } = make(block, [at(4, 4), at(5, 5)], '  My \n first\u202e ');
  assert.equal(puzzle.title, 'My first'); assert.ok(solves(puzzle, puzzle.out)); assert.ok(!solves(puzzle, [])); assert.ok(!solves(puzzle, [0, 1]));
  assert.ok(!solves(puzzle, [...puzzle.out, 0]), 'not more than are missing'); assert.ok(!solves(puzzle, [at(5, 4)]), 'not on a living square');
  assert.ok(ways(puzzle) >= 1); assert.equal(ways(make(block.concat(at(9, 9)), block.slice(0, 3)).puzzle || { out: [1, 2, 3], given: [] }), null);
});

test('six puzzles of the game open, and each code says the same again', () => {
  assert.equal(EXAMPLES.length, 6);
  for (const code of EXAMPLES) { const got = read(`Look: ${code} Good luck!`); assert.equal(got.code, code); assert.equal(codeOf(got.puzzle), code); assert.ok(solves(got.puzzle, got.puzzle.out)); assert.ok(got.puzzle.title); }
  for (const name of ['e\u200b\u0301', 'o\u00ad\u0308 a\u0323\u200d\u0302', '\u1100\u200b\u1161', 'a \u200d b']) { // an unseen sign between a letter and its accent, or two spaces
    const code = codeOf(make(block, [at(4, 4), at(5, 5)], name).puzzle);
    assert.equal(read(code).code, code, 'a puzzle that was made can be opened');
  }
  assert.equal(read(EXAMPLES[3].replace(/(.{20})/g, '$1\n')).code, EXAMPLES[3], 'a messenger may break the line');
});

test('a code from a stranger is refused when anything in it is wrong', () => {
  const good = bytesOf(EXAMPLES[0]), n = good[18];
  const bad = (edit) => { const b = [...good]; edit(b); return pack(b); };
  for (const [name, code] of Object.entries({
    'no squares missing': bad((b) => { b[18] = 0; }), 'too many missing': bad((b) => { b[18] = 4; }), 'a place beyond the board': bad((b) => { b[19] = 200; }),
    'missing where one lives': bad((b) => { b[19] = 9 * 8 + 0; b[9] = 1; }), 'cut off': pack(good.slice(0, 12)), 'an empty board': bad((b) => b.fill(0, 0, 18)),
    'a name too long': pack([...good.slice(0, 19 + n), ...Buffer.from('a'.repeat(LIMITS.title + 1))]), 'a hidden sign': pack([...good.slice(0, 19 + n), ...Buffer.from('a\u202eb')]),
    'broken letters': pack([...good.slice(0, 19 + n), 0xff, 0xfe]), 'a second way to write it': EXAMPLES[0].replace(/\.$/, 'A.').replace('dukat-puzzle-1.', 'dukat-puzzle-1.'),
  })) assert.ok(read(code).why, name);
  let opened = 0; // a turned bit gives either no puzzle or one that can be solved
  for (let bit = 0; bit < good.length * 8; bit++) { const got = read(bad((b) => { b[bit >> 3] ^= 1 << (bit & 7); })); if (got.puzzle) { opened++; assert.ok(solves(got.puzzle, got.puzzle.out)); } else assert.equal(typeof got.why, 'string'); }
  assert.ok(opened > 0);
  for (const [text, why] of [['', /Paste/], [null, /Paste/], ['hello', /No whole code/], ['x'.repeat(5000), /too long/], ['dukat-city-1.AAAA.', /city/], ['dukat-puzzle-2.AAAA.', /newer/], ['dukat-coin-1.AAAA.', /not the code/]]) assert.match(read(text).why, why);
  const markup = make(block, [at(4, 4), at(5, 5)], '<img src=x onerror=alert(1)>').puzzle;
  assert.equal(read(codeOf(markup)).puzzle.title, '<img src=x onerror=alert(1)>', 'only text, which the page sets as text');
});

test('the browser keeps the list, and a second tab loses nothing', () => {
  store.clear();
  const mine = codeOf(make(block, [at(4, 4), at(5, 5)], 'Mine').puzzle), theirs = codeOf(make(block, [at(4, 5), at(5, 4)], 'Theirs').puzzle);
  assert.ok(add(mine, true)); assert.ok(add(mine, false)); assert.equal(kept().length, 1); assert.equal(kept()[0].mine, true);
  const before = store.get(KEEP); // another tab adds one, this one then solves its own
  store.set(KEEP, JSON.stringify([...JSON.parse(before), { code: theirs, mine: false, solved: false }]));
  solved(mine); solved(EXAMPLES[1]);
  assert.deepEqual(kept().map((o) => [o.puzzle.title, o.solved]), [['Mine', true], ['Theirs', false], ['A hive in the linden', true]]);
  assert.deepEqual(shelf().map((o) => o.solved), [false, true, false, false, false, false, false, true]); assert.equal(shelf().length, 8);
  drop(mine); assert.ok(!has(mine)); assert.ok(has(theirs)); assert.ok(has(EXAMPLES[0]));
  for (const broken of ['{', '7', 'null', '[null,{"code":"x"},{"code":7}]']) { store.set(KEEP, broken); assert.deepEqual(kept(), []); assert.equal(shelf().length, 6); }
  store.clear();
  for (let i = 0; i < LIMITS.kept; i++) { assert.ok(!full()); add(codeOf(make(block, [at(4, 4), at(5, 5)], `No ${i}`).puzzle), true); }
  assert.ok(full()); solved(EXAMPLES[0]); assert.equal(kept().length, LIMITS.kept + 1);
  const set = localStorage.setItem; localStorage.setItem = () => { throw new Error('full'); }; assert.equal(add(theirs, false), false); localStorage.setItem = set;
  assert.ok([...store.keys()].every((k) => k === KEEP), 'no other save is touched');
});

test('the page loads its own files only, under the policy of the wallet page', () => {
  const files = new Set(['puzzles.html']);
  for (const name of files) {
    const source = readFileSync(new URL(name, base), 'utf8');
    assert.doesNotMatch(source, /<style\b|\sstyle=|\son\w+=["']|<script(?![^>]*\bsrc=)|data:image|innerHTML/i, name);
    for (const [, file] of source.matchAll(/(?:src="|href="|from '\.\/)([\w.-]+\.(?:css|js|svg|png))["']/g)) files.add(file);
  }
  for (const name of ['puzzles.css', 'puzzle-room.js', 'puzzles.js', 'plain.js', 'names.js']) assert.ok(files.has(name), name);
  assert.ok(!files.has('keplr.js'), 'no wallet is needed');
});
