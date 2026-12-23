import test from 'node:test';
import assert from 'node:assert/strict';
import { N, step, place, population, createRun, createPreview, mosaic } from '../public/life.js';
import { pipPrompt, createPipWriter } from '../server/pip.js';
import { ageBand, checkYear, ageGroupFor } from '../public/gate.js';

const board = (cells) => { const g = new Uint8Array(N * N); cells.forEach(([x, y]) => (g[y * N + x] = 1)); return g; };

test('a blinker flips between horizontal and vertical', () => {
  const next = step(board([[4, 5], [5, 5], [6, 5]]));
  assert.deepEqual([...next].flatMap((v, i) => (v ? [[i % N, Math.floor(i / N)]] : [])), [[5, 4], [5, 5], [5, 6]]);
});

test('a block stays as it is', () => {
  const g = board([[1, 1], [2, 1], [1, 2], [2, 2]]);
  assert.deepEqual(step(g), g);
});

test('the two drawings land on the big board without overlapping', () => {
  const g = place(new Uint8Array(64).fill(1), new Uint8Array(256).fill(1));
  assert.equal(population(g), 64 + 256);
});

test('an empty drawing dies out; a block lives on', () => {
  assert.equal(createRun(new Uint8Array(64), new Uint8Array(256)).finish().alive, false);
  const small = new Uint8Array(64); [0, 1, 8, 9].forEach((i) => (small[i] = 1));
  const run = createRun(small, new Uint8Array(256)).finish();
  assert.equal(run.alive, true);
  assert.equal(mosaic(run).split('4').length - 1, 4);
});

test('a single cell dies out after one generation', () => {
  const small = new Uint8Array(64); small[27] = 1;
  const run = createRun(small, new Uint8Array(256)).finish();
  assert.equal(run.alive, false);
  assert.equal(run.gen, 1);
});

test('the age gate decides by birth year and asks only in the borderline year', () => {
  const today = new Date(2026, 11, 12);
  assert.equal(checkYear(1990, today), 'ok');
  assert.equal(checkYear(2007, today), 'ok'); // turns 19 this year
  assert.equal(checkYear(2008, today), 'ask-birthday'); // turns 18 this year: has the birthday been?
  assert.equal(checkYear(2009, today), 'young'); // 17 at most: adults only
  assert.equal(checkYear(2010, today), 'young');
  assert.equal(ageGroupFor(2008, today), '18-24'); // the gate lets in adults only, so the youngest group starts at 18
  assert.equal(ageGroupFor(2007, today), '18-24');
  assert.equal(ageGroupFor(1990, today), '25-44');
  // An older release must know these names. What is shown and sent is one group: no group of their own for seniors.
  assert.equal(ageGroupFor(1975, today), '45-64');
  assert.equal(ageGroupFor(1950, today), '65+');
  assert.deepEqual(['45-64', '65+', '45+', '25-44', null, undefined].map(ageBand), ['45+', '45+', '45+', '25-44', null, null]);
});

test('a run reports how it ended', () => {
  const small = new Uint8Array(64); [0, 1, 8, 9].forEach((i) => (small[i] = 1));
  assert.equal(createRun(small, new Uint8Array(256)).finish().ending, 'still');
  const blinker = new Uint8Array(64); [9, 10, 11].forEach((i) => (blinker[i] = 1));
  assert.equal(createRun(blinker, new Uint8Array(256)).finish().ending, 'loop');
  assert.equal(createRun(new Uint8Array(64), new Uint8Array(256)).finish().ending, 'empty');
});

test('the preview between rounds runs a drawing on its own board and leaves the drawing untouched', () => {
  const lonely = new Uint8Array(64); lonely[27] = 1;
  const preview = createPreview(lonely, 8, 40);
  while (!preview.done) preview.tick();
  assert.equal(preview.alive, false);
  assert.equal(lonely[27], 1);
});

test("Pip's prompt is written for the player's age and language, and Pip stays silent without a key", async () => {
  const facts = { guess: 'lives', right: false, generations: 12, ending: 'empty', startPopulation: 9, population: 0, language: 'de' };
  const young = pipPrompt({ ...facts, ageGroup: '16-17' })[0].content;
  assert.match(young, /teenager/); assert.match(young, /Reply in German/);
  assert.match(pipPrompt(facts)[0].content, /16-year-old/);
  assert.match(pipPrompt({ ...facts, ageGroup: '45-64' })[0].content, /adult/);
  assert.equal(createPipWriter({ apiKey: '', model: '' }), null);

  let sent;
  // the second call is the second check (server/pip.js): it says the line is safe and correct
  const write = createPipWriter({ apiKey: 'k', model: 'm', fetchImpl: async (url, options) => {
    const body = JSON.parse(options.body);
    if (body.response_format) return { ok: true, json: async () => ({ choices: [{ message: { content: '{"safe":true,"correct":true,"reason":"ok"}' } }] }) };
    sent = { url, body }; return { ok: true, json: async () => ({ choices: [{ message: { content: '  Your world\n ran dry. ' } }] }) };
  } });
  assert.equal(await write(facts), 'Your world ran dry.');
  assert.equal(sent.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(sent.body.model, 'm');
});

test('the music board follows the rules of Life on its own small wrapping grid', async () => {
  const { lifeStep } = await import('../public/sound.js');
  const cells = new Uint8Array(8 * 16); [1, 2, 3].forEach((x) => (cells[2 * 16 + x] = 1)); // a blinker
  const next = lifeStep(cells);
  assert.deepEqual([...next].flatMap((v, i) => (v ? [i] : [])), [1 * 16 + 2, 2 * 16 + 2, 3 * 16 + 2]);
  assert.deepEqual([...lifeStep(next)], [...cells]);
});

test('Wake it up doubles both hints and the scored run at each board size', async () => {
  const { sizes, createWorld } = await import('../public/life.js');
  const limits = [[6, 12, 24], [12, 24, 48], [24, 48, 96]];
  for (const [level, expected] of limits.entries()) {
    const { small, big, board, hints, cap } = sizes(level);
    assert.deepEqual([...hints, cap], expected);
    for (const [i, n] of [small, big, board].entries()) {
      // A moving glider never reaches an early ending during these short runs.
      const cells = new Uint8Array(n * n);
      for (const index of [1, n + 2, 2 * n, 2 * n + 1, 2 * n + 2]) cells[index] = 1;
      const run = i === 2 ? createWorld(cells, n) : createPreview(cells, n);
      let expectedBoard = cells;
      for (let gen = 1; gen <= expected[i]; gen++) {
        run.tick();
        expectedBoard = step(expectedBoard, n);
        assert.equal(run.gen, gen);
        assert.deepEqual(run.board, expectedBoard);
        if (i !== 2) assert.equal(run.population, population(run.board));
      }
      run.tick();
      assert.equal(run.done, true);
      assert.equal(run.gen, expected[i]);
      assert.equal(run.alive, true);
    }
  }
});

test('a changing preview counts the displayed cells rather than the previous generation', () => {
  const one = new Uint8Array(64);
  one[0] = 1;
  const run = createPreview(one, 8);
  run.tick();
  assert.equal(run.population, 0);
  run.tick();
  assert.equal(run.gen, 1);
  assert.equal(run.alive, false);
});
