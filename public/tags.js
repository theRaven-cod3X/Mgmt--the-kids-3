// A tag: one unique identifier and the facts about the printed copy it is stuck on (which book it is, where it is,
// its print quality and its price), small enough to ride inside a QR code. The book is chosen from the catalogue
// (BOOKS in config.js): nobody types a title. No database is asked: the tag carries everything
// itself, and the page that reads it never sends it anywhere.
//
// The price is never typed: the print quality decides it. The cheapest level costs 0.50 euro and each next level
// costs ten times more (PRINT_LEVELS). "Signed" is not one of those levels: a signed book carries the maker's own
// signature, which only the owner can make with his own key (scripts/sign-tags.mjs, offline; the server only records and checks).
// There are 99 signed books (SIGNED_EDITION). A tag that says "signed" without a signature that checks out against
// the maker's public key (SIGN_PUBLIC_KEY in config.js) is shown as not signed.
//
//   newTag({ book, location, level })  → a tag with a fresh identifier and the price of its level
//   tagLink(tag, site)   → the address a QR code holds; the tag sits after the # and so never reaches a server
//   readTag(text)        → the tag in a link (or in the bare code after the #), or null when it is not one
//   checkSignature(tag, publicKey) → 'signed' | 'forged' | 'unchecked' (no key yet) | 'unsigned'
//   nftMetadata(tag)     → the same facts in the shape NFT marketplaces and cw721 contracts read (used by the server)
//
// What a tag cannot do: prove that it is the only one. A QR code can be photographed and printed again. Who owns
// a book, and whether it was sold twice, is for the chain (the NFT, made by the owner's chain) to say.

/**
 * A clean tag. A signed book also carries its number in the edition and the maker's signature.
 * @typedef {object} Tag
 * @property {string} id
 * @property {string} book the book's key in BOOKS
 * @property {string} location
 * @property {string} level
 * @property {number} price
 * @property {string} currency
 * @property {string} made a day, YYYY-MM-DD, or ''
 * @property {number} [number]
 * @property {string} [signature]
 */
/** @typedef {{ key: string, name: string, price: number, currency: string, size?: number }} PrintLevel */
/** What a tag may be made from, before it is checked. @typedef {{ id?: unknown, book?: unknown, location?: unknown, level?: unknown, made?: unknown, number?: unknown, signature?: unknown }} TagFacts */
/** @typedef {'signed' | 'forged' | 'unchecked' | 'unsigned'} Seal */
import { BOOKS, CURRENT_BOOKS } from './config.js';

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 32 signs with no I, L, O or U, so nothing is misread
export const TAG_VERSION = 3; // 3: a tag names a book from the catalogue instead of carrying a typed title
export const TAG_LIMITS = { location: 80 };
/** The book a key names, or null. @param {unknown} key */
export const bookOf = (key) => BOOKS.find((b) => b.key === key) || null;
/** The title to show for a tag. @param {{ book: string }} tag */
export const titleOf = (tag) => (bookOf(tag.book) || { title: tag.book }).title;

// The print levels, cheapest first. The first costs 0.50 euro, and every level after it ten times the one before.
// To add a level, add a name: its price follows by itself.
export const BASE_PRICE = 0.5, LEVEL_FACTOR = 10, LEVEL_CURRENCY = 'EUR';
export const PRINT_LEVELS = ['Bronze', 'Silver', 'Gold'].map((name, i) => ({ key: name.toLowerCase(), name, price: BASE_PRICE * LEVEL_FACTOR ** i, currency: LEVEL_CURRENCY }));
// The signed books: 99 of them, numbered 1 to 99, each signed by the maker. Their price is the owner's figure.
export const SIGNED_EDITION = { key: 'signed', name: 'Signed', size: 99, price: 5000000, currency: 'USD' };
/** @param {string} key @returns {PrintLevel | null} */
export const levelOf = (key) => PRINT_LEVELS.find((l) => l.key === key) || (key === SIGNED_EDITION.key ? SIGNED_EDITION : null);

// 125 random bits from the device, written as five groups of five signs. Make a billion tags, and the chance that
// any two of them are the same is about one in a hundred billion billion.
/** @param {(n: number) => Uint8Array} [random] @returns {string} */
export function newId(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(16);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let id = '';
  for (let i = 0; i < 25; i++) id += LETTERS[parseInt(bits.slice(i * 5, i * 5 + 5), 2)] + (i % 5 === 4 && i < 24 ? '-' : '');
  return id;
}
const ID_SHAPE = /^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){4}$/;
const SIG_SHAPE = /^[A-Za-z0-9_-]{86}$/; // an Ed25519 signature: 64 bytes, base64url
/** @param {unknown} text @param {number} max */
// Control characters become spaces; invisible format characters (such as the one that reverses text) are dropped.
const tidy = (text, max) => String(text ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);

// Check and clean what a tag may hold. The price and currency always come from the level, whatever was given.
// Returns the tag, or throws with a plain reason.
/** @param {TagFacts} facts @returns {Tag} */
export function cleanTag({ id, book, location = '', level = PRINT_LEVELS[0].key, made = '', number = null, signature = null }) {
  if (!ID_SHAPE.test(String(id))) throw new Error('The identifier is not in the right shape.');
  const l = levelOf(String(level));
  if (!l) throw new Error('The print quality must be one of: ' + PRINT_LEVELS.map((x) => x.name).join(', ') + '.');
  if (!CURRENT_BOOKS.some((b) => b.key === book)) throw new Error('Choose one of the books: ' + CURRENT_BOOKS.map((b) => b.title).join(', ') + '.');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(made)) ? String(made) : '';
  /** @type {Tag} */
  const tag = { id: String(id), book: String(book), location: tidy(location, TAG_LIMITS.location), level: l.key, price: l.price, currency: l.currency, made: day };
  if (l.key !== SIGNED_EDITION.key) return tag;
  // a signed book: its number in the edition, and the maker's signature (checked separately, with his public key)
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1 || n > SIGNED_EDITION.size) throw new Error(`A signed book has a number from 1 to ${SIGNED_EDITION.size}.`);
  if (!SIG_SHAPE.test(String(signature))) throw new Error('A signed book carries the maker’s signature.');
  return { ...tag, number: n, signature: String(signature) };
}
// Anyone can make a tag of a print level. A signed one is never made here: only the owner signs, offline.
/**
 * @param {{ book?: string, location?: string, level?: string }} [facts]
 * @param {{ today?: Date, random?: (n: number) => Uint8Array }} [options]
 * @returns {Tag}
 */
export function newTag(facts = {}, { today = new Date(), random } = {}) {
  if (facts.level === SIGNED_EDITION.key) throw new Error('Only the maker can sign. Signed books are made on his server.');
  return cleanTag({ book: facts.book, location: facts.location, level: facts.level || PRINT_LEVELS[0].key, id: newId(random), made: today.toISOString().slice(0, 10) });
}

// ---------- the signature ----------
// What the maker signs: every fact of the tag, in a fixed order, so changing any one of them breaks the signature.
/** @param {Tag} t @returns {string} */
export const signedText = (t) => ['violent-night-tag', TAG_VERSION, t.id, t.book, t.location, t.level, t.price, t.currency, t.made, `${t.number}/${SIGNED_EDITION.size}`].join('\n');
/** @param {Uint8Array} bytes */
const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** @param {string} text */
const fromBase64Url = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// 'signed': the maker's signature checks out. 'forged': it says signed, and it is not. 'unchecked': there is no
// public key to check with yet (or this browser cannot check Ed25519). 'unsigned': a tag of a print level.
/** @param {Tag} tag @param {string | null | undefined} publicKey @returns {Promise<Seal>} */
export async function checkSignature(tag, publicKey) {
  if (tag.level !== SIGNED_EDITION.key) return 'unsigned';
  if (!publicKey || !globalThis.crypto || !crypto.subtle) return 'unchecked';
  let key;
  try { key = await crypto.subtle.importKey('raw', fromBase64Url(publicKey), { name: 'Ed25519' }, false, ['verify']); } catch { return 'unchecked'; }
  try { return (await crypto.subtle.verify({ name: 'Ed25519' }, key, fromBase64Url(/** @type {string} */ (tag.signature)), new TextEncoder().encode(signedText(tag)))) ? 'signed' : 'forged'; } catch { return 'forged'; }
}

// ---------- in and out of a QR code ----------
// Short names inside the code keep it small, and a small code is easier to scan. Empty facts are left out; the
// price is not carried at all, because the level decides it.
/** @param {TagFacts} tag @returns {string} */
export function packTag(tag) {
  const t = cleanTag(tag);
  const short = { v: TAG_VERSION, i: t.id, b: t.book, ...(t.location ? { l: t.location } : {}), q: t.level, ...(t.made ? { d: t.made } : {}), ...(t.number ? { e: t.number, s: t.signature } : {}) };
  return toBase64Url(new TextEncoder().encode(JSON.stringify(short)));
}
/** @type {(tag: TagFacts, site?: string) => string} */
export const tagLink = (tag, site = '') => `${String(site).replace(/\/+$/, '')}/codes.html#t=${packTag(tag)}`;
// Read a tag back from a link, from what follows the #, or from the bare code. Anything else gives null: a code
// made by a stranger is only ever text to this page, never something to run.
/** @param {unknown} text @returns {Tag | null} */
export function readTag(text) {
  try {
    const code = String(text).trim().replace(/^.*#/, '').replace(/^t=/, '');
    if (!/^[A-Za-z0-9_-]{20,2000}$/.test(code)) return null;
    const short = /** @type {Record<string, unknown> | null} */ (JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(code))));
    if (!short || typeof short !== 'object' || short.v !== TAG_VERSION) return null;
    return cleanTag({ id: short.i, book: short.b, location: short.l, level: short.q, made: short.d, number: short.e ?? null, signature: short.s ?? null });
  } catch { return null; }
}

// The same facts in the shape NFT marketplaces and CosmWasm cw721 contracts read. Only the owner's chain mints.
/** @param {TagFacts} tag @param {{ site?: string }} [options] */
export function nftMetadata(tag, { site = '' } = {}) {
  const t = cleanTag(tag), l = /** @type {PrintLevel} */ (levelOf(t.level)); // a clean tag's level always exists
  return {
    name: `${titleOf(t)}${t.number ? ` · ${t.number}/${SIGNED_EDITION.size}` : ''}`,
    description: t.number ? `One of ${SIGNED_EDITION.size} books signed by the maker of the Game of Life.` : 'A book of the Game of Life, printed at the quality named here.',
    ...(site ? { external_url: tagLink(t, site) } : {}),
    attributes: [
      { trait_type: 'Book', value: titleOf(t) },
      { trait_type: 'Book key', value: t.book },
      ...(site ? [{ trait_type: 'Book page', value: `${String(site).replace(/\/+$/, '')}/books.html#${t.book}` }] : []),
      { trait_type: 'Identifier', value: t.id },
      { trait_type: 'Print quality', value: l.name },
      ...(t.number ? [{ trait_type: 'Signed copy', value: t.number, max_value: SIGNED_EDITION.size, display_type: 'number' }] : []),
      ...(t.location ? [{ trait_type: 'Location', value: t.location }] : []),
      { trait_type: 'Price', value: t.price, display_type: 'number' },
      { trait_type: 'Currency', value: t.currency },
      ...(t.made ? [{ trait_type: 'Made', value: t.made }] : []),
    ],
  };
}
// The price the way a person reads it: 0.50 EUR, 5 EUR, 5,000,000 USD.
/** @param {{ price: number, currency: string }} tag @returns {string} */
export const priceText = (tag) => `${tag.price.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(tag.price) ? 0 : 2, maximumFractionDigits: 2 })} ${tag.currency}`;
