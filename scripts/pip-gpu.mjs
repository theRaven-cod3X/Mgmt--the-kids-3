// One local operator run. A benchmark never emits a signable model.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { routerFromCounts, trainRouter, trainingBatch, validateRouter } from '../server/compute/training.js';

const args = process.argv.slice(2);
if (new Set(args).size !== args.length || args.some(arg => arg !== '--allow-software' && arg !== '--benchmark')) {
  console.error('Usage: node scripts/pip-gpu.mjs [--benchmark] [--allow-software]');
  process.exit(1);
}

const allowSoftware = args.includes('--allow-software');
const benchmark = args.includes('--benchmark');
const runs = benchmark ? 12 : 1;
const batch = trainingBatch();
const bytes = batch.classes * batch.width * Uint32Array.BYTES_PER_ELEMENT;
const kernel = await readFile(new URL('../server/compute/gpu.js', import.meta.url));
const root = '/' + randomUUID() + '/';
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pip · Local training</title>
<style>
  body { margin: 8vh auto; padding: 1rem; max-width: 32rem; font: 1.15rem/1.5 system-ui; color: #fffaeb; background: #171630; }
  button { padding: .8rem 1.2rem; background: #8be6bf; color: #132838; font: inherit; border: 0; border-radius: .75rem; }
  button:focus-visible { outline: 3px solid #ffc966; outline-offset: 4px; }
  button:disabled { background: #acacc3; }
  output { display: block; margin-top: 1rem; }
</style>
<main><h1>${benchmark ? 'Benchmark' : 'Train'} Pip’s FAQ classifier</h1>
<p>Each batch uses ${batch.classes * batch.samples} public examples. No chat or account data is used.</p>
${benchmark ? `<p>Compare one warm-up and ${runs - 1} timed runs each on CPU and WebGPU.
Only counts, WebGPU timings and the fallback flag go back to your local command.
These results cannot prove hardware use and earn no Beeps.</p>` :
  '<p>Only the resulting counts go back to your local command for verification.</p>'}
${allowSoftware ? '<p>Test mode allows a software adapter.</p>' : ''}
<button disabled data-tip="${benchmark ? 'Compare local training times' : 'Run one training batch'}"${allowSoftware ? ' data-test' : ''}>${benchmark ? 'Run benchmark' : 'Run once on this device'}</button>
<output aria-live="polite"></output><noscript>Enable JavaScript to run this local tool.</noscript>
</main><script type="module" src="./gpu.js"></script></html>`;

/** @param {number[]} samples */
function stats(samples) {
  const ms = samples.slice(1).sort((a, b) => a - b);
  return { minMs: ms[0], medianMs: ms[Math.floor(ms.length / 2)], maxMs: ms.at(-1) };
}

// Timings and adapter flags are local observations. Compare every count in
// every run, including warm-up, before showing any measurements.
/** @param {unknown} data */
function report(data) {
  if (!data || typeof data !== 'object' || Object.keys(data).length !== 3 ||
      !('fallback' in data) || !('times' in data) || !('results' in data)) throw new Error();
  const { fallback, times, results } = data;
  if (!(fallback === false || (allowSoftware && (fallback === true || fallback === null))) ||
      !Array.isArray(times) || times.length !== runs || !Array.isArray(results) || results.length !== runs ||
      times.some(ms => !Number.isFinite(ms) || ms < 0 || ms > 120000)) throw new Error();
  const cpu = [];
  for (const counts of results) {
    if (!Array.isArray(counts) || counts.length !== batch.width * batch.classes) throw new Error();
    const start = performance.now();
    const reference = trainRouter();
    cpu.push(performance.now() - start);
    if (!reference.counts.every((n, i) => Object.is(n, counts[i]))) throw new Error();
  }
  // Check held-out questions and abstentions once, outside the timed fits.
  if (!validateRouter({ version: 1, counts: results[0] })) throw new Error();
  return {
    benchmark: 'pip-faq-webgpu-v1', examples: batch.classes * batch.samples, features: batch.width,
    verifiedRuns: runs, warmupRuns: 1, measuredRuns: runs - 1, softwareAllowed: allowSoftware,
    browserReportedAdapter: fallback === null ? 'unknown' : fallback ? 'fallback' : 'non-fallback',
    cpu: { scope: 'Node wall time including feature preparation and fit', ...stats(cpu) },
    webgpu: { scope: 'Browser wall time including upload, dispatch and readback after setup', ...stats(times) },
    hardwareVerified: false, creditedBeeps: 0,
  };
}

let host = '', finished = false;
const server = createServer({ headersTimeout: 5000, requestTimeout: 10000 }, async (req, res) => {
  /** @param {number} status @param {string} [mime] @param {string | Buffer} [body] */
  const reply = (status, mime = 'text/plain', body = '') => {
    res.writeHead(status, {
      'Content-Type': mime, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    res.end(body);
  };
  if (finished || req.headers.host !== host) return reply(404);
  if (req.method === 'GET') {
    if (req.url === root) return reply(200, 'text/html; charset=utf-8', html);
    if (req.url === root + 'gpu.js') return reply(200, 'text/javascript', kernel);
    if (req.url === root + 'batch') return reply(200, 'application/json', JSON.stringify({ ...batch, runs, rows: Array.from(batch.rows) }));
  }
  if (req.method !== 'POST' || req.url !== root + (benchmark ? 'benchmark' : 'counts')) return reply(404);
  if (req.headers.origin !== 'http://' + host) return reply(403);
  const length = Number(req.headers['content-length']);
  if (req.headers['content-type'] !== (benchmark ? 'application/json' : 'application/octet-stream') ||
      !Number.isSafeInteger(length) || (benchmark ? length < 1 || length > 16384 : length !== bytes)) return reply(400);
  try {
    const data = Buffer.alloc(length);
    let offset = 0;
    for await (const chunk of req) offset += chunk.copy(data, offset);
    if (finished || offset !== length) return reply(400);
    let result;
    if (benchmark) {
      result = report(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)));
    } else {
      result = routerFromCounts(new Uint32Array(data.buffer, data.byteOffset, length / 4));
      if (!validateRouter(result)) return reply(422);
    }
    finished = true;
    console.log(JSON.stringify(result));
    reply(204);
    clearTimeout(deadline);
    server.close();
    setTimeout(() => server.closeAllConnections(), 1000).unref();
  } catch { reply(422); }
});

const deadline = setTimeout(() => {
  console.error('Training expired. No model was emitted.');
  process.exitCode = 1;
  finished = true;
  server.close();
  server.closeAllConnections();
}, 120000);
server.listen(0, '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback unavailable');
  host = '127.0.0.1:' + address.port;
  console.error('Open this local page within two minutes. Use Ctrl+C to cancel.');
  console.error('http://' + host + root);
});
