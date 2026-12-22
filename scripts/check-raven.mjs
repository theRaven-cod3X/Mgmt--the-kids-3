// HTTPS smoke check for the operator. Run from the exact approved checkout.
// No discovery, login, cookies, redirect following or output from another server.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { sites } from './raven/places.mjs';

export const publicAssets = [
  'index.css', 'author.css', 'roadmap.css', 'raven.css', 'raven.js',
  'raven.svg', 'pip.svg', 'orbit.svg', 'winter.svg', 'berkshire.woff2', 'nunito.woff2',
  'land-mars.png', 'land-garden.png', 'land-workshop.png', 'land-ideas.png', 'land-temple.png',
];
const pages = ['', 'roadmap.html', 'author.html'];

/** @param {string} path */
function expectedType(path) {
  if (path.endsWith('.js')) return /^(text|application)\/javascript\b/i;
  if (path.endsWith('.css')) return /^text\/css\b/i;
  if (path.endsWith('.svg')) return /^image\/svg\+xml\b/i;
  if (path.endsWith('.png')) return /^image\/png\b/i;
  if (path.endsWith('.woff2')) return /^font\/woff2\b/i;
  return /^text\/html\b/i;
}

/** @param {Response} response @param {string} path @param {Buffer} expected */
async function check(response, path, expected) {
  const { headers, status } = response;
  const policy = headers.get('content-security-policy') || '';
  const required = ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "frame-ancestors 'none'"];
  if (status !== 200 || response.redirected) return 'unexpected HTTP response';
  if (!expectedType(path).test(headers.get('content-type') || '')) return 'wrong file type';
  if (headers.has('set-cookie') || headers.get('referrer-policy') !== 'no-referrer' ||
      headers.get('x-content-type-options') !== 'nosniff' ||
      !required.every(rule => policy.split(';').some(part => part.trim() === rule))) return 'check privacy headers';
  // Limit memory even if a different site answers on a new hostname.
  if (!response.body) return 'no content';
  const reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return offset === expected.length ? 'ok' : 'incomplete file';
      if (!expected.subarray(offset,offset + value.length).equals(value)) return 'release content differs';
      offset += value.length;
    }
  } finally { reader.releaseLock(); }
}

/** @param {(url: string, init: RequestInit) => Promise<Response>} get */
export async function verifyRaven(get) {
  const results = [];
  for (const { host, key } of sites) {
    for (const path of [...pages, ...publicAssets]) {
      const url = 'https://' + host + '/' + path;
      const folder = pages.includes(path) ? key : 'common';
      const expected = readFileSync(new URL('../raven/' + folder + '/' + (path || 'index.html'), import.meta.url));
      let response, result = 'request failed';
      try {
        response = await get(url, { method:'GET', redirect:'manual', credentials:'omit', referrerPolicy:'no-referrer',
          cache:'no-store', signal: AbortSignal.timeout(10000) });
        result = await check(response, path, expected);
      } catch {
        // Never log headers, bodies or a server's error text.
      } finally { await response?.body?.cancel().catch(() => {}); }
      results.push({ url, status: response?.status || 0, result });
    }
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3 || process.argv[2] !== '--live') {
    console.error('For an approved live check, run node scripts/check-raven.mjs --live');
    process.exitCode = 2;
  } else {
    const results = await verifyRaven(fetch);
    const bad = results.filter(r => r.result !== 'ok');
    for (const {url,status,result} of bad) console.error(url, status || 'offline', result);
    console.log((results.length-bad.length) + ' of ' + results.length + ' public Raven resources match the checked-out release.');
    if (bad.length) process.exitCode = 1;
  }
}
