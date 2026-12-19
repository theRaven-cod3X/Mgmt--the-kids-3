// The books as NFTs: only with a pass code, a MetaMask signature and a grown-up's yes. One generation per wallet.
// The public API and QR omit the wallet. The chain transaction publishes it (book-chain.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { publicKeyFor, addressOf, personalHash, signHash } from '../server/eth.js';
import { createOffice } from '../server/office.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { lineageWeight, loadBookPasses, newPass, passHash, plainPass, RECORD_FORMAT } from '../server/book-nfts.js';
import { BOOKS } from '../public/config.js';

const ROOT = path.join(import.meta.dirname, '..');
function ethWallet() {
  const key = randomBytes(32);
  const address = addressOf(publicKeyFor(key));
  return { address, sign: (/** @type {string} */ message) => '0x' + signHash(personalHash(message), key).toString('hex') };
}
const ONE = newPass(), FAMILY = newPass(), TAYO = newPass(), owner = ethWallet();

async function bookServer({ passes = new Map([[passHash(ONE), { uses: 1, book: null }], [passHash(FAMILY), { uses: 50, book: null }], [passHash(TAYO), { uses: 0, book: 'tayo' }]]), mintsDailyCap = 500, office = createOffice({ dbPath: ':memory:' }), mintCheck = /** @type {import('../server/book-chain.js').MintCheck | null} */ (null), booksDir = /** @type {string | null} */ (null) } = {}) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, officeDomain: 'gameoflife.digital', owners: [owner.address], bookPasses: passes, mintsDailyCap, office, mintCheck, booksDir });
  await new Promise((resolve) => server.listen(0, () => resolve(null)));
  const base = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
  /** @param {string} method @param {string} p @param {unknown} [body] @param {string} [token] */
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, type: r.headers.get('content-type') || '', text, body: text && text.startsWith('{') ? JSON.parse(text) : null };
  };
  /** @param {{ address: string, sign: (m: string) => string }} w @param {Record<string, unknown>} [o] */
  const generate = async (w, o = {}) => {
    const ask = { pass: FAMILY, adult: true, ...o };
    const c = await call('POST', '/books/challenge', { address: w.address, book: 'gaia', ...ask });
    if (c.status !== 200) return c;
    return call('POST', '/books/generate', { pass: ask.pass, adult: ask.adult, nonce: c.body.nonce, signature: w.sign(c.body.message) });
  };
  return { office, call, generate, close: () => new Promise((resolve) => server.close(() => resolve(null))) };
}

test('pass codes: four groups of five signs, typed any way, kept only as a hash; a file with a plain code is refused', () => {
  assert.match(ONE, /^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/);
  assert.notEqual(newPass(), newPass());
  assert.equal(passHash(ONE.toLowerCase().replace(/-/g, ' ')), passHash(ONE), 'case, spaces and dashes do not matter');
  assert.equal(plainPass('o1l-u'), '011V', 'look-alikes read as the signs they stand for');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'passes-'));
  const good = path.join(dir, 'good'), bad = path.join(dir, 'bad');
  writeFileSync(good, `# made today\n${passHash(ONE)}\n${passHash(FAMILY)} 50\n${passHash(TAYO)} 0 tayo\n`);
  writeFileSync(bad, `${passHash(ONE)}\n${ONE}\n`);
  assert.deepEqual([...(/** @type {Map<string, unknown>} */ (loadBookPasses(good))).entries()],
    [[passHash(ONE), { uses: 1, book: null }], [passHash(FAMILY), { uses: 50, book: null }], [passHash(TAYO), { uses: 0, book: 'tayo' }]]);
  assert.throws(() => loadBookPasses(bad), /SHA-256/);
  writeFileSync(bad, `${passHash(ONE)} 0 no-such-book\n`);
  assert.throws(() => loadBookPasses(bad), /no book has the key/);
  assert.equal(loadBookPasses(path.join(dir, 'none')), null, 'no file: closed');
});

test('the catalogue: Gaia’s two books, Tayo’s book, the children’s books, the Game of Life’s and project P’s books are all NFTs', async () => {
  const keys = BOOKS.map((b) => b.key);
  for (const k of ['gaia', 'gaia-2', 'tayo', 'pip-christmas', 'little', 'dao', 'pip-omega']) assert.ok(keys.includes(k), k);
  for (const shelf of ['muses', 'children', 'project', 'p']) assert.ok(BOOKS.some((b) => b.shelf === shelf), shelf);
  for (const b of BOOKS) if (b.sha256) assert.match(b.sha256, /^[0-9a-f]{64}$/, `${b.key}: a fingerprint, never the file`);
  const t = await bookServer();
  try {
    const list = await t.call('GET', '/books');
    assert.equal(list.body.open, true);
    assert.deepEqual(list.body.books.map((/** @type {{ key: string }} */ b) => b.key), keys);
  } finally { await t.close(); }
});

test('the publication notice is part of the signed request, including for a branch', async () => {
  const t = await bookServer();
  try {
    const parent = (await t.generate(ethWallet())).body.nft.token;
    const w = ethWallet();
    const ask = { pass: FAMILY, adult: true };
    const c = (await t.call('POST', '/books/challenge', { ...ask, address: w.address, book: 'gaia', parent })).body;
    const warning = 'Minting permanently publishes my full wallet address and book choice on the blockchain.';
    assert.ok(c.message.includes(warning));
    assert.match(c.message, /Claiming links my Cosmos address/);
    const signature = w.sign(c.message.replace(warning, ''));
    assert.equal((await t.call('POST', '/books/generate', { ...ask, nonce: c.nonce, signature })).status, 403);
    assert.equal(t.office.mints.ofWallet(w.address.toLowerCase()), null);
  } finally { await t.close(); }
});

test('no pass code, no grown-up’s yes, no MetaMask signature: no NFT', async () => {
  const closed = await bookServer({ passes: new Map() });
  try { assert.equal((await closed.generate(ethWallet())).status, 503, 'no pass codes given out yet: closed'); } finally { await closed.close(); }
  const t = await bookServer();
  try {
    const w = ethWallet(), other = ethWallet();
    assert.equal((await t.generate(w, { adult: false })).status, 403);
    assert.equal((await t.generate(w, { pass: 'AAAAA-BBBBB-CCCCC-DDDDD' })).status, 403);
    assert.equal((await t.generate(w, { pass: '' })).status, 403);
    assert.equal((await t.call('POST', '/books/challenge', { address: 'cosmos1qyqszqgpqyqszqgpqyqszqgpqyqszqgp8apuk5', book: 'gaia', pass: FAMILY, adult: true })).status, 400, 'MetaMask only');
    assert.equal((await t.call('POST', '/books/challenge', { address: w.address, book: 'my own title', pass: FAMILY, adult: true })).status, 400, 'a book from the catalogue only');
    const c = (await t.call('POST', '/books/challenge', { address: w.address, book: 'tayo', pass: FAMILY, adult: true })).body;
    assert.match(c.message, /^gameoflife\.digital wants you to sign in with your Ethereum account:/);
    assert.match(c.message, /Tayo’s book as my one book NFT .* This wallet gets no other\./);
    assert.equal((await t.call('POST', '/books/generate', { pass: FAMILY, adult: true, nonce: c.nonce, signature: other.sign(c.message) })).status, 403, 'another wallet’s signature');
    assert.equal((await t.call('POST', '/books/generate', { pass: FAMILY, adult: true, nonce: c.nonce, signature: w.sign(c.message) })).status, 403, 'a challenge is used once');
    assert.equal(t.office.mints.list().length, 0);
  } finally { await t.close(); }
});

test('one generation per wallet: asking again, for another book or as a branch, gives the same NFT and uses no pass', async () => {
  const t = await bookServer();
  try {
    const a = ethWallet(), b = ethWallet();
    const first = await t.generate(a, { pass: ONE });
    assert.equal(first.status, 201);
    const token = first.body.nft.token;
    assert.match(token, /^[0-9a-f]{32}$/);
    const again = await t.generate(a, { book: 'tayo' });
    assert.equal(again.status, 200);
    assert.equal(again.body.already, true);
    assert.equal(again.body.nft.token, token);
    assert.equal(t.office.mints.passUsed(passHash(FAMILY)), 0, 'the wallet’s own NFT back: no pass used');
    assert.equal((await t.generate(b, { pass: ONE })).status, 403, 'a pass for one wallet is spent');
    assert.equal((await t.generate(b, { parent: token })).status, 201);
    assert.equal((await t.generate(b, { parent: token })).body.already, true, 'a branch is the wallet’s one generation too');
    assert.equal(t.office.mints.list().length, 2);
  } finally { await t.close(); }
});

test('an access code opens its own book, for as many wallets as come, each once', async () => {
  const t = await bookServer();
  try {
    const a = await t.generate(ethWallet(), { pass: TAYO, book: 'gaia' });
    assert.equal(a.status, 201);
    assert.equal(a.body.nft.book, 'tayo', 'the code chooses the book, not the page');
    for (let i = 0; i < 3; i++) assert.equal((await t.generate(ethWallet(), { pass: TAYO })).status, 201, 'no limit of wallets');
    assert.equal(t.office.mints.passUsed(passHash(TAYO)), 4, 'its uses are counted');
    // A challenge made with the Tayo code cannot be finished with a code for another book.
    const w = ethWallet();
    const c = (await t.call('POST', '/books/challenge', { address: w.address, book: 'gaia', pass: TAYO, adult: true })).body;
    assert.equal((await t.call('POST', '/books/generate', { pass: FAMILY, adult: true, nonce: c.nonce, signature: w.sign(c.message) })).status, 201, 'an any-book code may finish it');
    const v = ethWallet();
    const d = (await t.call('POST', '/books/challenge', { address: v.address, book: 'gaia', pass: FAMILY, adult: true })).body;
    assert.equal((await t.call('POST', '/books/generate', { pass: TAYO, adult: true, nonce: d.nonce, signature: v.sign(d.message) })).status, 403, 'the Tayo code does not finish a Gaia challenge');
    assert.equal((await t.call('GET', `/books/nft/${a.body.nft.token}`)).body.content, null, 'Tayo’s book has no fingerprinted copy yet');
    const xmas = (await t.generate(ethWallet(), { book: 'pip-christmas' })).body.nft;
    assert.deepEqual(xmas.content, { sha256: BOOKS.find((b) => b.key === 'pip-christmas')?.sha256, pages: 19 });
  } finally { await t.close(); }
});

test('branches raise the lineage weight of what they grew from, the original most', async () => {
  const t = await bookServer();
  try {
    const [a, b, c, d] = [ethWallet(), ethWallet(), ethWallet(), ethWallet()];
    const A = (await t.generate(a)).body.nft.token;
    const B = (await t.generate(b, { parent: A })).body.nft;
    const C = (await t.generate(c, { parent: B.token, book: 'pip-christmas' })).body.nft;
    await t.generate(d, { parent: A });
    assert.equal((await t.generate(ethWallet(), { parent: 'f'.repeat(32) })).status, 404, 'a parent that exists');
    const rA = (await t.call('GET', `/books/nft/${A}`)).body;
    assert.equal(rA.format, RECORD_FORMAT);
    assert.equal(rA.generation, 0);
    assert.equal(rA.branches, 2);
    assert.equal(rA.descendants, 3);
    assert.equal(rA.weight, 3.5, '1 + 1 for each of two branches + ½ for the branch of a branch');
    assert.equal(B.generation, 1);
    assert.deepEqual(C.lineage, [B.token, A]);
    assert.equal(C.original, A);
    assert.equal((await t.call('GET', `/books/nft/${B.token}`)).body.weight, 2);
    assert.equal(lineageWeight([]), 1);
    const meta = (await t.call('GET', `/books/nft/${A}/metadata`)).body;
    assert.equal(meta.attributes.find((/** @type {{ trait_type: string }} */ x) => x.trait_type === 'Lineage weight').value, 3.5);
    assert.equal(meta.image, `https://gameoflife.digital/api/books/nft/${A}/plate.svg`);
  } finally { await t.close(); }
});

test('the QR code leads to the record and the API omits the wallet, even after minting', async () => {
  const t = await bookServer();
  try {
    const w = ethWallet();
    const nft = (await t.generate(w)).body.nft;
    assert.equal(nft.page, `https://gameoflife.digital/books.html#nft=${nft.token}`);
    assert.equal(nft.chain.tokenId, nft.token);
    assert.equal(nft.chain.tokenIdNumber, BigInt(`0x${nft.token}`).toString());
    assert.equal(nft.chain.contract, null, 'no contract yet');
    const tx = 'a'.repeat(64);
    assert.ok(t.office.mints.mintedToken(nft.token, tx));
    assert.equal((await t.call('GET', `/books/nft/${nft.token}`)).body.chain.tx, tx);
    assert.equal(t.office.mints.prune('2999-01-01T00:00:00.000Z'), 0, 'minted records do not expire');
    assert.equal(t.office.mints.byToken(nft.token)?.address, w.address.toLowerCase(), 'the back office retains the address');
    const plate = await t.call('GET', `/books/nft/${nft.token}/plate.svg`);
    assert.equal(plate.status, 200);
    assert.match(plate.type, /^image\/svg\+xml/);
    assert.match(plate.text, /<svg x="200" y="232"[^>]*viewBox/, 'the QR code is drawn on the plate');
    for (const p of [`/books/nft/${nft.token}`, `/books/nft/${nft.token}/metadata`, `/books/nft/${nft.token}/plate.svg`, '/books']) {
      const text = (await t.call('GET', p)).text.toLowerCase();
      assert.ok(!text.includes(w.address.toLowerCase().slice(2)), `${p} names no wallet`);
    }
    assert.equal((await t.call('GET', `/books/nft/${'0'.repeat(32)}`)).status, 404);
  } finally { await t.close(); }
});

test('once the contract exists, an NFT is marked minted only when the chain agrees', async () => {
  /** @type {string[]} */
  const asked = [];
  const t = await bookServer({ mintCheck: async (token, tx) => { asked.push(`${token} ${tx}`); return tx === 'GOODTX0123456789' ? null : 'The chain does not know that transaction (yet).'; } });
  try {
    const token = (await t.generate(ethWallet())).body.nft.token;
    const c = (await t.call('POST', '/office/challenge', { address: owner.address })).body;
    const session = (await t.call('POST', '/office/session', { nonce: c.nonce, signature: owner.sign(c.message) })).body.token;
    const refused = await t.call('POST', '/office/mints', { token, tx: 'MADEUP0123456789' }, session);
    assert.equal(refused.status, 409);
    assert.match(refused.body.error, /does not know/);
    assert.equal((await t.call('GET', `/books/nft/${token}`)).body.status, 'waiting', 'the public record still says waiting');
    assert.equal((await t.call('POST', '/office/mints', { token, tx: 'GOODTX0123456789' }, session)).body.status, 'minted');
    assert.equal((await t.call('POST', '/office/mints', { token: 'b'.repeat(32), tx: 'GOODTX0123456789' }, session)).status, 400, 'an unknown token never reaches the chain');
    assert.deepEqual(asked, [`${token} MADEUP0123456789`, `${token} GOODTX0123456789`]);
  } finally { await t.close(); }
});

test('the owner marks a book NFT minted by its token; the day’s cap holds; old requests get a token', async () => {
  const t = await bookServer({ mintsDailyCap: 2 });
  try {
    const token = (await t.generate(ethWallet())).body.nft.token;
    assert.equal((await t.generate(ethWallet())).status, 201);
    assert.equal((await t.generate(ethWallet())).status, 429, 'the day is full');
    const c = (await t.call('POST', '/office/challenge', { address: owner.address })).body;
    const session = (await t.call('POST', '/office/session', { nonce: c.nonce, signature: owner.sign(c.message) })).body.token;
    assert.equal((await t.call('POST', '/office/mints', { token, tx: 'ABCDEF0123456789' }, session)).body.status, 'minted');
    assert.equal((await t.call('GET', `/books/nft/${token}`)).body.chain.tx, 'ABCDEF0123456789');
    assert.equal((await t.call('POST', '/office/mints', { token: 'a'.repeat(32), tx: 'ABCDEF0123456789' }, session)).status, 400);
  } finally { await t.close(); }

  // A database from before: the DAO book's requests without tokens get one, and pruning spares an NFT with branches.
  const dir = mkdtempSync(path.join(os.tmpdir(), 'office-'));
  const file = path.join(dir, 'office.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE book_mints (edition TEXT NOT NULL, address TEXT NOT NULL, kind TEXT NOT NULL, asked_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting', tx TEXT, minted_at TEXT, PRIMARY KEY (edition, address));
    INSERT INTO book_mints (edition, address, kind, asked_at) VALUES ('abc123def456', '0x00000000000000000000000000000000000000aa', 'eth', '2026-12-15T20:00:00.000Z');`);
  old.close();
  let at = new Date('2026-12-16T12:00:00.000Z');
  const office = createOffice({ dbPath: file, now: () => at });
  const kept = /** @type {import('../server/office.js').BookMint} */ (office.mints.ofWallet('0x00000000000000000000000000000000000000aa'));
  assert.match(kept.token, /^[0-9a-f]{32}$/);
  assert.equal(kept.book, 'dao');
  const branch = office.mints.generate({ book: 'gaia', edition: '1', address: '0x00000000000000000000000000000000000000bb', kind: 'eth', parent: kept.token, pass: { hash: 'h', uses: 1 } });
  assert.ok('mint' in branch && branch.created);
  at = new Date('2028-06-01T00:00:00.000Z');
  assert.equal(office.mints.prune('2028-01-01T00:00:00.000Z'), 1, 'the branch, never minted, goes; its parent stays while it had one');
  assert.ok(office.mints.byToken(kept.token));
  office.close();
});

test('kids’ and teenagers’ pages never reach the book NFTs', () => {
  for (const dir of ['playground', 'crossroads']) {
    for (const f of readdirSync(path.join(ROOT, dir)).filter((n) => /\.(js|html)$/.test(n))) {
      const text = readFileSync(path.join(ROOT, dir, f), 'utf8');
      assert.ok(!/api\/books|nft-get|#nft=|ethereum/i.test(text), `${dir}/${f}`);
    }
  }
  const page = readFileSync(path.join(ROOT, 'public', 'books.js'), 'utf8');
  assert.match(page, /I am 18 or older/);
  const html = readFileSync(path.join(ROOT, 'public', 'books.html'), 'utf8');
  assert.match(html, /MetaMask address and book choice permanently public/);
  assert.match(html, /identical book file.*published fingerprint/);
  assert.match(page, /'aria-describedby': 'nft-privacy'/);
  assert.match(page, /We keep minted records indefinitely/);
  assert.match(page, /Your crypto wallet, your funds, your fun\./);
  assert.match(page, /id: 'nft-privacy'[\s\S]*?permanently publishes your full MetaMask address[\s\S]*?\[go\]/);
  assert.doesNotMatch(page, /gol\.profiles|localStorage|sessionStorage/);
  assert.match(page, /adultVisit\(confirmAge, \(signal\) => \{\s+walletBox\.replaceChildren\(nftCard\(signal\)\)/);
  assert.ok(!/seed phrase|private key|mnemonic/i.test(page.replace(/never ask for your keys or seed words/i, '')), 'never asks for keys or seeds');
});

test('an access code opens its own book as a PDF from the private folder; a copy that does not match its fingerprint is held back', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'books-'));
  const pdf = Buffer.from('%PDF-1.4\n% a stand-in book for this test\n%%EOF\n');
  writeFileSync(path.join(dir, 'tayo.pdf'), pdf);
  writeFileSync(path.join(dir, 'pip-christmas.pdf'), pdf); // not the fingerprinted copy
  const t = await bookServer({ booksDir: dir });
  const base = (await t.call('GET', '/books')).body;
  try {
    assert.equal(base.books.find((/** @type {{ key: string }} */ b) => b.key === 'tayo').readable, true);
    assert.equal(base.books.find((/** @type {{ key: string }} */ b) => b.key === 'gaia').readable, false);
    const read = (/** @type {unknown} */ body) => t.call('POST', '/books/read', body);
    const ok = await read({ pass: TAYO.toLowerCase(), book: 'gaia' });
    assert.equal(ok.status, 200, 'the code opens its own book, whichever was picked');
    assert.match(ok.type, /^application\/pdf/);
    assert.equal(ok.text, pdf.toString());
    assert.equal((await read({ pass: 'AAAAA-BBBBB-CCCCC-DDDDD' })).status, 403);
    assert.equal((await read({ pass: FAMILY })).status, 400, 'an any-book code needs a book chosen');
    assert.equal((await read({ pass: FAMILY, book: 'gaia' })).status, 404, 'a book whose file is not on the server');
    assert.equal((await read({ pass: FAMILY, book: '../etc/passwd' })).status, 400, 'only a key from the catalogue names a file');
    assert.equal((await read({ pass: FAMILY, book: 'pip-christmas' })).status, 503, 'a copy that is not the fingerprinted one is held back');
    assert.equal(t.office.mints.passUsed(passHash(TAYO)), 0, 'reading uses none of the code’s NFT uses');
  } finally { await t.close(); }
  const none = await bookServer();
  try { assert.equal((await none.call('POST', '/books/read', { pass: TAYO })).status, 404, 'no private folder: nothing to read'); } finally { await none.close(); }
});
