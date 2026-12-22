// The tokenomics page and the plan in economy.js say the same thing, and the page keeps its promises: a draft, for
// adults, that names no market and works without a script.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GENESIS, PLAN, planPools, teamOpened } from '../public/economy.js';
import { COIN_ART, SEED_ART, calendar, squares } from '../public/tokenomics.js';
import { NOW } from '../crossroads/roadmap.js';

const MICRO = 1_000_000n;
const read = (/** @type {string} */ name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const page = read('public/tokenomics.html'), charter = read('docs/CHARTER.md'), paper = read('docs/TOKENOMICS.md');
const whole = (/** @type {bigint} */ micro) => ((micro + MICRO / 2n) / MICRO).toLocaleString('en');
const count = (/** @type {string[]} */ art, /** @type {string} */ inks) => [...art.join('')].filter((ink) => inks.includes(ink)).length;

test('the plan: 65/35 of what opens until 25 April 2027, then 80/20 of the whole supply with the seed inside', () => {
  const p = planPools();
  assert.equal(PLAN.supply, GENESIS.supply);
  assert.equal(p.project + p.team, PLAN.supply);
  assert.equal(p.project, 9_333_333_600_000n);
  assert.equal(p.team, 2_333_333_400_000n);
  assert.equal(p.seed + p.later, p.team, 'the seed is part of the 20%');
  assert.equal(p.seed + p.setAside + p.waiting, PLAN.supply);
  assert.equal(p.seed * 100n / (p.seed + p.setAside), 35n);
  assert.deepEqual([p.seed, p.setAside, p.waiting, p.later].map(whole), ['568,379', '1,055,560', '10,042,728', '1,764,955']);
});

test('the team’s share opens in whole days: nothing before the start, the seed by 25 April 2027, all by 25 April 2030', () => {
  const p = planPools(), day = 86_400_000;
  assert.equal(teamOpened(PLAN.opens), 0n);
  assert.equal(teamOpened(PLAN.opens + day - 1), 0n);
  assert.equal(whole(teamOpened(PLAN.opens + day)), '4,697');
  assert.equal(teamOpened(PLAN.turns), p.seed);
  assert.equal(whole(teamOpened(PLAN.turns + day) - p.seed), '1,610');
  assert.equal(teamOpened(PLAN.ends), p.team);
  assert.equal(teamOpened(PLAN.ends + 999 * day), p.team);
  for (let at = PLAN.opens, last = 0n; at < PLAN.ends; at += day) { const now = teamOpened(at); assert.ok(now >= last && now <= p.team); last = now; }
});

test('the coin has a thousand squares, and each colour counts its share', () => {
  for (const art of [COIN_ART, SEED_ART]) {
    assert.equal(art.length, 37);
    assert.ok(art.every((line) => line.length === 37));
    assert.equal(squares(art).length, 1000);
  }
  assert.deepEqual([count(COIN_ART, 'ob'), count(COIN_ART, 'rg')], [800, 200]);
  const p = planPools(), share = (/** @type {bigint} */ part) => Math.round(Number(part) / Number(PLAN.supply) * 1000);
  assert.deepEqual([count(SEED_ART, 'r'), count(SEED_ART, 'o'), count(SEED_ART, '.')], [share(p.seed), share(p.setAside), share(p.waiting)]);
  const rows = new Set(squares(COIN_ART).map((s) => s.row.join()));
  assert.equal(rows.size, 1000, 'no two squares share a place in the rows');
});

test('the calendar fills from the seed to the whole share and never empties', () => {
  const rows = calendar(), open = Array.from({ length: 40 }, (_, month) => rows.filter((row) => row[month]).length);
  assert.equal(open.at(-1), 10);
  assert.ok(open.every((n, i) => i === 0 || n >= open[i - 1]));
});

test('the page, the Charter and the paper carry the model’s numbers', () => {
  const p = planPools();
  for (const part of [p.seed, p.setAside, p.waiting, p.project, p.team, p.later]) assert.ok(page.includes(whole(part)), whole(part));
  for (const text of [charter, paper]) for (const n of ['11,666,667', '568,379', '1,055,560', '9,333,333.6', '2,333,333.4', '65%', '35%', '80%', '20%']) assert.ok(text.includes(n), n);
  for (const text of [page, charter, paper]) assert.ok(text.includes('DUKT'));
});

test('the page is a draft for adults that sells nothing, and reads without a script', () => {
  assert.match(page, /The coin does not exist yet\. None can be bought, and it is worth nothing\./);
  assert.match(page, /Adults, 18 and over/);
  assert.match(page, /not financial or legal advice/);
  assert.doesNotMatch(page, /pancake|osmosis|uniswap|coinbase|binance/i);
  assert.doesNotMatch(page, /<script(?![^>]*\bsrc=)|<style|\son\w+=/, 'the site’s policy allows no inline script or style sheet');
  for (const id of ['uses', 'stops', 'gates', 'year-key', 'stage-a', 'stage-b']) assert.match(page, new RegExp(`id="${id}"[^>]*>\\s*<`), id);
});

test('Pip stands on the page where the roadmap says he is', () => {
  /** @type {Record<string, string>} */
  const stops = { '06': 'The preparation', '07': 'Alpha 0.1 and 0.2', '08': 'Alpha 0.3', '09': 'Beta 0.4', '10': 'Gamma 0.7', '11': 'Gamma 0.9', '12': 'Omega 1.0' };
  const here = [...page.matchAll(/<li class="here"[^>]*>.*?<div class="when"><b>([^<]+)<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(here, [stops[NOW.stage]], 'move class="here" in public/tokenomics.html when NOW moves in crossroads/roadmap.js');
});
