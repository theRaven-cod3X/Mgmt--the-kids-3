// The testing grounds of the wallet's page: the rule, the shapes, the presets, and one menu on every page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { step as gameStep } from '../public/life.js';
import { WEEK_ANIMALS } from '../public/world-rules.js';
import { covered, MOST, moved, presetsIn, step, trimmed, turned, WIDEST } from '../tools/dukat-chain/cmd/dukat-wallet/page/testing.js';
import { ANIMALS, KNOWN } from '../tools/dukat-chain/cmd/dukat-wallet/page/shapes.js';

const base = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url);
const read = (name) => readFileSync(new URL(name, base), 'utf8');
const boardOf = (rows, n = 32) => { const cells = new Uint8Array(n * n); for (const i of covered(rows, n >> 1, n >> 1, n)) cells[i] = 1; return cells; };

test('a board lives by the rule of the game, over its edges too', () => {
  let cells = Uint8Array.from({ length: 32 * 32 }, (_, i) => ((i * 7919) % 11 < 4 ? 1 : 0));
  for (let k = 0; k < 30; k++) {
    const next = step(cells, 32);
    assert.deepEqual([...next], [...gameStep(cells, 32)].map((v) => (v ? 1 : 0)));
    cells = next;
  }
  const glider = boardOf(['.#.', '..#', '###']);
  let on = glider;
  for (let k = 0; k < 128; k++) on = step(on, 32);
  assert.deepEqual(on, glider, 'round the board and back');
});

test('the shapes are those of the app and of the website', () => {
  assert.deepEqual(ANIMALS.map(({ name, rows }) => ({ name, rows: rows.split('/') })), WEEK_ANIMALS.map(({ name, rows }) => ({ name, rows: [...rows] })));
  const app = readFileSync(new URL('../apps/dukat/src/lib/patterns.ts', import.meta.url), 'utf8');
  const theirs = [...app.matchAll(/\{ name: '([^']+)', does: '([^']+)', rows: \[([^\]]+)\] \}/g)].map(([, name, does, rows]) => ({ name, does, rows: rows.replace(/[' ]/g, '').replaceAll(',', '/') }));
  assert.equal(theirs.length, 11);
  assert.deepEqual(KNOWN, theirs);
});

test('a drawing becomes a preset and comes back as it was', () => {
  for (const { rows } of [...ANIMALS, ...KNOWN]) {
    const shape = rows.split('/');
    assert.deepEqual(trimmed(boardOf(shape, 64), 64), shape);
    assert.deepEqual(turned(turned(turned(turned(shape)))), shape);
    assert.deepEqual(trimmed(moved(boardOf(shape, 64), 64, 128), 128), shape);
  }
  assert.equal(trimmed(new Uint8Array(64), 8), null);
  const good = { name: 'Mine', rows: ['##', '.#'] };
  assert.deepEqual(presetsIn(JSON.stringify([good])), [good]);
  const bad = [null, 3, { name: 1, rows: ['#'] }, { name: 'x', rows: [] }, { name: 'x', rows: ['#', '##'] }, { name: 'x', rows: ['<b>'] }, { name: 'x', rows: ['#'.repeat(WIDEST + 1)] }];
  assert.deepEqual(presetsIn(JSON.stringify([...bad, good])), [good]);
  assert.equal(presetsIn(JSON.stringify(Array(MOST + 5).fill(good))).length, MOST);
  for (const text of [null, '', '{', '7']) assert.deepEqual(presetsIn(text), []);
});

test('every page has the same menu, and the game against Pip comes first', () => {
  const want = ['game.html Create the block world', 'realm.html Block Worlds', '/ Wallet', 'senate.html Senate', 'life.html Testing grounds'];
  for (const name of readdirSync(base).filter((f) => f.endsWith('.html'))) {
    const [, nav] = /<nav[^>]* aria-label="Pages">(.*?)<\/nav>/s.exec(read(name).replace(/<svg.*?<\/svg>/gs, ''));
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"[^>]*>([^<]+)</g)].map(([, to, says]) => `${to} ${says}`), want, name);
  }
});

test('the page loads its own files only and needs no wallet', () => {
  const files = new Set(['life.html']);
  for (const name of files) {
    const source = read(name);
    assert.doesNotMatch(source, /<style\b|\sstyle=|\son\w+=["']|<script(?![^>]*\bsrc=)|data:image|innerHTML|fetch\(/i, name);
    for (const [, file] of source.matchAll(/(?:src="|href="|from '\.\/)([\w.-]+\.(?:css|js|svg|png))["']/g)) files.add(file);
  }
  for (const name of ['life.css', 'life.js', 'testing.js', 'shapes.js']) assert.ok(files.has(name), name);
  assert.ok(files.has('beep-room.js'), 'the practice match');
  for (const name of ['keplr.js', 'sign.js']) assert.ok(!files.has(name), name + ' belongs to a wallet');
});
