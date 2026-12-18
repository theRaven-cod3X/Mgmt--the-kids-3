// Optional operator smoke test. Chromium's software WebGPU executes the real
// WGSL kernel, so this tests correctness without implying hardware acceleration.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');
const { chromium } = require('playwright');

async function check(browser, software, benchmark = false) {
  const { trainRouter } = await import('../server/compute/training.js');
  const model = trainRouter();
  const args = [join(__dirname, 'pip-gpu.mjs')];
  if (benchmark) args.push('--benchmark');
  if (software) args.push('--allow-software');
  const child = spawn(process.execPath, args);
  const closed = once(child, 'close');
  let output = '';
  child.stdout.on('data', data => { output += data; });
  try {
    let url = '';
    for await (const line of createInterface({ input: child.stderr })) {
      if (line.startsWith('http://')) { url = line; break; }
    }
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[\da-f-]+\/$/);
    const origin = new URL(url).origin;
    const path = benchmark ? 'benchmark' : 'counts';
    const headers = { origin, 'content-type': benchmark ? 'application/json' : 'application/octet-stream' };
    const send = async (body, overrides = {}) => (await fetch(url + path, { method: 'POST', headers: { ...headers, ...overrides }, body })).status;
    assert.equal((await fetch(origin)).status, 404);
    assert.equal(await send('x', { origin: 'https://example.invalid' }), 403);
    assert.equal(await send('x', { 'content-type': 'text/plain' }), 400);
    assert.equal((await fetch(url + (benchmark ? 'counts' : 'benchmark'), { method: 'POST', headers })).status, 404);
    if (benchmark) {
      const times = Array(12).fill(1);
      const results = Array.from({ length: 12 }, () => model.counts.slice());
      const post = overrides => send(JSON.stringify({ fallback: false, times, results, ...overrides }));
      assert.equal(await send('x'.repeat(16385)), 400);
      assert.equal(await send('{'), 422);
      assert.equal(await post({ extra: 1 }), 422);
      assert.equal(await post({ times: times.slice(1) }), 422);
      assert.equal(await post({ results: results.slice(1) }), 422);
      for (const ms of [null, '1', -1, 120001]) assert.equal(await post({ times: [ms, ...times.slice(1)] }), 422);
      if (!software) for (const fallback of [true, null]) assert.equal(await post({ fallback }), 422);
      for (const i of [0, 6, 11]) {
        results[i][0] ^= 1;
        assert.equal(await post({}), 422);
        results[i][0] ^= 1;
      }
    } else {
      const counts = new Uint32Array(model.counts);
      assert.equal(await send(counts.subarray(1)), 400);
      counts[0] ^= 1;
      assert.equal(await send(counts), 422);
    }
    const page = await browser.newPage({ viewport: { width: 360, height: 700 } });
    const requests = [], errors = [];
    await page.route('**/*', route => {
      const address = route.request().url();
      requests.push(address);
      return address.startsWith(url) ? route.continue() : route.abort();
    });
    page.on('pageerror', error => errors.push(error.message));
    if (!software) await page.addInitScript(fallback => Object.defineProperty(navigator, 'gpu', {
      value: fallback ? { requestAdapter: async () => ({ info: { isFallbackAdapter: true } }) } : undefined,
    }), benchmark);
    await page.goto(url);
    await page.getByRole('button').evaluate(btn => btn.click());
    assert.equal(await page.getByRole('button').isEnabled(), true);
    assert.deepEqual(requests, [url, url + 'gpu.js']);
    assert.equal(output, '');
    await page.getByRole('button').press('Enter');
    await page.waitForFunction(() => /verified|could not|is required/.test(document.querySelector('output').textContent), null, { timeout: 15000 });
    assert.deepEqual(errors, []);
    if (!software) {
      assert.match(await page.locator('output').textContent(), /adapter is required/);
      assert.equal(output, '');
      assert.equal(requests.length, 2);
    } else {
      assert.match(await page.locator('output').textContent(), benchmark ? /Benchmark verified/ : /Model verified/);
      assert.deepEqual(requests.slice(2), [url + 'batch', url + path]);
      assert.deepEqual(await closed, [0, null]);
      const report = JSON.parse(output);
      if (benchmark) {
        const { cpu, webgpu, browserReportedAdapter, ...info } = report;
        assert.deepEqual(info, {
          benchmark: 'pip-faq-webgpu-v1', examples: 30, features: 39, verifiedRuns: 12,
          warmupRuns: 1, measuredRuns: 11, softwareAllowed: true, hardwareVerified: false, creditedBeeps: 0,
        });
        assert.ok(['fallback', 'unknown', 'non-fallback'].includes(browserReportedAdapter));
        for (const timing of [cpu, webgpu]) {
          assert.deepEqual(Object.keys(timing).sort(), ['maxMs', 'medianMs', 'minMs', 'scope']);
          assert.ok([timing.minMs, timing.medianMs, timing.maxMs].every(Number.isFinite));
          assert.ok(0 <= timing.minMs && timing.minMs <= timing.medianMs && timing.medianMs <= timing.maxMs);
        }
        console.log(JSON.stringify(report));
      } else assert.deepEqual(report, model);
    }
    await page.close();
  } finally { if (child.exitCode === null) child.kill(); }
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({ executablePath, args: [
    '--disable-background-networking', '--no-proxy-server', '--enable-unsafe-webgpu',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-features=Vulkan',
  ] });
  try {
    await check(browser, false);
    await check(browser, true);
    await check(browser, false, true);
    await check(browser, true, true);
    console.log('Adapter refusal, loopback checks, software WebGPU parity and benchmark passed.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
