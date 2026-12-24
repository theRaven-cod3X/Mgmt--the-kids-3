// Pip's books for readers of 18 and over: only a signed-in adult on the adults' site gets one (server/adult-books.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ADULT_BOOKS, READER_METHODS, createAdultBooks, isAdultBookFile, readAdultPins } from '../server/adult-books.js';
import { adultOrigin, adultSurface } from '../server/adult-origin.js';
import { refusedDeclaration } from '../server/adult-access.js';
import { BOOKS } from '../public/config.js';
import { PIP_BOOKS } from '../server/book-shelf.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';

const sha = (/** @type {Buffer | string} */ b) => createHash('sha256').update(b).digest('hex');
const pdf = (/** @type {string} */ words) => Buffer.from(`%PDF-1.4\n% synthetic ${words}\n%%EOF\n`);

/** A desk with synthetic files and four visitors: Google, Firebase, password and wallet accounts. */
function desk(t, { withFolder = true } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'adult-books-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = { 'Pip-for-Grown-ups-EN.pdf': pdf('grown-ups en'), 'Pip-for-Grown-ups-SK.pdf': pdf('grown-ups sk'), 'Pip-for-Kids-at-Heart-EN.pdf': pdf('kids at heart en'),
    'The-Little-Book-of-Pip-EN.pdf': pdf('little en'), 'Mala-knizka-o-Pipovi-SK.pdf': pdf('little sk'), 'Pip-for-Kids-at-Heart-DE.pdf': pdf('changed after the pin') };
  for (const [name, bytes] of Object.entries(files)) writeFileSync(path.join(dir, name), bytes);
  writeFileSync(path.join(dir, 'Pip-for-Grown-ups-FR.pdf'), pdf('never pinned'));
  writeFileSync(path.join(dir, 'outside.pdf'), pdf('outside'));
  symlinkSync(path.join(dir, 'outside.pdf'), path.join(dir, 'Pip-for-Grown-ups-CAT.pdf'));
  const pins = new Map(Object.entries(files).map(([name, bytes]) => [name, sha(bytes)]));
  pins.set('Pip-for-Kids-at-Heart-DE.pdf', sha('another file'));
  pins.set('Pip-for-Grown-ups-CAT.pdf', sha(pdf('outside')));
  /** @type {Map<string, string>} */
  const sessions = new Map();
  const tokens = Object.fromEntries(['google', 'firebase', 'password', 'metamask'].map((mfa) => { const token = randomBytes(32).toString('base64url'); sessions.set(token, mfa); return [mfa, token]; }));
  const accounts = { async fromRequest(/** @type {any} */ req) { const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); const mfa = m && sessions.get(m[1]); return mfa ? { account: { mfa } } : null; } };
  let over = false;
  const handler = createAdultBooks({ dir: withFolder ? dir : null, accounts, pins, adultSite: (host) => !!adultOrigin(host),
    send: (res, status, body) => { /** @type {any} */ (res).out = { status, body }; },
    bodyOf: async (req, res) => { const body = /** @type {any} */ (req).body; const reason = refusedDeclaration(body); if (reason) { /** @type {any} */ (res).out = { status: 403, body: { reason } }; return null; } return body; },
    tooMany: () => over });
  /** @param {string} method @param {string} route @param {{ body?: object, token?: string, host?: string }} [o] */
  const ask = async (method, route, { body = {}, token, host = 'gameoflife.digital' } = {}) => {
    /** @type {any} */
    const res = { out: null, writeHead(/** @type {number} */ status, /** @type {object} */ headers) { this.out = { status, headers }; }, end(/** @type {Buffer} */ bytes) { this.out.bytes = bytes; } };
    const req = { method, body, headers: { host, ...(token ? { authorization: 'Bearer ' + token } : {}) } };
    await handler(/** @type {any} */ (req), res, route.split('/').filter(Boolean));
    return res.out;
  };
  return { ask, tokens, files, dir, tooMany: (/** @type {boolean} */ v) => { over = v; } };
}

test('an 18+ book is sent only to a signed-in visitor who confirms being an adult', async (t) => {
  const { ask, tokens, files } = desk(t);
  const read = { book: 'pip-grown-ups', adult: true };
  const guest = await ask('POST', '/api/books/adult/read', { body: read });
  assert.equal(guest.status, 401); assert.equal(guest.body.reason, 'sign-in'); assert.equal(guest.bytes, undefined);
  const forged = await ask('POST', '/api/books/adult/read', { body: read, token: randomBytes(32).toString('base64url') });
  assert.equal(forged.status, 401);
  for (const method of ['password', 'metamask']) {
    const other = await ask('POST', '/api/books/adult/read', { body: read, token: tokens[method] });
    assert.equal(other.status, 403); assert.equal(other.body.reason, 'method'); assert.equal(other.bytes, undefined);
  }
  const silent = await ask('POST', '/api/books/adult/read', { body: { book: 'pip-grown-ups' }, token: tokens.google });
  assert.equal(silent.status, 403); assert.equal(silent.body.reason, 'confirm-adult');
  for (const child of [{ adult: false }, { adult: true, under16: true }, { adult: true, gate: 'kids' }, { adult: true, ageGroup: '13-15' }, { adult: true, age: 12 }, { adult: 'true' }, { adult: 1 }]) {
    const refused = await ask('POST', '/api/books/adult/read', { body: { book: 'pip-grown-ups', ...child }, token: tokens.google });
    assert.equal(refused.status, 403, JSON.stringify(child)); assert.equal(refused.bytes, undefined);
  }
  for (const method of READER_METHODS) {
    const ok = await ask('POST', '/api/books/adult/read', { body: read, token: tokens[method] });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.bytes, files['Pip-for-Grown-ups-EN.pdf']);
    assert.equal(ok.headers['content-type'], 'application/pdf');
    assert.equal(ok.headers['cache-control'], 'no-store');
    assert.equal(ok.headers['x-robots-tag'], 'noindex');
  }
  const slovak = await ask('POST', '/api/books/adult/read', { body: { ...read, language: 'sk' }, token: tokens.firebase });
  assert.deepEqual(slovak.bytes, files['Pip-for-Grown-ups-SK.pdf']);
});

test('The Little Book of Pip has a name of its own in each language, and each reader gets the right one', async (t) => {
  const pins = readAdultPins();
  const book = ADULT_BOOKS.find((b) => b.key === 'pip-little');
  assert.equal(book.names.length, 34);
  assert.equal(book.names.filter((name) => pins.has(name)).length, 34);
  const { ask, tokens, files } = desk(t);
  const list = (await ask('GET', '/api/books/adult')).body.books.find((b) => b.key === 'pip-little');
  assert.deepEqual(list.languages, ['en', 'sk']);
  for (const [language, name] of [['en', 'The-Little-Book-of-Pip-EN.pdf'], ['sk', 'Mala-knizka-o-Pipovi-SK.pdf']]) {
    const ok = await ask('POST', '/api/books/adult/read', { body: { book: 'pip-little', language, adult: true }, token: tokens.google });
    assert.equal(ok.status, 200, language);
    assert.deepEqual(ok.bytes, files[name]);
    assert.ok(ok.headers['content-disposition'].includes(name));
  }
  assert.equal((await ask('POST', '/api/books/adult/read', { body: { book: 'pip-little', language: 'cs', adult: true }, token: tokens.google })).status, 404);
});

test('only pinned files of listed books leave the folder', async (t) => {
  const { ask, tokens } = desk(t);
  const token = tokens.google;
  for (const body of [
    { book: 'pip-grown-ups', language: 'fr' },          // in the folder, never pinned
    { book: 'pip-kids-at-heart', language: 'de' },      // pinned, bytes changed since
    { book: 'pip-grown-ups', language: 'cat' },         // a link to a file elsewhere
    { book: 'pip-grown-ups', language: '../outside' },
    { book: 'pip-grown-ups', language: 'EN' },
    { book: 'pip-rooftop' },                            // listed, no file yet
    { book: '../outside' }, { book: 'maya' }, { book: 7 }, {},
  ]) {
    const out = await ask('POST', '/api/books/adult/read', { body: { ...body, adult: true }, token });
    assert.equal(out.status, 404, JSON.stringify(body)); assert.equal(out.bytes, undefined);
  }
  const none = desk(t, { withFolder: false });
  const out = await none.ask('POST', '/api/books/adult/read', { body: { book: 'pip-grown-ups', adult: true }, token: none.tokens.google });
  assert.equal(out.status, 404); assert.equal(out.body.reason, 'missing');
});

test('the page can ask "may this visitor read book X", and the answer says what is missing', async (t) => {
  const { ask, tokens } = desk(t);
  const list = await ask('GET', '/api/books/adult');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.books.map((/** @type {any} */ b) => b.key), ADULT_BOOKS.map((b) => b.key));
  assert.deepEqual(list.body.books[0].languages, ['cat', 'en', 'sk']);
  assert.deepEqual(list.body.signInWith, ['google', 'firebase']);
  assert.deepEqual((await ask('POST', '/api/books/adult', { body: { book: 'pip-grown-ups', adult: true } })).body, { book: 'pip-grown-ups', available: true, mayRead: false, reason: 'sign-in' });
  assert.deepEqual((await ask('POST', '/api/books/adult', { body: { book: 'pip-grown-ups', adult: true }, token: tokens.password })).body, { book: 'pip-grown-ups', available: true, mayRead: false, reason: 'method' });
  assert.deepEqual((await ask('POST', '/api/books/adult', { body: { book: 'pip-grown-ups' }, token: tokens.google })).body, { book: 'pip-grown-ups', available: true, mayRead: false, reason: 'confirm-adult' });
  assert.deepEqual((await ask('POST', '/api/books/adult', { body: { book: 'pip-rooftop', adult: true }, token: tokens.firebase })).body, { book: 'pip-rooftop', available: false, mayRead: true });
  assert.deepEqual((await ask('POST', '/api/books/adult', { body: { adult: true }, token: tokens.firebase })).body, { mayRead: true });
  assert.equal((await ask('POST', '/api/books/adult', { body: { book: 'maya', adult: true }, token: tokens.firebase })).status, 404);
});

test('other hosts, other methods and a flood get nothing', async (t) => {
  const { ask, tokens, tooMany } = desk(t);
  for (const host of ['garden.malign.me', 'malign.me', 'teens.gameoflife.digital', 'example.org', '']) {
    assert.equal((await ask('GET', '/api/books/adult', { host })).status, 404, String(host));
    const out = await ask('POST', '/api/books/adult/read', { host, body: { book: 'pip-grown-ups', adult: true }, token: tokens.google });
    assert.equal(out.status, 404, String(host)); assert.equal(out.bytes, undefined);
  }
  for (const [method, route] of [['GET', '/api/books/adult/read'], ['PUT', '/api/books/adult/read'], ['POST', '/api/books/adult/read/more'], ['POST', '/api/books/adult/list']]) {
    assert.equal((await ask(method, route, { body: { book: 'pip-grown-ups', adult: true }, token: tokens.google })).status, 404, method + route);
  }
  tooMany(true);
  assert.equal((await ask('POST', '/api/books/adult/read', { body: { book: 'pip-grown-ups', adult: true }, token: tokens.google })).status, 429);
  // The server's first check for these writes: the adults' site and its own pages only (server/adult-origin.js).
  const post = (/** @type {object} */ headers) => adultSurface(/** @type {any} */ ({ method: 'POST', headers, headersDistinct: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, [v]])) }), ['api', 'books', 'adult', 'read']);
  assert.equal(post({ host: 'gameoflife.digital', origin: 'https://gameoflife.digital' }), true);
  assert.equal(post({ host: 'gameoflife.digital', origin: 'https://example.org' }), false);
  assert.equal(post({ host: 'garden.malign.me', origin: 'https://garden.malign.me' }), false);
});

test('the page asks only for listed books and says plainly what is missing', async () => {
  const { booksFrom, refusal } = await import('../public/adult-books.js');
  assert.deepEqual(booksFrom({ books: [{ key: 'pip-grown-ups', title: 'Pip for Grown-ups', adult: true, languages: ['en', 'cat', '../x', 7] }, { key: 'pip-rooftop', title: 'Not ready', languages: [] }, { key: '../etc', title: 'No', languages: ['en'] }, null] }),
    [{ key: 'pip-grown-ups', title: 'Pip for Grown-ups', languages: ['en', 'cat'] }]);
  for (const wrong of [null, {}, { books: 'x' }]) assert.deepEqual(booksFrom(wrong), []);
  assert.match(refusal(401, 'sign-in'), /Sign in/); assert.match(refusal(403, 'method'), /Google or with your e-mail/);
  assert.match(refusal(403, 'confirm-adult'), /18 or older/); assert.match(refusal(404, 'missing'), /not here/); assert.match(refusal(429, undefined), /minute/);
});

test('the list is one place, pinned, and apart from the open shelves', () => {
  const pins = readAdultPins();
  assert.ok(pins.size > 0);
  for (const name of pins.keys()) assert.ok(isAdultBookFile(name), name);
  assert.ok(pins.has('Pip-for-Grown-ups-EN.pdf') && pins.has('Pip-for-Kids-at-Heart-EN.pdf'));
  assert.equal(new Set(ADULT_BOOKS.map((b) => b.key)).size, ADULT_BOOKS.length);
  for (const b of ADULT_BOOKS) {
    assert.ok(!Object.hasOwn(BOOKS, b.key), b.key + ' must not also be a catalogue key');
    assert.ok(!PIP_BOOKS.includes(b.key), b.key + ' must not open with the children\'s riddle');
  }
  for (const open of ['Pip-Dreams-3-to-5-EN.pdf', 'Still-Dreaming-13-to-17-EN.pdf', 'The-Little-Book-of-Pip.pdf', 'The-Little-Book-of-Pip-for-Cats-and-Dogs-CAT.pdf', 'Mala-knizka-o-Pipovi-pre-macky-a-psy-SK.pdf', 'Pip-for-Cats-and-Dogs.pdf', 'Pip-for-Grown-ups-EN.pdf.txt', 'x/Pip-for-Grown-ups-EN.pdf']) assert.equal(isAdultBookFile(open), false, open);
  const dir = mkdtempSync(path.join(os.tmpdir(), 'adult-pins-'));
  try {
    mkdirSync(path.join(dir, 'a'));
    const bad = path.join(dir, 'a', 'pins.json');
    writeFileSync(bad, JSON.stringify({ 'Pip-Dreams-3-to-5-EN.pdf': 'a'.repeat(64) }));
    assert.throws(() => readAdultPins(bad), /not a file of a listed book/);
    writeFileSync(bad, JSON.stringify({ 'Pip-for-Grown-ups-EN.pdf': 'short' }));
    assert.throws(() => readAdultPins(bad), /SHA-256/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('through the real server: a guest is refused, a signed-in adult reads, the older book routes do not know these books', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'adult-live-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'adult'));
  // The real pins hold the real books' fingerprints; a synthetic file under a pinned name is therefore not sent.
  writeFileSync(path.join(dir, 'adult', 'Pip-for-Grown-ups-EN.pdf'), pdf('not the pinned bytes'));
  const store = createSqliteStore({ dbPath: ':memory:' });
  const at = new Date().toISOString();
  await store.saveAccount({ id: 'acc-reader', subHash: 'sub-reader', tag: '0123456789abcdef', userId: null, human: 'unchecked', humanAt: null, mfa: 'firebase', createdAt: at, lastAt: at, team: null, wallet: null });
  const token = randomBytes(32).toString('base64url');
  await store.saveSession({ hash: sha(token), accountId: 'acc-reader', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, booksDir: dir });
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(null)));
  t.after(() => new Promise((done) => server.close(() => done(null))));
  const origin = 'http://127.0.0.1:' + /** @type {import('node:net').AddressInfo} */ (server.address()).port;
  /** @param {string} route @param {object} body @param {Record<string, string>} [headers] */
  const post = (route, body, headers = {}) => fetch(origin + route, { method: 'POST', headers: { 'content-type': 'application/json', origin, ...headers }, body: JSON.stringify(body) });
  const list = await fetch(origin + '/api/books/adult');
  assert.equal(list.status, 200);
  assert.ok((await list.json()).books.some((/** @type {any} */ b) => b.key === 'pip-grown-ups' && b.languages.includes('en')));
  const guest = await post('/api/books/adult/read', { book: 'pip-grown-ups', adult: true });
  assert.equal(guest.status, 401);
  const may = await post('/api/books/adult', { book: 'pip-grown-ups', adult: true }, { authorization: 'Bearer ' + token });
  assert.deepEqual(await may.json(), { book: 'pip-grown-ups', available: true, mayRead: true });
  const child = await post('/api/books/adult/read', { book: 'pip-grown-ups', adult: true, under16: true }, { authorization: 'Bearer ' + token });
  assert.equal(child.status, 403);
  const changed = await post('/api/books/adult/read', { book: 'pip-grown-ups', adult: true }, { authorization: 'Bearer ' + token });
  assert.equal(changed.status, 404);
  assert.notEqual(changed.headers.get('content-type'), 'application/pdf');
  const foreign = await post('/api/books/adult/read', { book: 'pip-grown-ups', adult: true }, { authorization: 'Bearer ' + token, origin: 'https://example.org' });
  assert.equal(foreign.status, 403);
  // The riddle and the pass-code routes never open one of these.
  for (const route of ['/api/books/read', '/api/books/unlock']) {
    const old = await post(route, { book: 'pip-grown-ups', adult: true, answer: '6<7', quiz: '6<7', pass: 'x' });
    assert.ok(old.status >= 400, route + ' ' + old.status);
    assert.notEqual(old.headers.get('content-type'), 'application/pdf');
  }
});
