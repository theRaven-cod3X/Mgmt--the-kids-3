// The books as NFTs: only with a pass code, a MetaMask signature and a grown-up's yes. One generation per wallet.
// The public API and QR omit the wallet. The chain transaction publishes it (book-chain.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, linkSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { publicKeyFor, addressOf, personalHash, signHash } from '../server/eth.js';
import { createOffice } from '../server/office.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createBookNftApi, lineageWeight, loadBookPasses, METADATA_FORMAT, newPass, NUMBERS_FORMAT, passHash, plainPass, RECORD_FORMAT, recordOf } from '../server/book-nfts.js';
import { BOOKS, CURRENT_BOOKS, editionContent } from '../public/config.js';
import { BOOK_WORDS } from '../public/book-words.js';
import { createBookShelf, PIP_BOOKS, PIP_PUZZLE, PIP_QUIZ_BOOK, readerAnswer } from '../server/book-shelf.js';

const ROOT = path.join(import.meta.dirname, '..');
function ethWallet() {
  const key = randomBytes(32);
  const address = addressOf(publicKeyFor(key));
  return { address, sign: (/** @type {string} */ message) => '0x' + signHash(personalHash(message), key).toString('hex') };
}
const ONE = newPass(), FAMILY = newPass(), TAYO = newPass(), owner = ethWallet();

// Synthetic title pins live in the test's private directory, never in the catalogue or minted record.
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function editions(t, titles = ['maya', 'maya-2', 'tayo']) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'shelf-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = {}, approved = {};
  const manifest = path.join(dir, 'book-editions.json');
  for (const key of titles) {
    files[key] = Buffer.from('%PDF-1.4\n% synthetic ' + key + '\n%%EOF\n');
    writeFileSync(path.join(dir, key + '.pdf'), files[key], { mode: 0o600 });
    approved[key] = sha(files[key]);
  }
  writeFileSync(manifest, JSON.stringify({ version: 1, approved }), { mode: 0o600 });
  return { dir, files, manifest, approved };
}

async function bookServer({ passes = new Map([[passHash(ONE), { uses: 1, book: null }], [passHash(FAMILY), { uses: 50, book: null }], [passHash(TAYO), { uses: 0, book: 'tayo' }]]), mintsDailyCap = 500, office = createOffice({ dbPath: ':memory:' }), mintCheck = /** @type {import('../server/book-chain.js').MintCheck | null} */ (null), booksDir = /** @type {string | null} */ (null) } = {}) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, officeDomain: 'gameoflife.digital', owners: [owner.address], bookPasses: passes, mintsDailyCap, office, mintCheck, booksDir });
  await new Promise((resolve) => server.listen(0, () => resolve(null)));
  const base = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
  /** @param {string} method @param {string} p @param {unknown} [body] @param {string} [token] */
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = Buffer.from(await r.arrayBuffer());
    const text = data.toString();
    return { status: r.status, type: r.headers.get('content-type') || '', text, digest: sha(data), headers: r.headers,
      body: text && text.startsWith('{') ? JSON.parse(text) : null };
  };
  /** @param {{ address: string, sign: (m: string) => string }} w @param {Record<string, unknown>} [o] */
  const generate = async (w, o = {}) => {
    const ask = { pass: FAMILY, adult: true, ...o };
    const c = await call('POST', '/books/challenge', { address: w.address, book: 'pip-omega', ...ask });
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

test('the catalogue: the owner’s eight titles in his order, then the Game of Life’s own two; retired titles stay out of sight', async () => {
  const keys = CURRENT_BOOKS.map((b) => b.key);
  assert.deepEqual(CURRENT_BOOKS.map((b) => b.title), ['Maya - Crypto and Covenant', 'Maya - Technical Companion', 'Tayo - Book III Handbook',
    'The Little Book of Pip', 'Pip and the Not-So-Scary AI', 'Pip Omega', 'Pip Cover Sketches', 'Pip for Cats and Dogs',
    'PIP the Bot LLM: the little book', 'The book of the Game of Life DAO']);
  const retired = BOOKS.filter((b) => b.retired).map((b) => b.key);
  assert.deepEqual(retired, ['gaia', 'gaia-2', 'draw-pip', 'book-of-books', 'last-sentence', 'thank-you', 'recipe-for-peace'], 'their keys stay for old records');
  for (const b of BOOKS) if (b.sha256) assert.match(b.sha256, /^[0-9a-f]{64}$/, `${b.key}: a fingerprint, never the file`);
  const t = await bookServer();
  try {
    const list = await t.call('GET', '/books');
    assert.equal(list.body.open, true);
    assert.deepEqual(list.body.books.map((/** @type {{ key: string }} */ b) => b.key), keys);
    assert.equal((await t.generate(ethWallet(), { book: 'gaia' })).status, 400, 'no new NFT of a retired title');
  } finally { await t.close(); }
});

test('the publication notice is part of the signed request, including for a branch', async () => {
  const t = await bookServer();
  try {
    const parent = (await t.generate(ethWallet())).body.nft.token;
    const w = ethWallet();
    const ask = { pass: FAMILY, adult: true };
    const c = (await t.call('POST', '/books/challenge', { ...ask, address: w.address, book: 'pip-omega', parent })).body;
    const warning = 'Minting permanently publishes my full wallet address and book choice on the blockchain.';
    assert.ok(c.message.includes(warning));
    assert.match(c.message, /Claiming links my Cosmos address/);
    const signature = w.sign(c.message.replace(warning, ''));
    assert.equal((await t.call('POST', '/books/generate', { ...ask, nonce: c.nonce, signature })).status, 403);
    assert.equal(t.office.mints.ofWallet(w.address.toLowerCase()), null);
  } finally { await t.close(); }
});

test('no pass code, no grown-up’s yes, no MetaMask signature: no NFT', async (ctx) => {
  const closed = await bookServer({ passes: new Map() });
  try { assert.equal((await closed.generate(ethWallet())).status, 503, 'no pass codes given out yet: closed'); } finally { await closed.close(); }
  const t = await bookServer({ booksDir: editions(ctx).dir });
  try {
    const w = ethWallet(), other = ethWallet();
    assert.equal((await t.generate(w, { adult: false })).status, 403);
    assert.equal((await t.generate(w, { pass: 'AAAAA-BBBBB-CCCCC-DDDDD' })).status, 403);
    assert.equal((await t.generate(w, { pass: '' })).status, 403);
    assert.equal((await t.call('POST', '/books/challenge', { address: 'cosmos1qyqszqgpqyqszqgpqyqszqgpqyqszqgp8apuk5', book: 'pip-omega', pass: FAMILY, adult: true })).status, 400, 'MetaMask only');
    assert.equal((await t.call('POST', '/books/challenge', { address: w.address, book: 'my own title', pass: FAMILY, adult: true })).status, 400, 'a book from the catalogue only');
    const c = (await t.call('POST', '/books/challenge', { address: w.address, book: 'tayo', pass: TAYO, adult: true })).body;
    assert.match(c.message, /^gameoflife\.digital wants you to sign in with your Ethereum account:/);
    assert.match(c.message, /I want Tayo - Book III Handbook as my one book NFT .* This wallet gets no other\./);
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
    const again = await t.generate(a, { book: 'pip-pets' });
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

test('an access code opens its own book, for as many wallets as come, each once', async (ctx) => {
  const t = await bookServer({ booksDir: editions(ctx).dir });
  try {
    const a = await t.generate(ethWallet(), { pass: TAYO, book: 'pip-omega' });
    assert.equal(a.status, 201);
    assert.equal(a.body.nft.book, 'tayo', 'the code chooses the book, not the page');
    for (let i = 0; i < 3; i++) assert.equal((await t.generate(ethWallet(), { pass: TAYO })).status, 201, 'no limit of wallets');
    assert.equal(t.office.mints.passUsed(passHash(TAYO)), 4, 'its uses are counted');
    // A challenge made with the Tayo code cannot be finished with a code for another book.
    const w = ethWallet();
    const c = (await t.call('POST', '/books/challenge', { address: w.address, book: 'pip-omega', pass: TAYO, adult: true })).body;
    assert.equal((await t.call('POST', '/books/generate', { pass: FAMILY, adult: true, nonce: c.nonce, signature: w.sign(c.message) })).status, 403, 'a broad code cannot finish a private invitation');
    const v = ethWallet();
    const d = (await t.call('POST', '/books/challenge', { address: v.address, book: 'pip-omega', pass: FAMILY, adult: true })).body;
    assert.equal((await t.call('POST', '/books/generate', { pass: TAYO, adult: true, nonce: d.nonce, signature: v.sign(d.message) })).status, 403, 'the Tayo code does not finish another book’s challenge');
    assert.equal((await t.call('GET', `/books/nft/${a.body.nft.token}`)).body.content, null, 'a private fingerprint never becomes public');
    const xmas = (await t.generate(ethWallet(), { book: 'pip-christmas' })).body.nft;
    assert.deepEqual(xmas.content, { sha256: BOOKS.find((b) => b.key === 'pip-christmas')?.sha256, pages: 19 });
  } finally { await t.close(); }
});

test('a revised book is a new edition, and an NFT of the first keeps its own fingerprint', () => {
  for (const key of ['pip-little', 'pip-christmas', 'pip-pets']) {
    const book = BOOKS.find((b) => b.key === key);
    assert.equal(book.edition, '2');
    assert.deepEqual(editionContent(book, '2'), { sha256: book.sha256, pages: book.pages });
    assert.deepEqual(editionContent(book, '1'), { sha256: book.earlier[0].sha256, pages: book.earlier[0].pages });
    assert.notEqual(book.sha256, book.earlier[0].sha256);
    assert.equal(editionContent(book, '3'), null, 'no such edition, no fingerprint');
    const mint = { token: 'a'.repeat(16), book: key, edition: '1', parent: null, status: 'waiting', askedAt: '2026-12-01T00:00:00Z', tx: null, mintedAt: null };
    assert.equal(recordOf(mint, { lineage: [], below: [], contract: null, site: 'https://gameoflife.digital' }).content.sha256, book.earlier[0].sha256);
  }
  // The English files people download are the editions the catalogue names.
  const published = JSON.parse(readFileSync(path.join(ROOT, 'tools/library/published.json'), 'utf8'));
  const adult = JSON.parse(readFileSync(path.join(ROOT, 'server/adult-books.json'), 'utf8'));
  assert.equal(adult['The-Little-Book-of-Pip-EN.pdf'], BOOKS.find((b) => b.key === 'pip-little').sha256);
  for (const [key, file] of [['pip-christmas', 'Pip-and-the-Not-So-Scary-AI-EN.pdf'], ['pip-pets', 'Pip-for-Cats-and-Dogs-EN.pdf']])
    assert.equal(published[file], BOOKS.find((b) => b.key === key).sha256, file);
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
    assert.ok(!meta.attributes.some((/** @type {{ trait_type: string }} */ x) => /weight|branches|descendants/i.test(x.trait_type)), 'the fixed data holds no number that changes');
    assert.equal(meta.numbers, `https://gameoflife.digital/api/books/nft/${A}/numbers`);
    const numbers = (await t.call('GET', `/books/nft/${A}/numbers`)).body;
    assert.deepEqual([numbers.branches, numbers.descendants, numbers.weight, numbers.status], [2, 3, 3.5, 'waiting']);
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
  const branch = office.mints.generate({ book: 'pip-omega', edition: '1', address: '0x00000000000000000000000000000000000000bb', kind: 'eth', parent: kept.token, pass: { hash: 'h', uses: 1 } });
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
  assert.equal(BOOK_WORDS.adult, 'I am 18 or older');
  assert.match(page, /id: 'nft-adult'.*word\('adult'\)/);
  assert.match(page, /for: 'reader-adult'.*word\('adult'\)/);
  const html = readFileSync(path.join(ROOT, 'public', 'books.html'), 'utf8');
  assert.match(html, /MetaMask address and book choice permanently public/);
  assert.match(html, /identical book file.*published fingerprint/);
  assert.match(page, /'aria-describedby': 'nft-privacy'/);
  const disclosure = page.match(/id: 'nft-privacy'([\s\S]*?)\[go\]/)?.[1];
  assert.ok(disclosure);
  const notice = [...disclosure.matchAll(/word\('(\w+)'\)/g)].map(([, key]) => BOOK_WORDS[key]).join(' ');
  assert.match(notice, /Connecting shares your wallet address/);
  assert.match(notice, /365 days unless another NFT branches from them\. We keep minted records indefinitely/);
  assert.match(notice, /permanently publishes your full MetaMask address and book choice/);
  assert.match(notice, /publicly links your MetaMask and Cosmos addresses/);
  assert.match(notice, /identical book file.*published fingerprint/);
  assert.match(page, /word\('walletMotto'\)/);
  assert.equal(BOOK_WORDS.walletMotto, 'Your crypto wallet, your funds, your fun.');
  assert.doesNotMatch(page, /gol\.profiles|localStorage|sessionStorage/);
  assert.match(page, /adultVisit\(confirmAge, \(signal\) => \{\s+if \(!unlocked\?\.mintable \|\| walletSection\.hidden\) return;\s+walletBox\.replaceChildren\(nftCard\(signal\)\)/);
  assert.ok(!/seed phrase|private key|mnemonic/i.test(page.replace(/never ask for your keys or seed words/i, '')), 'never asks for keys or seeds');
});

test('an access code opens its own book as a PDF from the private folder; a copy that does not match its fingerprint is held back', async (ctx) => {
  const { dir, files } = editions(ctx);
  const pdf = files.tayo;
  writeFileSync(path.join(dir, 'pip-christmas.pdf'), pdf); // not the fingerprinted copy
  const t = await bookServer({ booksDir: dir });
  const base = (await t.call('GET', '/books')).body;
  try {
    assert.equal(base.books.find((/** @type {{ key: string }} */ b) => b.key === 'tayo').readable, true);
    assert.equal(base.books.find((/** @type {{ key: string }} */ b) => b.key === 'pip-omega').readable, false);
    const read = (/** @type {unknown} */ body) => t.call('POST', '/books/read', body);
    const ok = await read({ pass: TAYO.toLowerCase(), book: 'pip-omega' });
    assert.equal(ok.status, 200, 'the code opens its own book, whichever was picked');
    assert.match(ok.type, /^application\/pdf/);
    assert.equal(ok.text, pdf.toString());
    assert.equal((await read({ pass: 'AAAAA-BBBBB-CCCCC-DDDDD' })).status, 403);
    assert.equal((await read({ pass: FAMILY })).status, 400, 'an any-book code needs a book chosen');
    assert.equal((await read({ pass: FAMILY, book: 'pip-omega' })).status, 404, 'a book whose file is not on the server');
    assert.equal((await read({ pass: FAMILY, book: '../etc/passwd' })).status, 400, 'only a key from the catalogue names a file');
    assert.equal((await read({ pass: FAMILY, book: 'pip-christmas' })).status, 503, 'a copy that is not the fingerprinted one is held back');
    assert.equal(t.office.mints.passUsed(passHash(TAYO)), 0, 'reading uses none of the code’s NFT uses');
  } finally { await t.close(); }
  const none = await bookServer();
  try { assert.equal((await none.call('POST', '/books/read', { pass: TAYO })).status, 404, 'no private folder: nothing to read'); } finally { await none.close(); }
});

test('Pip’s riddle opens each of Pip’s own books, never another title and never an NFT of one', async () => {
  const t = await bookServer({ passes: new Map([[passHash(PIP_PUZZLE), { uses: 5, book: PIP_QUIZ_BOOK }]]) });
  try {
    for (const book of PIP_BOOKS.filter((key) => key !== PIP_QUIZ_BOOK)) {
      const unlocked = await t.call('POST', '/books/unlock', { pass: PIP_PUZZLE, book });
      assert.deepEqual(unlocked.body, { book, readable: false, mintable: false }, 'no file on this server yet');
      assert.equal((await t.call('POST', '/books/read', { pass: PIP_PUZZLE, book })).status, 404);
      assert.equal((await t.generate(ethWallet(), { pass: PIP_PUZZLE, book })).status, 403);
    }
    for (const book of ['maya', 'tayo', 'dao', 'gaia', 'pip-little']) assert.equal((await t.call('POST', '/books/unlock', { pass: PIP_PUZZLE, book })).status, 403, book);
  } finally { await t.close(); }
});

const readers = ['maya', 'maya-2', 'tayo'];
const quizPasses = () => new Map(readers.map(book => [passHash(readerAnswer(book)), { uses: 1, book }]));
function publicReaders(ctx) {
  const shelf = editions(ctx);
  writeFileSync(shelf.manifest, JSON.stringify({ version: 1, approved: shelf.approved, quiz: readers }));
  return shelf;
}

function translation(dir, book, language) {
  const file = path.join(dir, book + '.' + language + '.pdf');
  const bytes = Buffer.from('%PDF-1.4\n% synthetic ' + book + ' in ' + language + '\n%%EOF\n');
  writeFileSync(file, bytes, { mode: 0o600 });
  return { file, bytes, pin: sha(bytes) };
}

test('only an invitation reveals translated readers, even when the English quiz is public', async ctx => {
  const { dir, manifest, approved } = editions(ctx);
  const translations = {}, tickets = {}, passes = quizPasses();
  for (const book of readers) {
    tickets[book] = newPass();
    passes.set(passHash(tickets[book]), { book, uses: 1 });
    translations[book] = { sk: translation(dir, book, 'sk').pin };
  }
  translations.maya.de = translation(dir, 'maya', 'de').pin;
  writeFileSync(manifest, JSON.stringify({ version: 1, approved, translations, quiz: readers }));
  const t = await bookServer({ passes, booksDir: dir });
  try {
    const catalogue = await t.call('GET', '/books');
    assert.doesNotMatch(catalogue.text, /languages|translations|\.sk\.pdf|[a-f0-9]{64}/);
    for (const book of readers) {
      const base = { book, readable: true, mintable: true };
      const args = { book, pass: tickets[book] };
      const quiz = { book, pass: readerAnswer(book), adult: true };
      const languages = book === 'maya' ? ['en', 'sk', 'de'] : ['en', 'sk'];
      assert.deepEqual((await t.call('POST', '/books/unlock', args)).body, { ...base, languages });
      assert.deepEqual((await t.call('POST', '/books/unlock', quiz)).body, base);
      assert.equal((await t.call('POST', '/books/read', { ...quiz, language: 'sk' })).status, 404);
      const title = BOOKS.find(b => b.key === book).title;
      for (const language of [undefined, ...languages]) {
        const pdf = await t.call('POST', '/books/read', { ...args, language });
        const extra = language && language !== 'en';
        assert.equal(pdf.status, 200);
        assert.equal(pdf.digest, extra ? translations[book][language] : approved[book]);
        assert.equal(pdf.headers.get('content-language'), extra ? language : null);
        assert.equal(pdf.headers.get('content-disposition'), 'attachment; filename="' + title + (extra ? '-' + language : '') + '.pdf"');
        assert.equal(pdf.headers.get('cache-control'), 'no-store');
      }
      assert.equal(t.office.mints.passUsed(passHash(args.pass)), 0);
    }
    assert.equal(t.office.mints.list().length, 0);
  } finally { await t.close(); }
});

test('a language must be an exact approved code for the invitation, with no silent English fallback', async ctx => {
  const { dir, manifest, approved } = editions(ctx);
  const { pin } = translation(dir, 'maya', 'sk');
  translation(dir, 'tayo', 'sk'); // Neither the file nor a pin under another title grants access.
  writeFileSync(manifest, JSON.stringify({ version: 1, approved, translations: { maya: { sk: pin } } }));
  const t = await bookServer({ booksDir: dir });
  try {
    assert.deepEqual((await t.call('POST', '/books/unlock', { pass: TAYO })).body, { book: 'tayo', readable: true, mintable: true });
    for (const language of ['sk', 'en ', 'SK', 'sk-SK', '', 'de', 'cat', '../maya.sk', 'en\r\n', null, false, 1, ['en'], {}, '__proto__']) {
      const response = await t.call('POST', '/books/read', { pass: TAYO, language });
      assert.equal(response.status, 404);
      assert.equal(response.body.reason, 'missing');
      assert.equal(response.headers.has('content-disposition'), false);
      assert.equal(response.text.includes(pin), false);
    }
    assert.equal((await t.call('POST', '/books/read', { book: 'maya', pass: FAMILY, language: 'sk' })).status, 403);
  } finally { await t.close(); }
});

test('both the original and translation require unchanged startup and current pins and readable files', async ctx => {
  const { dir, manifest, approved, files } = editions(ctx);
  const sk = translation(dir, 'maya', 'sk'), de = translation(dir, 'maya', 'de');
  const publish = (original, extras) => writeFileSync(manifest, JSON.stringify({
    version: 1, approved: { maya: original }, translations: { maya: extras },
  }));
  publish(approved.maya, { sk: sk.pin });
  const shelf = createBookShelf(dir);
  const read = language => shelf.read('maya', false, language);
  const allowed = async () => {
    assert.deepEqual(await shelf.unlock('maya'), { readable: true, languages: ['en', 'sk'] });
    assert.deepEqual(await read('sk'), { bytes: sk.bytes });
  };
  const held = async (english = true) => {
    assert.deepEqual(await shelf.unlock('maya'), { readable: english });
    assert.ok('problem' in await read('sk'));
  };
  await allowed();
  publish(approved.maya, { sk: sk.pin, de: de.pin });
  await allowed();
  assert.ok('problem' in await read('de'));
  publish(approved.maya, {});
  await held();
  writeFileSync(sk.file, de.bytes);
  publish(approved.maya, { sk: de.pin });
  await held();
  publish(approved.maya, { sk: sk.pin });
  await held();
  writeFileSync(sk.file, sk.bytes);
  await allowed();
  const english = path.join(dir, 'maya.pdf');
  writeFileSync(english, de.bytes);
  await held(false);
  publish(de.pin, { sk: sk.pin });
  await held(false);
  writeFileSync(english, files.maya);
  publish(approved.maya, { sk: sk.pin });
  await allowed();
  chmodSync(sk.file, 0o644);
  await held();
  rmSync(sk.file);
  await held();
  writeFileSync(de.file, sk.bytes);
  linkSync(de.file, sk.file);
  await held();
  rmSync(sk.file);
  symlinkSync(de.file, sk.file);
  await held();
});

test('a malformed translation manifest never authorizes a private edition', async ctx => {
  const { dir, manifest, approved } = editions(ctx, ['maya']);
  const { pin } = translation(dir, 'maya', 'sk');
  const publicPin = BOOKS.find(b => b.key === 'pip-little').sha256;
  for (const translations of [
    [], null, { maya: [] }, { maya: null }, { tayo: { sk: pin } }, { 'pip-little': { sk: pin } },
    { maya: { en: pin } }, { maya: { SK: pin } }, { maya: { zz: pin } }, { maya: { cat: pin } },
    { maya: { sk: 'unverified' } }, { maya: { sk: approved.maya } }, { maya: { sk: publicPin } },
    { maya: { sk: pin, de: pin } }, { maya: { sk: { pin, quiz: true } } },
  ]) {
    writeFileSync(manifest, JSON.stringify({ version: 1, approved, translations }));
    const shelf = createBookShelf(dir);
    assert.deepEqual(await shelf.unlock('maya'), { readable: false });
    assert.ok('problem' in await shelf.read('maya', false, 'sk'));
  }
});

test('a correct public answer does not say wrong when the edition is invitation-only', async (ctx) => {
  const { dir } = editions(ctx);
  const ticket = newPass();
  const passes = new Map([[passHash(ticket), { book: 'maya', uses: 1 }]]);
  const t = await bookServer({ passes, booksDir: dir });
  try {
    for (const route of ['/books/unlock', '/books/read']) {
      for (const book of readers) {
        const held = await t.call('POST', route, { book, pass: readerAnswer(book), adult: true });
        assert.equal(held.body.reason, 'closed');
        assert.equal(held.status, 503);
        assert.equal(held.body.book, undefined);
      }
      assert.equal((await t.call('POST', route, { pass: ticket })).status, 200);
      assert.equal((await t.call('POST', route, { pass: newPass() })).body.reason, 'unknown');
    }
    assert.equal(t.office.mints.list().length, 0);
  } finally { await t.close(); }
});

test('a different quiz answer never switches the selected title', async (ctx) => {
  const { dir } = publicReaders(ctx);
  const t = await bookServer({ booksDir: dir, passes: quizPasses() });
  try {
    for (const [i, book] of readers.entries()) {
      const args = { book, pass: readerAnswer(book) };
      for (const route of ['unlock', 'read', 'challenge']) {
        const wrong = await t.call('POST', '/books/' + route, { ...args, book: readers[(i + 1) % readers.length],
          adult: true, address: ethWallet().address });
        assert.equal(wrong.status, 403);
        assert.equal(wrong.body.reason, 'other-book');
      }
    }
    assert.equal(t.office.mints.list().length, 0);
  } finally { await t.close(); }
});

test('the three reader quizzes choose different approved editions, each under its own title', async (ctx) => {
  const { dir, files } = publicReaders(ctx);
  const t = await bookServer({ booksDir: dir, passes: quizPasses() });
  try {
    assert.equal(new Set(readers.map(readerAnswer)).size, 3);
    for (const [i, book] of readers.entries()) {
      const pass = readerAnswer(book), args = { book, pass, adult: true };
      const title = BOOKS.find(b => b.key === book).title;
      assert.match(title, i < 2 ? /^Maya - / : /^Tayo - /);
      const unlocked = await t.call('POST', '/books/unlock', args);
      assert.deepEqual(unlocked.body, { book, readable: true, mintable: true });
      assert.equal(unlocked.headers.get('cache-control'), 'no-store');
      const pdf = await t.call('POST', '/books/read', args);
      assert.equal(pdf.status, 200);
      assert.equal(pdf.headers.get('content-disposition'), 'attachment; filename="' + title + '.pdf"');
      assert.equal(pdf.headers.get('cache-control'), 'no-store');
      assert.equal(pdf.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(pdf.digest, sha(files[book]));
      assert.equal(t.office.mints.passUsed(passHash(pass)), 0);
      assert.equal((await t.generate(ethWallet(), { ...args, adult: false })).status, 403);
      const response = await t.generate(ethWallet(), args);
      assert.equal(response.status, 201);
      const { nft } = response.body;
      assert.equal(nft.book, book);
      assert.equal(nft.edition, book === 'tayo' ? '2' : '1');
      assert.equal(nft.title, title);
      assert.equal(nft.content, null);
      assert.equal(nft.status, 'waiting');
      assert.equal(t.office.mints.passUsed(passHash(pass)), 1);
      const used = await t.call('POST', '/books/unlock', args);
      assert.deepEqual(used.body, { book, readable: true, mintable: false });
      assert.equal((await t.call('POST', '/books/read', args)).digest, pdf.digest);
      assert.equal((await t.generate(ethWallet(), args)).status, 403);
      for (const route of ['/books', '/books/nft/' + nft.token, '/books/nft/' + nft.token + '/metadata', '/books/nft/' + nft.token + '/plate.svg']) {
        const response = await t.call('GET', route);
        assert.equal(response.status, 200);
        assert.equal(response.text.includes(pdf.digest), false);
        assert.equal(response.text.includes(passHash(pass)), false);
      }
    }
  } finally { await t.close(); }
});

test('a public answer cannot unlock a private-only edition, a wildcard cannot access any reader title', async (ctx) => {
  const { dir, files } = editions(ctx);
  const passes = quizPasses(), invitation = newPass();
  passes.set(passHash(invitation), { uses: 1, book: 'maya' });
  passes.set(passHash(FAMILY), { uses: 0, book: null });
  const t = await bookServer({ booksDir: dir, passes });
  try {
    for (const book of readers) {
      for (const path of ['/books/unlock', '/books/read', '/books/challenge']) {
        const args = { book, adult: true, address: ethWallet().address };
        assert.equal((await t.call('POST', path, { ...args, pass: FAMILY })).status, 403);
        assert.equal((await t.call('POST', path, { ...args, pass: readerAnswer(book) })).status, 404);
        assert.equal((await t.call('POST', path, { ...args, pass: [invitation] })).status, 403);
      }
    }
    const dto = { pass: invitation, book: 'maya-2' };
    assert.deepEqual((await t.call('POST', '/books/unlock', dto)).body, { book: 'maya', readable: true, mintable: true });
    assert.equal((await t.call('POST', '/books/read', dto)).digest, sha(files.maya));
    assert.equal((await t.call('POST', '/books/read', { pass: PIP_PUZZLE, book: 'tayo' })).status, 403);
    assert.equal((await t.call('GET', '/books/read')).status, 404);
    assert.equal((await t.call('GET', '/books/unlock')).status, 404);
  } finally { await t.close(); }
});

test('changed or withdrawn bytes stop the download and a pending signature without spending a use', async (ctx) => {
  const { dir, files, manifest, approved } = publicReaders(ctx);
  const t = await bookServer({ booksDir: dir, passes: quizPasses() });
  try {
    const wallet = ethWallet();
    const args = { adult: true, address: wallet.address, pass: readerAnswer('maya') };
    const file = path.join(dir, 'maya.pdf');
    for (const change of ['swap', 'revoke', 'remove']) {
      writeFileSync(file, files.maya);
      writeFileSync(manifest, JSON.stringify({ version: 1, approved, quiz: readers }));
      const { nonce, message } = (await t.call('POST', '/books/challenge', args)).body;
      assert.ok(nonce);
      if (change === 'swap') writeFileSync(file, files.tayo);
      if (change === 'revoke') writeFileSync(manifest, JSON.stringify({ version: 1, approved }));
      if (change === 'remove') rmSync(manifest);
      for (const route of ['read', 'unlock', 'generate']) {
        const res = await t.call('POST', '/books/' + route, { ...args, nonce, signature: wallet.sign(message) });
        assert.ok([403, 404, 503].includes(res.status), route);
        assert.equal(res.text.includes(approved.maya), false);
      }
      assert.equal(t.office.mints.passUsed(passHash(args.pass)), 0);
    }
    assert.equal(t.office.mints.list().length, 0);
  } finally { await t.close(); }
});

test('unverified, linked, duplicate and world-readable private files stay off the shelf', async (ctx) => {
  const { dir, manifest, approved, files } = editions(ctx);
  const file = path.join(dir, 'tayo.pdf');
  const held = async () => {
    const t = await bookServer({ booksDir: dir });
    try {
      assert.equal((await t.call('GET', '/books')).body.books.find(x => x.key === 'tayo').readable, false);
      assert.ok([404, 503].includes((await t.call('POST', '/books/read', { pass: TAYO })).status));
      assert.equal((await t.generate(ethWallet(), { pass: TAYO })).status, 404);
    } finally { await t.close(); }
  };
  writeFileSync(manifest, JSON.stringify({ version: 1, approved: { ...approved, maya: approved.tayo } }));
  await held();
  writeFileSync(manifest, JSON.stringify({ version: 1, approved, quiz: ['tayo', 'tayo'] }));
  await held();
  writeFileSync(manifest, JSON.stringify({ version: 1, approved }));
  chmodSync(file, 0o644);
  await held();
  rmSync(file);
  writeFileSync(path.join(dir, 'other.pdf'), files.tayo, { mode: 0o600 });
  symlinkSync('other.pdf', file);
  await held();
  rmSync(manifest);
  await held();
});

test('the quiz invitation list rejects duplicates, unbounded use and mismatched books', (ctx) => {
  const { dir } = editions(ctx);
  const file = path.join(dir, 'invites');
  for (const key of [...readers, PIP_QUIZ_BOOK]) {
    const label = passHash(key === PIP_QUIZ_BOOK ? PIP_PUZZLE : readerAnswer(key));
    for (const bad of [label, label + ' 1 pip-omega', label + ' 0 ' + key, label + ' 1001 ' + key,
      [label + ' 1 ' + key, label + ' 9 ' + key].join('\n')]) {
      writeFileSync(file, bad);
      assert.throws(() => loadBookPasses(file), /quiz|Duplicate/);
    }
  }
  // A list from before The Little Book of Pip became a book for 18 and over still loads, without the riddle in it.
  writeFileSync(file, passHash(PIP_PUZZLE) + ' 5 pip-little\n' + passHash('ABCDE-FGHJK-MNPQR-STVWX') + ' 1 maya');
  assert.deepEqual([...loadBookPasses(file).values()], [{ uses: 1, book: 'maya' }]);
});

test('Pip’s comparison opens only the published book. Requesting a mint still needs a bounded invitation and an adult signature',
  { skip: !process.env.PIP_DOWNLOADS && 'requires the previously published PDF cache' }, async (ctx) => {
    const { dir } = editions(ctx);
    const original = readFileSync(path.join(process.env.PIP_DOWNLOADS, 'Pip-and-the-Not-So-Scary-AI-EN.pdf'));
    writeFileSync(path.join(dir, 'pip-christmas.pdf'), original);
    const args = { pass: '6 < 7', book: 'pip-christmas' };
    const expected = JSON.parse(readFileSync(path.join(ROOT, 'tools/library/published.json')))['Pip-and-the-Not-So-Scary-AI-EN.pdf'];
    for (const mintable of [false, true]) {
      const passes = mintable ? new Map([[passHash(PIP_PUZZLE), { uses: 1, book: 'pip-christmas' }]]) : null;
      const t = await bookServer({ booksDir: dir, passes });
      try {
        const unlocked = await t.call('POST', '/books/unlock', args);
        assert.deepEqual(unlocked.body, { book: 'pip-christmas', readable: true, mintable });
        assert.equal((await t.call('POST', '/books/read', args)).digest, expected);
        const result = await t.generate(ethWallet(), args);
        assert.equal(result.status, mintable ? 201 : 503);
        if (mintable) assert.equal(result.body.nft.content.sha256, expected);
      } finally { await t.close(); }
    }
  });

test('The Little Book of Pip is for 18 and over: no riddle and no code reads it, and a code of its own still asks an NFT', async (ctx) => {
  const { dir } = editions(ctx);
  // A copy left from before stays closed too.
  writeFileSync(path.join(dir, 'pip-little.pdf'), '%PDF-1.4 left behind');
  const own = newPass(), any = newPass();
  const t = await bookServer({ booksDir: dir, passes: new Map([[passHash(own), { uses: 1, book: 'pip-little' }], [passHash(any), { uses: 1, book: null }]]) });
  try {
    const chosen = await t.call('POST', '/books/unlock', { pass: PIP_PUZZLE, book: 'pip-little' });
    assert.equal(chosen.status, 403);
    assert.equal(chosen.body.reason, 'other-book');
    assert.equal((await t.call('POST', '/books/read', { pass: PIP_PUZZLE, book: 'pip-little' })).status, 403);
    assert.equal((await t.call('POST', '/books/unlock', { pass: any, book: 'pip-little' })).status, 403);
    assert.equal((await t.generate(ethWallet(), { pass: any, book: 'pip-little' })).status, 403);
    assert.deepEqual((await t.call('POST', '/books/unlock', { pass: own })).body, { book: 'pip-little', readable: false, mintable: true });
    assert.equal((await t.call('POST', '/books/read', { pass: own })).status, 404);
    assert.equal((await t.generate(ethWallet(), { pass: own, book: 'pip-little' })).status, 201);
  } finally { await t.close(); }
});

test('numbered quizzes need an adult declaration and per-title release. Invitations remain separate', async (ctx) => {
  const { dir, manifest, approved } = editions(ctx);
  writeFileSync(manifest, JSON.stringify({ version: 1, approved, quiz: ['maya-2'] }));
  const passes = quizPasses(), personal = newPass();
  passes.set(passHash(personal), { uses: 1, book: 'maya' });
  const t = await bookServer({ passes, booksDir: dir });
  try {
    const quiz = { pass: readerAnswer('maya-2') };
    for (const route of ['/books/unlock', '/books/read']) {
      assert.equal((await t.call('POST', route, quiz)).status, 403);
      assert.equal((await t.call('POST', route, { ...quiz, adult: true, gate: 'kids' })).status, 403);
      assert.equal((await t.call('POST', route, { ...quiz, adult: true, ageGroup: '16-17' })).status, 403);
      assert.equal((await t.call('POST', route, { ...quiz, adult: true })).status, 200);
      assert.equal((await t.call('POST', route, { pass: readerAnswer('maya'), adult: true })).status, 404);
      assert.equal((await t.call('POST', route, { pass: personal })).status, 200);
    }
    const challenge = await t.call('POST', '/books/challenge', { pass: readerAnswer('maya'), adult: true, address: ethWallet().address });
    assert.equal(challenge.status, 404);
  } finally { await t.close(); }
});

test('the first Tayo edition keeps its original bookplate alongside the numbered edition', async () => {
  const t = await bookServer();
  try {
    const old = t.office.mints.generate({ book: 'tayo', edition: '1', address: ethWallet().address.toLowerCase(), kind: 'eth', parent: null,
      pass: { hash: passHash(newPass()), uses: 1 } });
    assert.ok('mint' in old);
    const record = (await t.call('GET', '/books/nft/' + old.mint.token)).body;
    assert.equal(record.title, 'Tayo’s book');
    assert.equal(record.content, null);
    assert.equal(record.edition, '1');
  } finally { await t.close(); }
});

test('an NFT\'s description and picture are fixed: branches, a changed catalogue and a restart leave every byte as it was', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fixed-nft-'));
  const office = createOffice({ dbPath: path.join(dir, 'office.db') });
  const t = await bookServer({ office });
  let token = '', metaText = '', plateText = '';
  const sha = (/** @type {string} */ text) => createHash('sha256').update(text, 'utf8').digest('hex');
  const w = ethWallet();
  try {
    const nft = (await t.generate(w)).body.nft;
    const meta = await t.call('GET', `/books/nft/${nft.token}/metadata`), plate = await t.call('GET', `/books/nft/${nft.token}/plate.svg`);
    [token, metaText, plateText] = [nft.token, meta.text, plate.text];
    assert.equal(meta.body.format, METADATA_FORMAT);
    assert.match(meta.type, /^application\/json/);
    // The fingerprints: the record names both, the metadata names its picture's, and both match the bytes served.
    assert.equal(nft.fixed.metadataSha256, sha(meta.text));
    assert.equal(nft.fixed.imageSha256, sha(plate.text));
    assert.equal(meta.body.image_sha256, sha(plate.text));
    assert.equal(office.mints.list()[0].metadataSha256, sha(meta.text), 'the back office list, which the mint plan reads, names it too');
    assert.doesNotMatch(plate.text, /weight|branch(es)? *</i, 'the picture shows no number that changes');
    // The line grows and the NFT is minted: the numbers move, the fixed data does not.
    const before = (await t.call('GET', `/books/nft/${nft.token}/numbers`)).body;
    await t.generate(ethWallet(), { parent: nft.token });
    assert.ok(office.mints.mintedToken(nft.token, 'b'.repeat(64)));
    const after = (await t.call('GET', `/books/nft/${nft.token}/numbers`)).body;
    assert.equal(after.format, NUMBERS_FORMAT);
    assert.deepEqual([before.branches, before.weight, before.status], [0, 1, 'waiting']);
    assert.deepEqual([after.branches, after.weight, after.status, after.chain.tx], [1, 2, 'minted', 'b'.repeat(64)]);
    assert.equal((await t.call('GET', `/books/nft/${nft.token}/metadata`)).text, meta.text);
    assert.equal((await t.call('GET', `/books/nft/${nft.token}/plate.svg`)).text, plate.text);
    // Nothing fixed or changing names the wallet.
    for (const part of ['metadata', 'plate.svg', 'numbers']) {
      assert.ok(!(await t.call('GET', `/books/nft/${nft.token}/${part}`)).text.toLowerCase().includes(w.address.toLowerCase().slice(2)), part + ' names no wallet');
    }
    // What is kept is served, not worked out again: a second fix is ignored, and a new server on the same office
    // (a restart, or a later release that words or draws things differently) answers the same bytes.
    const kept = office.mints.fixed(nft.token);
    assert.deepEqual(office.mints.fix(nft.token, { metadata: '{}', image: '<svg/>', metadataSha256: '0'.repeat(64), imageSha256: '0'.repeat(64) }), kept);
    assert.equal(office.mints.fix('f'.repeat(32), { metadata: '{}', image: '', metadataSha256: '', imageSha256: '' }), null, 'nothing is kept for an NFT that does not exist');
  } finally { await t.close(); }
  const again = await bookServer({ office: createOffice({ dbPath: path.join(dir, 'office.db') }) });
  try {
    assert.equal((await again.call('GET', `/books/nft/${token}/metadata`)).text, metaText);
    assert.equal((await again.call('GET', `/books/nft/${token}/plate.svg`)).text, plateText);
  } finally { await again.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('an NFT generated before its data was fixed gets it when the server starts, and a request that expires takes its data with it', async () => {
  const office = createOffice({ dbPath: ':memory:' });
  const old = office.mints.generate({ book: 'pip-omega', edition: '1', address: ethWallet().address.toLowerCase(), kind: 'eth', parent: null, pass: { hash: passHash(newPass()), uses: 1 } });
  assert.ok('mint' in old);
  assert.equal(office.mints.fixed(old.mint.token), null);
  assert.equal(office.mints.list()[0].metadataSha256, null);
  const t = await bookServer({ office });
  try {
    const kept = office.mints.fixed(old.mint.token);
    assert.match(kept?.metadataSha256 || '', /^[0-9a-f]{64}$/);
    assert.equal(office.mints.list()[0].metadataSha256, kept?.metadataSha256);
    assert.equal(office.mints.prune('2999-01-01T00:00:00.000Z'), 1);
    assert.equal(office.mints.fixed(old.mint.token), null);
  } finally { await t.close(); }
});

test('the owner’s own code for each protected book opens that book for adults, asks no NFT, and rests after many wrong tries', async (ctx) => {
  const { dir, files } = editions(ctx);
  const codes = { maya: 'lamp 7', 'maya-2': 'sea-81', tayo: '5309' }, list = path.join(dir, 'list');
  writeFileSync(list, Object.entries(codes).map(([key, code]) => `${passHash(code)} 0 ${key} own`).join('\n'));
  const passes = loadBookPasses(list) ?? undefined;
  for (const wrong of [`${passHash('x1')} 0 pip-omega own`, `${passHash('64')} 0 tayo own`, `${passHash('one')} 0 maya own\n${passHash('one')} 0 tayo own`]) {
    writeFileSync(list, wrong);
    assert.throws(() => loadBookPasses(list), wrong);
  }
  const t = await bookServer({ booksDir: dir, passes });
  try {
    const open = (/** @type {string} */ pass, more = {}) => t.call('POST', '/books/read', { pass, adult: true, ...more });
    for (const [key, code] of Object.entries(codes)) assert.equal((await open(code, { book: key })).text, files[key].toString());
    assert.equal((await open(codes.maya, { book: 'maya', adult: undefined })).body.reason, 'adult-only');
    assert.deepEqual((await t.call('POST', '/books/unlock', { pass: codes.tayo, book: 'tayo', adult: true })).body, { book: 'tayo', readable: true, mintable: false });
    assert.equal((await t.generate(ethWallet(), { pass: codes.tayo, book: 'tayo' })).status, 403, 'never an NFT');
  } finally { await t.close(); }
});

test('after a hundred wrong tries an own code is refused like a wrong one', async (ctx) => {
  const { dir } = editions(ctx);
  let at = new Date('2026-12-26T10:59:00Z');
  const handled = /** @type {any[]} */ ([]);
  const api = createBookNftApi(/** @type {any} */ ({ office: createOffice({ dbPath: ':memory:' }), send: (/** @type {any} */ _, /** @type {number} */ status) => { handled.push(status); }, bodyOf: async (/** @type {any} */ q) => q.body, tooMany: () => false, now: () => at, passes: new Map([[passHash('5309'), { uses: 0, book: 'tayo', own: true }], [passHash(TAYO), { uses: 0, book: 'tayo' }]]), booksDir: dir }));
  const open = async (/** @type {string} */ pass) => { await api(/** @type {any} */ ({ method: 'POST', body: { pass, adult: true } }), /** @type {any} */ ({}), ['api', 'books', 'unlock']); return handled.pop(); };
  assert.equal(await open('5309'), 200);
  for (let i = 0; i < 100; i++) await open('no' + i);
  assert.deepEqual([await open('5309'), await open(TAYO)], [403, 200], 'a strong invitation still opens');
  at = new Date('2026-12-26T11:00:00Z');
  assert.equal(await open('5309'), 200);
});
