// Optional operator smoke test. Chromium's software WebGPU executes the real
// WGSL kernel, so this tests correctness without implying hardware acceleration.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');
const { chromium } = require('playwright');

async function check(browser, software) {
  const { trainRouter } = await import('../server/compute/training.js');
  const model = trainRouter();
  const child = spawn(process.execPath, [join(__dirname, 'pip-gpu.mjs'), ...(software ? ['--allow-software'] : [])]);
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
    const counts = new Uint32Array(model.counts);
    const headers = { origin, 'content-type': 'application/octet-stream' };
    const send = async (body, overrides = {}) => (await fetch(url + 'counts', { method: 'POST', headers: { ...headers, ...overrides }, body })).status;
    assert.equal((await fetch(origin)).status, 404);
    assert.equal(await send(counts, { origin: 'https://example.invalid' }), 403);
    assert.equal(await send(counts.subarray(1)), 400);
    assert.equal(await send(counts, { 'content-type': 'text/plain' }), 400);
    counts[0] ^= 1;
    assert.equal(await send(counts), 422);
    const page = await browser.newPage({ viewport: { width: 360, height: 700 } });
    const requests = [], errors = [];
    await page.route('**/*', route => {
      const address = route.request().url();
      requests.push(address);
      return address.startsWith(url) ? route.continue() : route.abort();
    });
    page.on('pageerror', error => errors.push(error.message));
    if (!software) await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }));
    await page.goto(url);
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
      assert.match(await page.locator('output').textContent(), /Model verified/);
      assert.deepEqual(requests.slice(2), [url + 'batch', url + 'counts']);
      assert.deepEqual(await closed, [0, null]);
      assert.deepEqual(JSON.parse(output), model);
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
    console.log('No-adapter refusal, loopback checks and software WebGPU parity passed.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
