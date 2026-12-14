// The signed books: only the maker's server makes them. Run this on the VPS, as root, never anywhere else.
//
// Once, to make the maker's key (the private half never leaves the server; the public half goes into the game):
//   node scripts/sign-tags.mjs --new-key /etc/game/sign-key.pem
//   → put the printed public key in SIGN_PUBLIC_KEY (public/config.js), and SIGN_KEY_FILE=/etc/game/sign-key.pem
//     in /etc/game/game.env
//
// Then, to sign books (numbers 1 to 99, each only once, ever):
//   set -a; . /etc/game/game.env; set +a
//   node scripts/sign-tags.mjs --numbers 1-10 --name "The Little Book of Pip" --location "…" --out /root/signed
//
// Each signed book gets a QR code (code-NN-ID.svg) and its line in signed.json, with the facts an NFT is minted
// from. The ledger (SIGN_LEDGER, by default /var/lib/game/signed-books.json) remembers every number already
// signed, so no number is signed twice and there are never more than 99. Keep the ledger and the key in the
// server's backups; lose the key and no more books can be signed with it.
import { parseArgs } from 'node:util';
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { qrSvg } from '../public/qr.js';
import { cleanTag, newId, signedText, tagLink, nftMetadata, checkSignature, priceText, SIGNED_EDITION } from '../public/tags.js';
import { SIGN_PUBLIC_KEY, SITES } from '../public/config.js';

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
// One signed book: its tag, signed with the maker's private key.
/**
 * @param {{ number: number, name: string, location: string, privateKey: import('node:crypto').KeyObject,
 *   today?: Date, random?: (n: number) => Uint8Array }} book
 * @returns {SignedBook}
 */
export function signBook({ number, name, location, privateKey, today = new Date(), random }) {
  const draft = { id: newId(random), name, location, level: SIGNED_EDITION.key, made: today.toISOString().slice(0, 10), number, signature: 'A'.repeat(86) };
  const base = cleanTag(draft);
  const signature = sign(null, Buffer.from(signedText(base)), privateKey).toString('base64url');
  return /** @type {SignedBook} */ (cleanTag({ ...base, signature })); // a signed book keeps its number and signature
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname;
if (isMain) {
  const { values: o } = parseArgs({ options: {
    'new-key': { type: 'string' }, numbers: { type: 'string' }, name: { type: 'string', default: '' }, location: { type: 'string', default: '' },
    site: { type: 'string', default: SITES.crypto }, out: { type: 'string', default: 'signed' }, help: { type: 'boolean', default: false },
  } });
  if (o.help) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n')); process.exit(0); }
  try {
    if (o['new-key']) {
      const file = path.resolve(o['new-key']);
      if (existsSync(file)) die(`${file} already exists. A second key would make every book signed with the first one look forged: keep the one you have.`);
      const { privateKey } = generateKeyPairSync('ed25519');
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
      console.log(`The private key is in ${file} (readable by root only). Never copy it anywhere else, and never into the repository.`);
      console.log(`Add to /etc/game/game.env:   SIGN_KEY_FILE=${file}`);
      console.log(`Put in public/config.js:     export const SIGN_PUBLIC_KEY = '${publicOf(privateKey)}';`);
      process.exit(0);
    }
    const keyFile = process.env.SIGN_KEY_FILE;
    if (!keyFile) die('SIGN_KEY_FILE is not set. It lives in /etc/game/game.env: run  set -a; . /etc/game/game.env; set +a  first.');
    const privateKey = createPrivateKey(readFileSync(keyFile));
    if (!SIGN_PUBLIC_KEY) die('SIGN_PUBLIC_KEY in public/config.js is empty, so nobody could check these signatures. Put the public key there first (it was printed by --new-key).');
    if (publicOf(privateKey) !== SIGN_PUBLIC_KEY) die('This key is not the one whose public half is in public/config.js. Nothing was signed.');
    const numbers = parseNumbers(o.numbers || '');
    const ledgerFile = process.env.SIGN_LEDGER || '/var/lib/game/signed-books.json';
    /** @type {{ signed: Record<string, { id: string, made: string }> }} */
    const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, 'utf8')) : { signed: {} };
    const taken = numbers.filter((n) => ledger.signed[n]);
    if (taken.length) die(`Already signed, and never signed twice: ${taken.join(', ')}. Nothing was signed.`);
    const books = numbers.map((number) => signBook({ number, name: o.name, location: o.location, privateKey }));
    for (const b of books) if (await checkSignature(b, SIGN_PUBLIC_KEY) !== 'signed') die('A signature did not check out. Nothing was signed.');
    // The ledger first: a book is in it before its code exists, so a crash can never let a number be signed twice.
    for (const b of books) ledger.signed[b.number] = { id: b.id, made: b.made };
    mkdirSync(path.dirname(ledgerFile), { recursive: true });
    writeFileSync(ledgerFile + '.tmp', JSON.stringify(ledger, null, 2) + '\n', { mode: 0o600 }); renameSync(ledgerFile + '.tmp', ledgerFile);
    mkdirSync(o.out, { recursive: true });
    for (const b of books) writeFileSync(path.join(o.out, `code-${String(b.number).padStart(2, '0')}-${b.id}.svg`), qrSvg(tagLink(b, o.site), { level: 'M', label: `Signed book ${b.number} of ${SIGNED_EDITION.size}` }));
    writeFileSync(path.join(o.out, 'signed.json'), JSON.stringify(books.map((b) => ({ ...b, link: tagLink(b, o.site), nft: nftMetadata(b, { site: o.site }) })), null, 2) + '\n');
    const left = SIGNED_EDITION.size - Object.keys(ledger.signed).length;
    console.log(`Signed ${books.length} ${books.length === 1 ? 'book' : 'books'} (${numbers.join(', ')}), ${priceText(books[0])} each, in ${path.resolve(o.out)}. ${left} of ${SIGNED_EDITION.size} left to sign.`);
  } catch (error) { die(/** @type {Error} */ (error).message); }
}
