// The game's own files: pages, scripts, pictures. One place decides which file an address means, who may
// have it, how long a browser may keep it, and what a visitor sees when there is nothing at an address.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { accessPolicy } from './firebase-access.js';
import { adultOrigin } from './adult-origin.js';
import { SITES } from '../public/config.js';
import { largerLink as largerHref } from '../public/views.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */

/** @type {Record<string, string>} */
const TYPES = { '.avif': 'image/avif', '.woff2': 'font/woff2', '.webp': 'image/webp', '.pdf': 'application/pdf', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const NO_CACHE = new Set(['.html', '.webmanifest']);

// The forum and guide have no client script. Apply the same reading preference as setupViews
// to their static page links. Leave section jumps, explicit choices and other sites untouched.
// Relative links must stay on the visitor's host, including www. No request values enter the HTML.
/** @param {string} html */
export function largerDemo(html) {
  const base = SITES.crypto + '/';
  /** @param {string} original @param {string} anchor @param {string} href */
  function largerLink(original, anchor, href) {
    const local = href === './' || /^[a-z-]+\.html(?:#[a-z-]+)?$/.test(href);
    const crossroads = href.startsWith(SITES.crossroads + '/') && !href.includes('?') && href.endsWith('.html');
    if (!local && !crossroads) return original;
    const to = largerHref(new URL(href, base), SITES.crypto);
    return anchor + (local ? to.replace(base, href === './' ? './' : '') : to) + '"';
  }
  return html.replace('<html lang="en"', '<html lang="en" class="slow calm"')
    .replace(/(<a\b[^>]*? href=")([^"]+)"/g, largerLink);
}

/**
 * While the site waits behind its countdown: does this address open a page of it? The owner's back office and the
 * doors of the Android app's sign-in stay open, and so do the files and the API that the other sites and the app use.
 * @param {string} file a path, already decoded and tidied
 */
export const waitsBehindCountdown = (file) => /(?:\.html?|\/[^/.]*)$/i.test(file) &&
  !['/office.html', '/sso.html', '/app-sign-in.html', '/firebase-access.html'].includes(file);

export const STATIC_MAX_AGE = 300; // seconds a browser may reuse a static file before asking again

/**
 * Does this request come from someone opening an address, and not from a script fetching a file?
 * @param {ServerRequest} req
 */
const opensPage = (req) => (req.method === 'GET' || req.method === 'HEAD') && String(req.headers.accept || '').includes('text/html');

/**
 * @param {object} o
 * @param {string} o.root the repository's folder
 * @param {string} o.publicDir the folder the files are served from
 * @param {unknown} [o.firebase] set when the Firebase sign-in window is switched on
 * @param {string} [o.notFoundPage] the page shown at an address with nothing behind it. No such file: a plain line, as before.
 * @param {boolean} [o.countdown] visitors of the public address get the countdown and no page behind it (SITE_COUNTDOWN=1)
 * @returns {(req: ServerRequest, res: ServerReply, url: URL) => Promise<unknown>}
 */
export function createFiles({ root, publicDir, firebase = null, notFoundPage = path.join(publicDir, 'not-found.html'), countdown = false }) {
  /** @type {Buffer | null | undefined} read once: a release never changes its files */
  let page;
  /**
   * Nothing at this address. Someone opening it gets the game's own page, with the status 404, so they can find
   * their way back; a script gets the short answer it always got. A page kept for adults looks exactly the same
   * as one that does not exist.
   * @param {ServerRequest} req @param {ServerReply} res @param {boolean} json the short answer as JSON, not text
   */
  async function missing(req, res, json) {
    if (opensPage(req)) {
      if (page === undefined) page = await readFile(notFoundPage).catch(() => null);
      if (page) {
        res.writeHead(404, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
        return res.end(req.method === 'HEAD' ? undefined : page);
      }
    }
    if (json) {
      res.writeHead(404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ error: 'Not found.' }));
    }
    res.writeHead(404, { 'content-type': 'text/plain', 'cache-control': 'no-cache' });
    return res.end('Not found');
  }

  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url */
  return async function files(req, res, url) {
    let file;
    try { file = path.normalize(decodeURIComponent(url.pathname)); } catch { res.writeHead(400, { 'content-type': 'text/plain' }); return res.end('Bad request'); }
    // On this computer itself (localhost, also through an SSH tunnel) the owner still sees everything.
    if (countdown && adultOrigin(req.headers.host)?.startsWith('https:') && waitsBehindCountdown(file)) {
      if (file !== '/') { res.writeHead(302, { location: '/', 'cache-control': 'no-store' }); return res.end(); }
      const page = await readFile(path.join(publicDir, 'countdown.html'));
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : page);
    }
    if (file.endsWith(path.sep)) file += 'index.html';
    if (/^\/chamber[.-]/.test(file) && !adultOrigin(req.headers.host)) {
      return missing(req, res, true);
    }
    if (/^\/with-pip\./.test(file) && !adultOrigin(req.headers.host)) {
      return missing(req, res, true);
    }
    if (/^\/support(?:[-a-z]*\.js|\.html|\.css)$/.test(file) && !adultOrigin(req.headers.host)) {
      return missing(req, res, true);
    }
    if (file === '/firebase-access.html') {
      if (!firebase || !adultOrigin(req.headers.host) || url.search ||
          (req.method !== 'GET' && req.method !== 'HEAD')) return missing(req, res, true);
      res.setHeader('content-security-policy', accessPolicy);
    }
    // Pip's reviewed answers in other languages live with the talk corner. "Ask Pip together" reads the same files.
    const full_ = /^\/words-talk-[a-z]{2}\.js$/.test(file) ? path.join(root, 'playground', file) : path.join(publicDir, file);
    if (!full_.startsWith(publicDir + path.sep) && !full_.startsWith(path.join(root, 'playground', 'words-talk-'))) { res.writeHead(403); return res.end(); }
    let data;
    try { data = await readFile(full_); } catch { return missing(req, res, false); }
    // Keep the larger reading style when a section replaces #larger. The ETag covers the final bytes.
    if ((url.pathname === '/forum.html' || url.pathname === '/wiki.html') && url.searchParams.get('slow') === '1') {
      data = Buffer.from(largerDemo(data.toString('utf8')));
    }
    if (file === '/firebase-access.html') {
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : data);
    }
    // The page itself is checked with the server on every visit; its other files may be reused for a few minutes.
    // Either way an unchanged file is answered with 304 and no body.
    const etag = `"${createHash('sha256').update(data).digest('base64url').slice(0, 27)}"`;
    const headers = { etag, 'cache-control': NO_CACHE.has(path.extname(full_)) || path.basename(full_) === 'sw.js' ? 'no-cache' : `public, max-age=${STATIC_MAX_AGE}` };
    if (String(req.headers['if-none-match'] || '').split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag)) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'content-type': TYPES[path.extname(full_)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  }
}
