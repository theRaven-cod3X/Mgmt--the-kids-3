import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { trainRouter } from '../server/compute/training.js';

const script = fileURLToPath(new URL('../scripts/pip-gpu.mjs', import.meta.url));
const cli = { skip: !process.env.PATH || !process.execPath.startsWith('/') };

test('operator benchmark rejects unsupported flags before starting a listener', cli, () => {
  for (const flags of [['--benchmark', '--benchmark'], ['--allow-software', '--run']]) {
    const result = spawnSync(process.execPath, [script, ...flags], { timeout: 5000, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^Usage:/);
  }
});

// Fixed synthetic timings exercise aggregation without any GPU. The separate
// Playwright smoke check dispatches the actual WGSL program.
test('local report verifies all fits, omits warm-up timing, and grants no credit', cli, async t => {
  const child = spawn(process.execPath, [script, '--allow-software', '--benchmark'], { timeout: 15000 });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const closed = once(child, 'close');
  let url = '', output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  for await (const line of createInterface({ input: child.stderr })) {
    if (line.startsWith('http://')) { url = line; break; }
  }
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[\da-f-]+\/$/);
  const origin = new URL(url).origin;
  const headers = { origin, 'content-type': 'application/json' };
  const times = [999, 11, 3, 5, 2, 1, 9, 8, 4, 7, 10, 6];
  const results = times.map(() => trainRouter().counts);
  const send = async () => (await fetch(url + 'benchmark', {
    method: 'POST', headers, body: JSON.stringify({ fallback: null, times, results }),
  })).status;
  for (const i of [0, 6, 11]) {
    results[i][0] ^= 1;
    assert.equal(await send(), 422);
    results[i][0] ^= 1;
  }
  assert.equal(output, '');
  assert.equal(await send(), 204);
  assert.deepEqual(await closed, [0, null]);
  const report = JSON.parse(output);
  const { minMs, medianMs, maxMs } = report.webgpu;
  assert.deepEqual([minMs, medianMs, maxMs], [1, 6, 11]);
  assert.equal(report.verifiedRuns, 12);
  assert.equal(report.measuredRuns, 11);
  assert.equal(report.browserReportedAdapter, 'unknown');
  assert.equal(report.hardwareVerified, false);
  assert.equal(report.creditedBeeps, 0);
  assert.doesNotMatch(output, /counts|model|results|times/);
});
