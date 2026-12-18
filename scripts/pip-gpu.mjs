// One local operator training run. Independent of the public app, chat and accounts.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { routerFromCounts, trainingBatch, validateRouter } from '../server/compute/training.js';

const args = process.argv.slice(2);
const allowSoftware = args.length === 1 && args[0] === '--allow-software';
if (args.length && !allowSoftware) {
  console.error('Usage: node scripts/pip-gpu.mjs [--allow-software]');
  process.exit(1);
}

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
<main><h1>Train Pip’s FAQ classifier</h1>
<p>One WebGPU batch uses ${batch.classes * batch.samples} public examples.
Only the resulting counts go back to your local command for verification. No chat or account data is used.</p>
${allowSoftware ? '<p>Test mode allows a software adapter.</p>' : ''}
<button disabled data-tip="Run one training batch"${allowSoftware ? ' data-test' : ''}>Run once on this device</button>
<output aria-live="polite"></output><noscript>Enable JavaScript to run this local tool.</noscript>
</main><script type="module" src="./gpu.js"></script></html>`;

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
    if (req.url === root + 'batch') return reply(200, 'application/json', JSON.stringify({ ...batch, rows: Array.from(batch.rows) }));
  }
  if (req.method !== 'POST' || req.url !== root + 'counts') return reply(404);
  if (req.headers.origin !== 'http://' + host) return reply(403);
  if (req.headers['content-type'] !== 'application/octet-stream' || req.headers['content-length'] !== String(bytes)) return reply(400);
  try {
    const counts = new Uint32Array(bytes / 4);
    const data = Buffer.from(counts.buffer);
    let offset = 0;
    for await (const chunk of req) offset += chunk.copy(data, offset);
    if (finished || offset !== bytes) return reply(400);
    const model = routerFromCounts(counts);
    // Compare the entire result to the deterministic CPU reference. Only the
    // model is verified. Anyone could reproduce these counts without a GPU.
    if (!validateRouter(model)) return reply(422);
    finished = true;
    console.log(JSON.stringify(model));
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
