import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lifeDemo } from '../scripts/life-demo.mjs';

const cli = fileURLToPath(new URL('../scripts/life-view.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

function snapshots({ status, stdout, stderr }) {
  assert.equal(status, 0, stderr);
  assert.match(stdout, /default-src 'none'/);
  assert.doesNotMatch(stdout, /\b(?:src|href)=|"proof"|"roster"|"signature"/);
  const script = /<script>([\s\S]*?)<\/script>/.exec(stdout)[1];
  const hash = createHash('sha256').update(script).digest('base64');
  assert.ok(stdout.includes("script-src 'sha256-" + hash + "'"));
  return JSON.parse(/<script type="application\/json" id="frames">(.+?)<\/script>/.exec(stdout)[1]);
}

test('the offline viewer accepts a single generation and rejects invalid CLI inputs', () => {
  const frames = snapshots(run('1'));
  assert.equal(frames.length, 1);
  assert.equal(frames[0].height, 1);
  for (const args of [['0'], ['257'], ['--from'], ['2', '3']]) {
    const { status, stdout } = run(...args);
    assert.equal(status, 1);
    assert.equal(stdout, '');
  }
});

test('the viewer replays the saved proof, preserves every cell and rejects edited summaries', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'life-view-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'demo.json');
  const demo = await lifeDemo(3);
  writeFileSync(file, JSON.stringify(demo));
  const rendered = snapshots(run('--from', file));
  for (const { world } of rendered) {
    world.cells = Array.from(Buffer.from(world.cells, 'base64'), byte =>
      [0, 2, 4, 6].map(shift => (byte >> shift) & 3).join('')).join('');
  }
  assert.deepEqual(rendered, demo.frames);
  demo.frames[1].beeps++;
  writeFileSync(file, JSON.stringify(demo));
  const { status, stdout } = run('--from', file);
  assert.equal(status, 1);
  assert.equal(stdout, '');
});
