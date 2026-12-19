// The web entry point owns HTTP dispatch and static responses. Game state and
// account credentials stay in the API and app-link handlers.
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { SITES } from '../public/config.js';
import { seniorLink } from '../public/views.js';
import { adultOrigin } from './adult-origin.js';
import { accessPolicy } from './firebase-access.js';
import { send } from './http-json.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

// Apply this baseline before dispatch, including on errors and native callbacks.
// Only the dedicated sign-in page may substitute its more specific script policy.
const SECURITY_HEADERS = {
  // The optional bot check and Google sign-in load only on their own screens.
  'content-security-policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com/gsi/client; style-src 'self' https://accounts.google.com/gsi/style; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin-allow-popups', // Google sign-in opens a popup that must be able to answer
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()',
};

const STATIC_MAX_AGE = 300; // seconds a browser may reuse a static file before asking again
/** @type {Record<string, string>} */
const TYPES = {
  '.pdf': 'application/pdf',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
const NO_CACHE = new Set(['.html', '.webmanifest']);

// The forum and guide have no client script. Apply the same reading preference as setupViews
// to their static page links. Leave section jumps, explicit choices and other sites untouched.
// Relative links must stay on the visitor's host, including www. No request values enter the HTML.
/** @param {string} html */
function largerDemo(html) {
  const base = SITES.crypto + '/';
  /** @param {string} original @param {string} anchor @param {string} href */
  function largerLink(original, anchor, href) {
    const local = href === './' || /^[a-z-]+\.html(?:#[a-z-]+)?$/.test(href);
    const crossroads = href.startsWith(SITES.crossroads + '/') && !href.includes('?') && href.endsWith('.html');
    if (!local && !crossroads) return original;
    const to = seniorLink(new URL(href, base), SITES.crypto);
    return anchor + (local ? to.replace(base, href === './' ? './' : '') : to) + '"';
  }
  return html.replace('<html lang="en">', '<html lang="en" class="slow calm">')
    .replace(/(<a\b[^>]*? href=")([^"]+)"/g, largerLink);
}

/** @param {ServerReply} res */
function badRequest(res) {
  res.writeHead(400, { 'content-type': 'text/plain' });
  res.end('Bad request');
}

/** Cache the rendered bytes, so a change of reading preference gets a new ETag.
 * @param {ServerRequest} req @param {ServerReply} res @param {string} file @param {Buffer} data */
function serveAsset(req, res, file, data) {
  const extension = path.extname(file);
  const revalidate = NO_CACHE.has(extension) || path.basename(file) === 'sw.js';
  const etag = `"${createHash('sha256').update(data).digest('base64url').slice(0, 27)}"`;
  const headers = { etag, 'cache-control': revalidate ? 'no-cache' : `public, max-age=${STATIC_MAX_AGE}` };
  const tags = String(req.headers['if-none-match'] || '').split(',');
  if (tags.some(tag => tag.trim().replace(/^W\//, '') === etag)) {
    res.writeHead(304, headers);
    return res.end();
  }
  res.writeHead(200, { ...headers, 'content-type': TYPES[extension] || 'application/octet-stream' });
  res.end(req.method === 'HEAD' ? undefined : data);
}

/**
 * App Links take precedence over ordinary files. Only the API handler determines
 * which account or game, if any, the request can access.
 * @param {{
 *   api: (req: ServerRequest, res: ServerReply, url: URL) => Promise<void | ServerReply>,
 *   appPage: (req: ServerRequest, res: ServerReply, url: URL) => boolean,
 *   firebaseEnabled: boolean,
 * }} options
 */
export function createWebServer({ api, appPage, firebaseEnabled }) {
  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url */
  async function files(req, res, url) {
    let file;
    try { file = path.normalize(decodeURIComponent(url.pathname)); }
    catch { return badRequest(res); }
    if (file.endsWith(path.sep)) file += 'index.html';
    const signInPage = file === '/firebase-access.html';
    if (signInPage) {
      if (!firebaseEnabled || !adultOrigin(req.headers.host) || url.search ||
          (req.method !== 'GET' && req.method !== 'HEAD')) return send(res, 404, { error: 'Not found.' });
      res.setHeader('content-security-policy', accessPolicy);
    }
    const fullPath = path.join(PUBLIC, file);
    if (!fullPath.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    let data;
    try { data = await readFile(fullPath); }
    catch {
      res.writeHead(404, { 'content-type': 'text/plain', 'cache-control': 'no-cache' });
      return res.end('Not found');
    }
    // Keep the larger reading style when a section replaces #seniors. The ETag covers the final bytes.
    if ((url.pathname === '/forum.html' || url.pathname === '/wiki.html') && url.searchParams.get('slow') === '1') {
      data = Buffer.from(largerDemo(data.toString('utf8')));
    }
    if (signInPage) {
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : data);
    }
    return serveAsset(req, res, file, data);
  }

  const server = http.createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    let url;
    try { url = new URL(req.url ?? '/', 'http://localhost'); }
    catch { return badRequest(res); }
    if (appPage(req, res, url)) return;
    const handler = url.pathname.startsWith('/api/') || url.pathname === '/.well-known/openid-configuration' ? api : files;
    handler(req, res, url).catch(() => { if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' }); });
  });
  // Slow senders cannot hold connections open: headers within 15 seconds, the whole request within 30.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  return server;
}
