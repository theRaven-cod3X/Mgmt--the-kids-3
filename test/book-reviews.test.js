// Reviews of the books: written by a grown-up after the riddle or with a code, seen by nobody until the owner shows them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { publicKeyFor, addressOf, personalHash, signHash } from '../server/eth.js';
import { createOffice } from '../server/office.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { newPass, passHash } from '../server/book-nfts.js';
import { PIP_PUZZLE } from '../server/book-shelf.js';
import { reviewErased, REVIEW_WAITS } from '../public/office-view.js';
import * as page from '../public/book-reviews.js';
import { word } from '../public/book-quiz.js';
import { cleanReview, REVIEW_WORDS, WAITING_DAYS, WAITING_MOST } from '../server/book-reviews.js';

function ethWallet() {
  const key = randomBytes(32);
  return { address: addressOf(publicKeyFor(key)), sign: (/** @type {string} */ message) => '0x' + signHash(personalHash(message), key).toString('hex') };
}
const owner = ethWallet(), stranger = ethWallet(), FAMILY = newPass(), TAYO = newPass();

async function reviewServer() {
  const office = createOffice({ dbPath: ':memory:' });
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, officeDomain: 'gameoflife.digital', owners: [owner.address], office,
    bookPasses: new Map([[passHash(FAMILY), { uses: 50, book: null }], [passHash(TAYO), { uses: 0, book: 'tayo' }]]) });
  await new Promise((resolve) => server.listen(0, () => resolve(null)));
  const base = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/api`;
  /** @param {string} method @param {string} p @param {unknown} [body] @param {string} [token] */
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, body: text.startsWith('{') ? JSON.parse(text) : null };
  };
  /** @param {ReturnType<typeof ethWallet>} w */
  const signIn = async (w) => {
    const c = (await call('POST', '/office/challenge', { address: w.address })).body;
    return call('POST', '/office/session', { nonce: c.nonce, signature: w.sign(c.message) });
  };
  return { office, call, signIn, close: () => new Promise((resolve) => server.close(() => resolve(null))) };
}

test('a review is plain text with one to five stars, and carries no link, address or phone number', () => {
  assert.deepEqual(cleanReview({ stars: 5, words: '  We read it\n twice.\u202E  ', language: 'sk' }), { stars: 5, words: 'We read it twice.', language: 'sk' });
  assert.deepEqual(cleanReview({ stars: 1, words: 'Too short for us', language: 'CAT' }), { stars: 1, words: 'Too short for us', language: 'en' });
  assert.equal(/** @type {{ language?: string }} */ (cleanReview({ stars: 3, words: 'Good', language: 'xx' })).language, 'en', 'only a language the game or a book has');
  assert.equal(/** @type {{ language?: string }} */ (cleanReview({ stars: 3, words: 'Good', language: 'ta' })).language, 'ta', 'a language only the books have');
  assert.equal(/** @type {{ words?: string }} */ (cleanReview({ stars: 5, words: '\u200Cمی\u200Cخواهم 👨\u200D👩\u200D👧\u200D' })).words, 'می\u200Cخواهم 👨\u200D👩\u200D👧', 'the joiners inside words and emoji stay');
  assert.equal(/** @type {{ reason?: string }} */ (cleanReview({ stars: 3, words: '\u200C\u200D\u202E' })).reason, 'words', 'invisible signs alone are no words');
  for (const stars of [0, 6, 2.5, '5', null, undefined]) assert.equal(/** @type {{ reason?: string }} */ (cleanReview({ stars, words: 'Good' })).reason, 'stars', String(stars));
  for (const words of ['', '   ', 7, null, 'x'.repeat(REVIEW_WORDS + 1)]) assert.equal(/** @type {{ reason?: string }} */ (cleanReview({ stars: 3, words })).reason, 'words', String(words).slice(0, 12));
  assert.equal('words' in cleanReview({ stars: 3, words: 'ž'.repeat(REVIEW_WORDS) }), true, 'letters count, not bytes');
  for (const words of ['see https://example.org', 'www.example.org is better', 'write me: someone@example.org', 'buy at example.com now', 'call +421 900 123 456', 'ring 0900-123-456']) {
    assert.equal(/** @type {{ reason?: string }} */ (cleanReview({ stars: 3, words })).reason, 'contact', words);
  }
  assert.equal('words' in cleanReview({ stars: 4, words: 'For ages 3 to 99, all 66 pages. Read in 2026.' }), true, 'ordinary numbers are fine');
});

test('written after the riddle by a grown-up, a review waits; the owner shows, hides and erases it', async () => {
  const t = await reviewServer();
  try {
    const review = { pass: PIP_PUZZLE, book: 'pip-pets', adult: true, stars: 5, words: 'Our dog listened to every page.', language: 'de' };
    assert.equal((await t.call('POST', '/books/reviews', { ...review, adult: undefined })).status, 403, 'grown-ups only');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, pass: '7<6' })).status, 403, 'the riddle comes first');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, pass: undefined })).status, 403);
    assert.equal((await t.call('POST', '/books/reviews', { ...review, book: 'tayo' })).status, 403, 'the riddle opens Pip’s books only');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, pass: FAMILY, book: undefined })).status, 400, 'a code for every book needs a book chosen');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, pass: FAMILY, book: 'gaia' })).status, 400, 'a book nobody can choose any more');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, book: 'pip-sketches' })).status, 404, 'a book with nothing to read yet');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, stars: 9 })).body.reason, 'stars');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, words: 'visit www.example.org' })).body.reason, 'contact');
    assert.deepEqual(t.office.reviews.counts(), { waiting: 0, shown: 0 }, 'nothing refused is kept');

    assert.deepEqual((await t.call('POST', '/books/reviews', review)).body, { book: 'pip-pets', status: 'waiting' });
    assert.equal((await t.call('POST', '/books/reviews', { pass: TAYO, adult: true, stars: 4, words: 'A careful handbook.' })).body.book, 'tayo', 'a code names its own book');
    assert.equal((await t.call('POST', '/books/reviews', { ...review, pass: FAMILY, book: 'pip-pets', stars: 2, words: 'Not for cats.' })).status, 201);
    assert.deepEqual((await t.call('GET', '/books/reviews/pip-pets')).body, { book: 'pip-pets', count: 0, average: null, reviews: [] }, 'nobody reads a waiting review');
    assert.equal((await t.call('GET', '/books/reviews/gaia')).status, 404);
    assert.equal((await t.call('GET', '/books/reviews')).status, 404);

    // The owner's list. Nobody else gets it.
    assert.equal((await t.call('GET', '/office/reviews')).status, 401);
    assert.equal((await t.signIn(stranger)).status, 403);
    const token = (await t.signIn(owner)).body.token;
    const list = (await t.call('GET', '/office/reviews', undefined, token)).body;
    assert.deepEqual(list.counts, { waiting: 3, shown: 0 });
    assert.deepEqual(list.waiting.map((/** @type {{ book: string }} */ r) => r.book).sort(), ['pip-pets', 'pip-pets', 'tayo']);
    assert.deepEqual(Object.keys(list.waiting[0]).sort(), ['at', 'book', 'decidedAt', 'id', 'language', 'stars', 'status', 'words'], 'nothing about the writer');
    const [five, two] = [5, 2].map((stars) => list.waiting.find((/** @type {{ stars: number }} */ r) => r.stars === stars).id);

    assert.equal((await t.call('POST', '/office/reviews/' + five, { action: 'show' })).status, 401);
    assert.equal((await t.call('POST', '/office/reviews/' + five, { action: 'publish' }, token)).status, 400);
    assert.equal((await t.call('POST', '/office/reviews/' + 'f'.repeat(24), { action: 'show' }, token)).status, 404);
    assert.equal((await t.call('POST', '/office/reviews/' + five, { action: 'show' }, token)).body.status, 'shown');
    assert.equal((await t.call('POST', '/office/reviews/' + two, { action: 'show' }, token)).body.status, 'shown');
    const open = (await t.call('GET', '/books/reviews/pip-pets')).body;
    assert.deepEqual([open.count, open.average], [2, 3.5]);
    assert.deepEqual(open.reviews.find((/** @type {{ id: string }} */ r) => r.id === five),
      { id: five, day: new Date().toISOString().slice(0, 10), stars: 5, words: 'Our dog listened to every page.', language: 'de' });
    assert.deepEqual((await t.call('GET', '/books/reviews/tayo')).body.reviews, [], 'another book’s waiting review stays unseen');

    assert.equal((await t.call('POST', '/office/reviews/' + two, { action: 'hide' }, token)).body.status, 'waiting');
    assert.deepEqual((await t.call('GET', '/books/reviews/pip-pets')).body.reviews.map((/** @type {{ id: string }} */ r) => r.id), [five]);
    assert.deepEqual((await t.call('POST', '/office/reviews/' + five, { action: 'erase' }, token)).body, { id: five, status: 'erased' });
    assert.equal(t.office.reviews.get(five), null, 'the words are gone');
    assert.deepEqual((await t.call('GET', '/books/reviews/pip-pets')).body, { book: 'pip-pets', count: 0, average: null, reviews: [] });
  } finally { await t.close(); }
});

test('only so many reviews wait at once, and one that waited too long is erased unseen', () => {
  let at = new Date('2026-12-23T10:00:00Z');
  const office = createOffice({ dbPath: ':memory:', now: () => at });
  try {
    const review = { book: 'pip-little', language: 'en', stars: 4, words: 'Lovely.' };
    const first = office.reviews.add(review);
    assert.ok(first);
    office.reviews.decide(first.id, 'shown');
    for (let i = 0; i < WAITING_MOST; i++) assert.ok(office.reviews.add(review), String(i));
    assert.equal(office.reviews.add(review), false, 'the owner’s list is full');
    assert.deepEqual(office.reviews.counts(), { waiting: WAITING_MOST, shown: 1 });
    at = new Date(at.getTime() + (WAITING_DAYS - 1) * 86_400_000);
    office.reviews.decide(first.id, 'waiting');
    at = new Date(at.getTime() + 2 * 86_400_000);
    assert.deepEqual(office.reviews.list('waiting').map((r) => r.id), [first.id], 'one the owner hid waits again from that day');
    office.reviews.decide(first.id, 'shown');
    assert.deepEqual(office.reviews.list('waiting'), []);
    assert.deepEqual(office.reviews.counts(), { waiting: 0, shown: 1 }, 'a shown review stays');
    assert.ok(office.reviews.add(review));
  } finally { office.close(); }
});

test('the pages know the server’s limits, and count letters as the server does', () => {
  assert.equal(page.REVIEW_WORDS, REVIEW_WORDS);
  assert.equal(REVIEW_WAITS, WAITING_DAYS);
  assert.equal(reviewErased({ at: '2026-12-23T10:00:00.000Z', decidedAt: null }), '2027-03-23');
  assert.equal(reviewErased({ at: '2026-12-23T10:00:00.000Z', decidedAt: '2026-12-25T10:00:00.000Z' }), '2027-03-25', 'a hidden one waits from the day it was hidden');
  for (const words of ['  We read it\n twice.  ', 'ž'.repeat(REVIEW_WORDS), '👩 reads']) {
    assert.equal(page.reviewLength(words), [.../** @type {{ words: string }} */ (cleanReview({ stars: 3, words })).words].length);
  }
});

test('the bookshelf takes only a list of reviews, and every refusal says what to change', () => {
  const review = { id: 'a', day: '2026-12-23', stars: 5, words: 'Good.', language: 'de' };
  assert.deepEqual(page.shownReviews({ book: 'tayo', count: 1, average: 5, reviews: [review] }), { count: 1, average: 5, reviews: [review] });
  assert.deepEqual(page.shownReviews({ count: 0, average: null, reviews: [] }), { count: 0, average: null, reviews: [] });
  assert.deepEqual(page.shownReviews({ count: 2, average: 4, reviews: [{ ...review, stars: 9 }, { ...review, words: null }, null] }).reviews, []);
  for (const bad of [null, {}, { count: '1', average: 5, reviews: [] }, { count: 1, average: null, reviews: [] }, { count: 1, average: 5 }]) assert.throws(() => page.shownReviews(bad));
  for (const [status, reason, says] of /** @type {const} */ ([[400, 'stars', 'reviewPickStars'], [400, 'words', 'reviewEmpty'], [400, 'contact', 'reviewContact'],
    [429, 'full', 'reviewFull'], [429, undefined, 'wait'], [403, 'adult-only', 'adult'], [404, 'missing', 'missing'], [502, undefined, 'reviewLost']])) {
    assert.equal(page.reviewProblem(status, reason), word(says), String(reason));
  }
});
