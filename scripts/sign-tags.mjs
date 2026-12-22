// The signed books, in three steps. The private key never touches the server: the owner signs on his own machine.
//
//   1. PREPARE (on the VPS, no key needed):
//      node scripts/sign-tags.mjs prepare --numbers 1-10 --book gaia --location "…" --out /root/batch
//      → /root/batch/to-sign.json: the books to sign, unsigned. Numbers already signed are refused here.
//
//   2. SIGN (on the owner's own machine, from a clone of this repository, with his own key):
//      node scripts/sign-tags.mjs sign /path/to/to-sign.json --key /path/to/owner-key.pem --out signed-batch.json
//      → signed-batch.json. Copy only this file back to the server. The key is never copied anywhere.
//
//   3. RECORD (on the VPS): every signature is checked against SIGN_PUBLIC_KEY (public/config.js), then the
//      ledger (SIGN_LEDGER, default /var/lib/game/signed-books.json) remembers each number, once, ever. Then the
//      QR codes and signed.json are written.
//      node scripts/sign-tags.mjs record signed-batch.json --out /root/batch
//
// Once, on the owner's machine: node scripts/sign-tags.mjs new-key --key /path/to/owner-key.pem
// It prints the public key to paste into SIGN_PUBLIC_KEY in public/config.js. Keep the private file offline,
// in a password manager or on a hardware device, and back it up. Lose it, and no more books can be signed.
import { parseArgs } from 'node:util';
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { qrSvg } from '../public/qr.js';
import { cleanTag, newId, signedText, tagLink, nftMetadata, checkSignature, priceText, SIGNED_EDITION } from '../public/tags.js';
import { SIGN_PUBLIC_KEY, SITES, CURRENT_BOOKS } from '../public/config.js';

/** @type {(text: string) => never} */
const die = (text) => { console.error(text); process.exit(1); };
/** @type {(key: import('node:crypto').KeyObject) => string | undefined} */
const publicOf = (key) => createPublicKey(key).export({ format: 'jwk' }).x; // the raw 32 bytes, base64url

// "1-10,15,99" → [1..10, 15, 99]
/** @param {unknown} text @returns {number[]} */
export function parseNumbers(text) {
  /** @type {Set<number>} */
  const out = new Set();
  for (const part of String(text).split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`"${part}" is not a number or a range like 1-10.`);
    const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])];
    if (a < 1 || b > SIGNED_EDITION.size || a > b) throw new Error(`Signed books are numbered 1 to ${SIGNED_EDITION.size}.`);
    for (let n = a; n <= b; n++) out.add(n);
  }
  if (!out.size) throw new Error('Which numbers? For example --numbers 1-10');
  return [...out].sort((x, y) => x - y);
}

/** @typedef {import('../public/tags.js').Tag & { number: number, signature: string }} SignedBook */
/** @typedef {{ number: number, id: string, book: string, location: string, level: string, made: string }} Draft */

/** Step 1 (server, no key): the unsigned drafts, with ids and dates fixed so the owner signs exactly these. */
/**
 * @param {{ numbers: number[], book: string, location: string, ledger: { signed: Record<string, unknown> }, today?: Date, random?: (n: number) => Uint8Array }} o
 * @returns {Draft[]}
 */
export function prepareBatch({ numbers, book, location, ledger, today = new Date(), random }) {
  if (!CURRENT_BOOKS.some((b) => b.key === book)) throw new Error('Which book? --book ' + CURRENT_BOOKS.map((b) => b.key).join(' or ') + '. Nothing was prepared.');
  const taken = numbers.filter((n) => ledger.signed[n]);
  if (taken.length) throw new Error(`Already signed, and never signed twice: ${taken.join(', ')}. Nothing was prepared.`);
  return numbers.map((number) => ({ number, id: newId(random), book, location, level: SIGNED_EDITION.key, made: today.toISOString().slice(0, 10) }));
}

/** The text the owner's key signs for one draft: the same facts, number and price the page will show. */
/** @param {Draft} d */
const textOf = (d) => signedText(cleanTag({ ...d, signature: 'A'.repeat(86) }));

/** Step 2 (owner's machine): sign each draft with the owner's private key. */
/**
 * @param {Draft[]} drafts @param {import('node:crypto').KeyObject} privateKey
 * @returns {{ number: number, id: string, book: string, location: string, level: string, made: string, signature: string }[]}
 */
export function signBatch(drafts, privateKey) {
  return drafts.map((d) => ({ ...d, signature: sign(null, Buffer.from(textOf(d)), privateKey).toString('base64url') }));
}

/** Step 3 (server, public key only): verify every signature, then record the numbers in the ledger. */
/**
 * @param {{ signed: Record<string, unknown> }} ledger
 * @param {{ number: number, id: string, book: string, location: string, level: string, made: string, signature: string }[]} signed
 * @param {string} publicKey
 * @returns {Promise<SignedBook[]>}
 */
export async function recordBatch(ledger, signed, publicKey) {
  const taken = signed.filter((s) => ledger.signed[s.number]).map((s) => s.number);
  if (taken.length) throw new Error(`Already signed, and never signed twice: ${taken.join(', ')}. Nothing was recorded.`);
  /** @type {SignedBook[]} */
  const books = [];
  for (const s of signed) {
    const book = /** @type {SignedBook} */ (cleanTag({ ...s, signature: s.signature }));
    if (await checkSignature(book, publicKey) !== 'signed') throw new Error(`The signature for number ${s.number} does not check out. Nothing was recorded.`);
    books.push(book);
  }
  for (const b of books) ledger.signed[b.number] = { id: b.id, made: b.made };
  return books;
}

/** @param {string} file @param {unknown} value */
function writeAtomic(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file + '.tmp', JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  renameSync(file + '.tmp', file);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname;
if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  const { values: o, positionals } = parseArgs({ args: rest, allowPositionals: true, options: {
    key: { type: 'string' }, numbers: { type: 'string' }, book: { type: 'string', default: '' }, location: { type: 'string', default: '' },
    site: { type: 'string', default: SITES.crypto }, out: { type: 'string', default: 'signed' }, help: { type: 'boolean', default: false },
  } });
  if (o.help || !command) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n')); process.exit(0); }
  try {
    if (command === 'new-key') {
      const file = path.resolve(String(o.key || ''));
      if (!o.key) die('Give a file for the key: --key /path/to/owner-key.pem (on your own machine, never on the server).');
      if (existsSync(file)) die(`${file} already exists. A second key would make every book signed with the first one look forged: keep the one you have.`);
      const { privateKey } = generateKeyPairSync('ed25519');
      writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
      console.log(`The private key is in ${file}. Keep it offline and backed up. Never copy it to the server or into the repository.`);
      console.log(`Put in public/config.js:  export const SIGN_PUBLIC_KEY = '${publicOf(privateKey)}';`);
    } else if (command === 'prepare') {
      const numbers = parseNumbers(o.numbers || '');
      const ledgerFile = process.env.SIGN_LEDGER || '/var/lib/game/signed-books.json';
      /** @type {{ signed: Record<string, unknown> }} */
      const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, 'utf8')) : { signed: {} };
      const drafts = prepareBatch({ numbers, book: o.book, location: o.location, ledger });
      mkdirSync(o.out, { recursive: true });
      writeAtomic(path.join(o.out, 'to-sign.json'), drafts);
      console.log(`Prepared ${drafts.length} books (${numbers.join(', ')}) in ${path.resolve(o.out, 'to-sign.json')}. Nothing is signed yet: copy that file to your own machine to sign.`);
    } else if (command === 'sign') {
      if (!o.key) die('Give your key: --key /path/to/owner-key.pem');
      const drafts = JSON.parse(readFileSync(positionals[0], 'utf8'));
      const privateKey = createPrivateKey(readFileSync(o.key));
      if (!SIGN_PUBLIC_KEY) die('SIGN_PUBLIC_KEY in public/config.js is empty. Run new-key first and paste the public key there.');
      if (publicOf(privateKey) !== SIGN_PUBLIC_KEY) die('This key is not the one whose public half is in public/config.js. Nothing was signed.');
      const signed = signBatch(drafts, privateKey);
      writeAtomic(o.out, signed);
      console.log(`Signed ${signed.length} books into ${path.resolve(o.out)}. Copy only that file to the server.`);
    } else if (command === 'record') {
      if (!SIGN_PUBLIC_KEY) die('SIGN_PUBLIC_KEY in public/config.js is empty, so nobody could check these signatures.');
      const ledgerFile = process.env.SIGN_LEDGER || '/var/lib/game/signed-books.json';
      /** @type {{ signed: Record<string, { id: string, made: string }> }} */
      const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, 'utf8')) : { signed: {} };
      const books = await recordBatch(ledger, JSON.parse(readFileSync(positionals[0], 'utf8')), SIGN_PUBLIC_KEY);
      // The ledger first: a book is in it before its code exists, so a crash can never let a number be signed twice.
      writeAtomic(ledgerFile, ledger);
      mkdirSync(o.out, { recursive: true });
      for (const b of books) writeFileSync(path.join(o.out, `code-${String(b.number).padStart(2, '0')}-${b.id}.svg`), qrSvg(tagLink(b, o.site), { level: 'M', label: `Signed book ${b.number} of ${SIGNED_EDITION.size}` }));
      writeFileSync(path.join(o.out, 'signed.json'), JSON.stringify(books.map((b) => ({ ...b, link: tagLink(b, o.site), nft: nftMetadata(b, { site: o.site }) })), null, 2) + '\n');
      const left = SIGNED_EDITION.size - Object.keys(ledger.signed).length;
      console.log(`Recorded ${books.length} ${books.length === 1 ? 'book' : 'books'}, ${priceText(books[0])} each, in ${path.resolve(o.out)}. ${left} of ${SIGNED_EDITION.size} left to sign.`);
    } else {
      die(`Unknown step "${command}". Use new-key, prepare, sign or record. Run with --help for the steps.`);
    }
  } catch (error) { die(/** @type {Error} */ (error).message); }
}
