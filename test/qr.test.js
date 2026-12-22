// The QR code maker and the tags that ride in the codes.
// The maker is checked three ways: against numbers printed in the standard and its well-known worked example,
// by its own structure (the fixed patterns every reader looks for), and by reading its codes back with a small
// strict reader written here, module by module, for every version and every level of error correction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { qrCode, qrSvg, capacity, errorCorrection, formatBits, versionBits } from '../public/qr.js';
import { saveInviteQr } from '../public/invite-qr.js';
import { publicLink } from '../public/invite-code.js';
import { newId, newTag, cleanTag, packTag, tagLink, readTag, nftMetadata, priceText, checkSignature, signedText, PRINT_LEVELS, SIGNED_EDITION, TAG_LIMITS } from '../public/tags.js';
import { parseNumbers, prepareBatch, signBatch, recordBatch } from '../scripts/sign-tags.mjs';
// One signed book, the three steps in one go: the owner signs (his key), the server records (public key only).
const signBook = ({ number, book = 'pip-omega', location, privateKey, today }) => {
  const [draft] = prepareBatch({ numbers: [number], book, location, ledger: { signed: {} }, today });
  return cleanTag(signBatch([draft], privateKey)[0]);
};
import { generateKeyPairSync } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// ---------- a strict reader: the standard, read backwards ----------
const LEVEL_OF = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
// Blocks of (all codewords, data codewords) for a version and level, straight from the tables of the standard for
// the versions spelled out here; the others are derived from the maker's own capacity, which the tests pin down.
function read(code) {
  const { size, dark } = code, version = (size - 17) / 4;
  // the format: 15 bits beside the top left finder
  let format = 0;
  const formatAt = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  formatAt.forEach(([x, y], i) => { if (dark(x, y)) format |= 1 << i; });
  // the second copy must say the same
  let again = 0;
  for (let i = 0; i < 8; i++) if (dark(size - 1 - i, 8)) again |= 1 << i;
  for (let i = 8; i < 15; i++) if (dark(8, size - 15 + i)) again |= 1 << i;
  assert.equal(format, again, 'the two copies of the format agree');
  const plain = format ^ 0x5412, level = LEVEL_OF[plain >>> 13], mask = (plain >>> 10) & 7;
  assert.equal(formatBits(level, mask), format, 'the format bits carry their own check');
  // which modules are fixed patterns
  const fixed = new Uint8Array(size * size), fix = (x, y) => { if (x >= 0 && y >= 0 && x < size && y < size) fixed[y * size + x] = 1; };
  for (let i = 0; i < size; i++) { fix(6, i); fix(i, 6); }
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { fix(x, y); fix(size - 1 - x + (x === 8 ? 9 : 0), y); fix(x, size - 1 - y + (y === 8 ? 9 : 0)); }
  for (let i = 0; i < 8; i++) { fix(size - 1 - i, 8); fix(8, size - 1 - i); }
  if (version >= 2) {
    const count = Math.floor(version / 7) + 2, step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2, places = [6];
    for (let at = size - 7; places.length < count; at -= step) places.splice(1, 0, at);
    places.forEach((cy, i) => places.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === count - 1) || (i === count - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fix(cx + dx, cy + dy);
    }));
  }
  if (version >= 7) for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3); fix(a, b); fix(b, a); }
  // the codewords, in the order they were laid
  const bits = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - step : step;
      if (!fixed[y * size + x]) bits.push((dark(x, y) ? 1 : 0) ^ (MASKS[mask](x, y) ? 1 : 0));
    }
  }
  const words = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));
  // deal the codewords back into their blocks
  const total = words.length, dataTotal = capacity(version, level) + (version < 10 ? 2 : 3);
  const table = BLOCK_COUNT[level][version], blocks = table, ecc = (total - dataTotal) / blocks;
  assert.ok(Number.isInteger(ecc), 'error-correction codewords divide evenly among the blocks');
  const short = blocks - (total % blocks), shortData = Math.floor(total / blocks) - ecc;
  const parts = Array.from({ length: blocks }, (_, i) => ({ data: new Array(shortData + (i < short ? 0 : 1)), ecc: new Array(ecc) }));
  let n = 0;
  for (let i = 0; i <= shortData; i++) for (const p of parts) if (i < p.data.length) p.data[i] = words[n++];
  for (let i = 0; i < ecc; i++) for (const p of parts) p.ecc[i] = words[n++];
  // every block must be a whole codeword of the Reed-Solomon code: its error correction is what the data demands
  for (const p of parts) assert.deepEqual(errorCorrection(p.data, ecc), p.ecc, 'a block and its error correction belong together');
  // the text
  const stream = parts.flatMap((p) => p.data).flatMap((w) => Array.from({ length: 8 }, (_, i) => (w >>> (7 - i)) & 1));
  const take = (from, length) => stream.slice(from, from + length).reduce((v, b) => (v << 1) | b, 0);
  assert.equal(take(0, 4), 4, 'byte mode');
  const countBits = version < 10 ? 8 : 16, length = take(4, countBits);
  const bytes = Uint8Array.from({ length }, (_, i) => take(4 + countBits + i * 8, 8));
  return { version, level, mask, text: new TextDecoder().decode(bytes) };
}
// How many blocks each version has at each level (from the standard), kept here on its own so that the reader does
// not simply trust the maker's table.
const BLOCK_COUNT = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

test('the error correction matches the worked example everyone learns from', () => {
  // "HELLO WORLD" at version 1, level M: its sixteen data codewords and the ten that protect them
  assert.deepEqual(errorCorrection([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test('the format and version bits are the ones printed in the standard', () => {
  assert.equal(formatBits('L', 0).toString(2).padStart(15, '0'), '111011111000100');
  assert.equal(formatBits('M', 0).toString(2).padStart(15, '0'), '101010000010010');
  assert.equal(formatBits('Q', 0).toString(2).padStart(15, '0'), '011010101011111');
  assert.equal(formatBits('H', 0).toString(2).padStart(15, '0'), '001011010001001');
  assert.equal(formatBits('M', 5).toString(2).padStart(15, '0'), '100000011001110');
  assert.equal(versionBits(7).toString(2).padStart(18, '0'), '000111110010010100');
  assert.equal(versionBits(40).toString(2).padStart(18, '0'), '101000110001101001');
});

test('how much fits is what the standard says', () => {
  const bytes = { 1: [17, 14, 11, 7], 2: [32, 26, 20, 14], 5: [106, 84, 60, 44], 9: [230, 180, 130, 98], 10: [271, 213, 151, 119], 20: [858, 666, 482, 382], 27: [1465, 1125, 805, 625], 40: [2953, 2331, 1663, 1273] };
  for (const [version, row] of Object.entries(bytes)) 'LMQH'.split('').forEach((level, i) => assert.equal(capacity(+version, level), row[i], `version ${version}, level ${level}`));
});

test('a code has the three finders, the timing lines and the one dark module', () => {
  for (const text of ['A', 'https://gameoflife.digital/', 'x'.repeat(300)]) {
    const c = qrCode(text), n = c.size;
    assert.equal(n, 17 + 4 * c.version);
    for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
        assert.equal(c.dark(ox + x, oy + y), ring !== 2, `finder at ${ox},${oy}`);
      }
    }
    for (let i = 8; i < n - 8; i++) { assert.equal(c.dark(i, 6), i % 2 === 0); assert.equal(c.dark(6, i), i % 2 === 0); }
    assert.equal(c.dark(8, n - 8), true);
    assert.equal(c.dark(-1, 0), false); assert.equal(c.dark(n, n), false);
  }
});

test('every version at every level reads back to the text that went in', () => {
  let seed = 4242; const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const signs = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.~:/?#=&';
  for (let version = 1; version <= 40; version++) for (const level of 'LMQH') {
    const text = Array.from({ length: capacity(version, level) - (version % 3) }, () => signs[Math.floor(random() * signs.length)]).join('');
    const code = qrCode(text, { level });
    assert.equal(code.version, version, `the text fills version ${version} at level ${level}`);
    const back = read(code);
    assert.deepEqual([back.version, back.level, back.mask, back.text], [version, level, code.mask, text]);
  }
});

test('the invitation canvas reads back as the same board with a four-module border', async t => {
  const payload = publicLink({ game: 'comet', seed: 42 });
  const dark = new Set();
  let scale = 0, clicked = false, removed = false;
  const paint = {
    fillRect(x, y, w, h) {
      if (this.fillStyle === '#fff') {
        assert.deepEqual([x, y, w, h], [0, 0, canvas.width, canvas.height]);
        return;
      }
      assert.equal(this.fillStyle, '#000');
      scale ||= w;
      assert.ok(scale > 0 && w === scale && h === scale && !(x % scale || y % scale));
      assert.ok(x >= 4 * scale && y >= 4 * scale && x + w <= canvas.width - 4 * scale && y + h <= canvas.height - 4 * scale);
      dark.add((x / scale - 4) + ',' + (y / scale - 4));
    },
  };
  const canvas = {
    getContext: () => paint,
    toBlob(done, type) { assert.equal(type, 'image/png'); done(new Blob([], {type})); },
  };
  const link = { click() { clicked = true; }, remove() { removed = true; } };
  globalThis.document = { createElement: name => ({canvas, a:link})[name], body: { append(a) { assert.equal(a, link); } } };
  t.after(() => { delete globalThis.document; });
  t.mock.method(URL, 'createObjectURL', () => 'blob:local');
  const revoke = t.mock.method(URL, 'revokeObjectURL', () => {});
  const later = t.mock.method(globalThis, 'setTimeout', () => {});
  await saveInviteQr(payload);
  assert.ok(clicked && removed && scale);
  assert.equal(link.download, 'pip-invitation.png');
  assert.equal(canvas.width, canvas.height);
  const size = canvas.width / scale - 8;
  assert.equal(read({size, dark: (x, y) => dark.has(x + ',' + y)}).text, payload);
  later.mock.calls[0].arguments[0]();
  assert.deepEqual(revoke.mock.calls[0].arguments, [link.href]);
});

test('all eight masks, any language, and the empty text', () => {
  const text = 'život, жизнь, 生命, حياة 🙏❤️';
  for (let mask = 0; mask < 8; mask++) { const code = qrCode(text, { level: 'Q', mask }); assert.equal(code.mask, mask); assert.equal(read(code).text, text); }
  assert.equal(read(qrCode('')).text, '');
  assert.equal(read(qrCode(new Uint8Array([72, 105]))).text, 'Hi');
  assert.equal(qrCode('A', { minVersion: 5 }).version, 5);
});

test('too much text and a wrong level are refused in plain words', () => {
  assert.throws(() => qrCode('x'.repeat(2954), { level: 'L' }), /too long/);
  assert.throws(() => qrCode('x', { level: 'Z' }), /level/);
});

test('the picture is one path on a light square, with a quiet border and a safe label', () => {
  const svg = qrSvg('hello', { label: 'A "code" <for> you & me' });
  const side = qrCode('hello').size + 8;
  assert.match(svg, new RegExp(`^<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"`));
  assert.match(svg, /aria-label="A &quot;code&quot; &lt;for&gt; you &amp; me"/);
  assert.equal((svg.match(/<path /g) || []).length, 1);
  assert.match(qrSvg('hello'), /aria-hidden="true"/);
  // every dark module is in the path exactly once: the path's area is the number of dark modules
  const code = qrCode('hello'); let darks = 0; for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) darks += code.dark(x, y) ? 1 : 0;
  const area = [...svg.matchAll(/h(\d+)v1h-\d+z/g)].reduce((sum, m) => sum + +m[1], 0);
  assert.equal(area, darks);
});

// ---------- tags ----------
const { privateKey: KEY, publicKey } = generateKeyPairSync('ed25519');
const PUBLIC = publicKey.export({ format: 'jwk' }).x;

test('an identifier is five groups of five signs, and never twice the same', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) { const id = newId(); assert.match(id, /^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){4}$/); seen.add(id); }
  assert.equal(seen.size, 2000);
  assert.equal(newId(() => new Uint8Array(16)), '00000-00000-00000-00000-00000');
  assert.equal(newId(() => new Uint8Array(16).fill(255)), 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ');
});

test('the print quality sets the price: 0.50 euro, then ten times more at every level', () => {
  assert.deepEqual(PRINT_LEVELS.map((l) => [l.key, l.price, l.currency]), [['bronze', 0.5, 'EUR'], ['silver', 5, 'EUR'], ['gold', 50, 'EUR']]);
  for (let i = 1; i < PRINT_LEVELS.length; i++) assert.equal(PRINT_LEVELS[i].price, PRINT_LEVELS[i - 1].price * 10);
  assert.deepEqual([SIGNED_EDITION.size, SIGNED_EDITION.price, SIGNED_EDITION.currency], [99, 5000000, 'USD']);
  assert.equal(newTag({ book: 'pip-omega' }).level, 'bronze'); assert.equal(newTag({ book: 'pip-omega' }).price, 0.5);
  assert.equal(newTag({ book: 'pip-omega', level: 'gold' }).price, 50);
  // a price given by hand is ignored: the level decides
  assert.equal(cleanTag({ id: newId(), book: 'pip-omega', level: 'silver', price: 1, currency: 'JPY' }).price, 5);
  assert.equal(cleanTag({ id: newId(), book: 'pip-omega', level: 'silver', price: 1, currency: 'JPY' }).currency, 'EUR');
  assert.throws(() => newTag({ book: 'pip-omega', level: 'platinum' }), /print quality/);
  assert.equal(priceText(newTag({ book: 'pip-omega' })), '0.50 EUR'); assert.equal(priceText(newTag({ book: 'pip-omega', level: 'silver' })), '5 EUR');
  assert.equal(priceText({ price: 5000000, currency: 'USD' }), '5,000,000 USD');
});

test('nobody but the maker makes a signed tag', () => {
  assert.throws(() => newTag({ book: 'pip-omega', level: 'signed' }), /Only the maker/);
  assert.throws(() => cleanTag({ id: newId(), book: 'pip-omega', level: 'signed' }), /number from 1 to 99/);
  assert.throws(() => cleanTag({ id: newId(), book: 'pip-omega', level: 'signed', number: 100, signature: 'A'.repeat(86) }), /number from 1 to 99/);
  assert.throws(() => cleanTag({ id: newId(), book: 'pip-omega', level: 'signed', number: 7 }), /signature/);
});

test('a tag goes into a link and comes back the same, also through a QR code', () => {
  const tag = newTag({ book: 'tayo', location: 'Bookshop on the square', level: 'silver' }, { today: new Date('2026-12-14T10:00:00Z') });
  assert.deepEqual({ ...tag, id: 'x' }, { id: 'x', book: 'tayo', location: 'Bookshop on the square', level: 'silver', price: 5, currency: 'EUR', made: '2026-12-14' });
  const link = tagLink(tag, 'https://gameoflife.digital/');
  assert.match(link, /^https:\/\/gameoflife\.digital\/codes\.html#t=[A-Za-z0-9_-]+$/);
  assert.deepEqual(readTag(link), tag);
  assert.deepEqual(readTag(read(qrCode(link)).text), tag);
});

test('a signed book checks out with the maker’s key, and any change breaks it', async () => {
  const book = signBook({ number: 7, book: 'pip-omega', location: 'Prague shelf', privateKey: KEY, today: new Date('2026-12-14T10:00:00Z') });
  assert.equal(book.price, 5000000); assert.equal(book.number, 7);
  assert.equal(await checkSignature(book, PUBLIC), 'signed');
  const back = readTag(read(qrCode(tagLink(book, 'https://gameoflife.digital'))).text);
  assert.deepEqual(back, book);
  assert.equal(await checkSignature(back, PUBLIC), 'signed');
  // change any fact, the number, or use another key: forged
  for (const changed of [{ ...book, book: 'tayo' }, { ...book, number: 8 }, { ...book, location: 'x' }, { ...book, made: '2027-01-01' }]) assert.equal(await checkSignature(cleanTag(changed), PUBLIC), 'forged');
  const other = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x;
  assert.equal(await checkSignature(book, other), 'forged');
  assert.equal(await checkSignature({ ...book, signature: 'A'.repeat(86) }, PUBLIC), 'forged');
  // no key published yet: it cannot be checked, and is never called signed
  assert.equal(await checkSignature(book, null), 'unchecked');
  assert.equal(await checkSignature(newTag({ book: 'pip-omega' }), PUBLIC), 'unsigned');
  assert.ok(signedText(book).includes('7/99'));
});

test('the signing tool: the server prepares and records, the owner alone signs, each number once ever', async () => {
  assert.deepEqual(parseNumbers('1-3, 7,99'), [1, 2, 3, 7, 99]);
  for (const bad of ['', '0', '100', '5-2', 'a', '1-100']) assert.throws(() => parseNumbers(bad));
  const today = new Date('2026-12-14T10:00:00Z');
  // the server side: prepare needs no key at all, and refuses a number already in the ledger
  const drafts = prepareBatch({ numbers: [1, 2], book: 'pip-omega', location: 'Shelf', ledger: { signed: {} }, today });
  assert.equal(drafts.length, 2);
  assert.throws(() => prepareBatch({ numbers: [2], book: 'pip-omega', location: 'y', ledger: { signed: { 2: {} } }, today }), /never signed twice/);
  // the owner side: signs with his own key; the draft is not changed by signing
  const signed = signBatch(drafts, KEY);
  // the server side: records only when every signature checks with the public key; a forged one is refused
  const ledger = { signed: {} };
  const books = await recordBatch(ledger, signed, PUBLIC);
  assert.deepEqual(books.map((b) => b.number), [1, 2]);
  assert.deepEqual(Object.keys(ledger.signed), ['1', '2']);
  await assert.rejects(recordBatch({ signed: {} }, [{ ...signed[0], book: 'tayo' }], PUBLIC), /does not check out/);
  await assert.rejects(recordBatch({ signed: { 1: {} } }, [signed[0]], PUBLIC), /never signed twice/);
  // another key cannot pass as the owner's
  const other = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x;
  await assert.rejects(recordBatch({ signed: {} }, signed, other), /does not check out/);
  // the script itself: the server commands run without any private key file, and sign refuses with no published key
  const dir = mkdtempSync(path.join(tmpdir(), 'signed-'));
  const script = new URL('../scripts/sign-tags.mjs', import.meta.url).pathname;
  const env = { ...process.env, SIGN_LEDGER: path.join(dir, 'ledger.json') };
  // no book chosen, or a title of one's own: refused, nothing prepared
  assert.throws(() => execFileSync(process.execPath, [script, 'prepare', '--numbers', '1-2', '--out', dir], { env, stdio: 'pipe' }), /Which book/);
  assert.throws(() => execFileSync(process.execPath, [script, 'prepare', '--numbers', '1-2', '--book', 'My own title', '--out', dir], { env, stdio: 'pipe' }), /Which book/);
  execFileSync(process.execPath, [script, 'prepare', '--numbers', '1-2', '--book', 'pip-omega', '--out', dir], { env, stdio: 'pipe' });
  assert.equal(readdirSync(dir).includes('to-sign.json'), true);
  assert.equal(readdirSync(dir).includes('ledger.json'), false); // preparing records nothing
  const keyFile = path.join(dir, 'owner.pem');
  execFileSync(process.execPath, [script, 'new-key', '--key', keyFile], { stdio: 'pipe' });
  assert.throws(() => execFileSync(process.execPath, [script, 'new-key', '--key', keyFile], { stdio: 'pipe' }), /already exists/);
  assert.throws(() => execFileSync(process.execPath, [script, 'sign', path.join(dir, 'to-sign.json'), '--key', keyFile, '--out', path.join(dir, 's.json')], { env, stdio: 'pipe' }), /SIGN_PUBLIC_KEY/);
  assert.equal(readdirSync(dir).includes('s.json'), false);
});

test('a code made by a stranger is only ever text: anything that is not a tag reads as nothing', () => {
  for (const bad of ['', 'hello', 'https://example.com/', '#t=', '#t=%%%', '#t=' + 'A'.repeat(40), '#t=' + btoa(JSON.stringify({ v: 1, i: '00000-00000-00000-00000-00000' })), '#t=' + btoa('[1,2,3]'), '#t=' + btoa(JSON.stringify({ v: 2, i: '<script>alert(1)</script>', q: 'bronze' })), '#t=' + btoa(JSON.stringify({ v: 2, i: '00000-00000-00000-00000-00000', q: 'diamond' })), '#t=' + btoa(JSON.stringify({ v: 2, i: '00000-00000-00000-00000-00000', q: 'signed' })), '#t=' + 'A'.repeat(3000)]) assert.equal(readTag(bad), null, bad.slice(0, 30));
  const odd = readTag('#t=' + packTag({ id: '00000-00000-00000-00000-00000', book: 'pip-omega', location: '<img src=x onerror=alert(1)>' }));
  assert.equal(odd.location, '<img src=x onerror=alert(1)>'); assert.equal(odd.book, 'pip-omega');
  // a code naming a book that is not in the catalogue, or carrying a typed title instead, is not one of ours
  assert.equal(readTag('#t=' + btoa(JSON.stringify({ v: 3, i: '00000-00000-00000-00000-00000', b: 'my-own-title', q: 'bronze' }))), null);
  assert.equal(readTag('#t=' + btoa(JSON.stringify({ v: 2, i: '00000-00000-00000-00000-00000', n: 'Any title', q: 'bronze' }))), null);
  assert.throws(() => newTag({ location: 'x' }), /Choose one of the books/);
  assert.throws(() => newTag({ book: 'The Little Book of Pip' }), /Choose one of the books/);
  assert.equal(newTag({ book: 'pip-omega', location: 'x'.repeat(500) }).location.length, TAG_LIMITS.location);
});

test('the same facts in the shape an NFT reads, for the maker’s server to mint', () => {
  const book = signBook({ number: 12, book: 'tayo', location: 'Gallery wall', privateKey: KEY, today: new Date('2026-12-14T10:00:00Z') });
  const meta = nftMetadata(book, { site: 'https://gameoflife.digital' });
  assert.equal(meta.name, 'Tayo - Book III Handbook · 12/99');
  assert.equal(meta.external_url, tagLink(book, 'https://gameoflife.digital'));
  assert.deepEqual(meta.attributes.map((a) => [a.trait_type, a.value]), [['Book', 'Tayo - Book III Handbook'], ['Book key', 'tayo'], ['Book page', 'https://gameoflife.digital/books.html#tayo'], ['Identifier', book.id], ['Print quality', 'Signed'], ['Signed copy', 12], ['Location', 'Gallery wall'], ['Price', 5000000], ['Currency', 'USD'], ['Made', '2026-12-14']]);
  assert.equal(nftMetadata(cleanTag({ id: book.id, book: 'pip-omega', level: 'gold' })).attributes.find((a) => a.trait_type === 'Price').value, 50);
});
