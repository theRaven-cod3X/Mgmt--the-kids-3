// A tag: one unique identifier and three facts about the thing it is stuck on (where it is, how good it is, and
// what it costs), small enough to ride inside a QR code. No database is asked: the tag carries everything itself,
// and the page that reads it never sends it anywhere.
//
//   newTag({ location, quality, price, currency, name })  → a tag with a fresh identifier
//   tagLink(tag, site)   → the address a QR code holds; the tag sits after the # and so never reaches a server
//   readTag(text)        → the tag in a link (or in the bare code after the #), or null when it is not one
//   nftMetadata(tag)     → the same facts in the shape NFT marketplaces and cw721 contracts read
//
// What a tag cannot do: prove that it is the only one. A QR code can be photographed and printed again. Who owns
// the thing, and whether it was sold twice, is for a chain (the NFT) or a register to say, not for the picture.

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 32 signs with no I, L, O or U, so nothing is misread
export const TAG_VERSION = 1;
export const TAG_LIMITS = { name: 60, location: 80, quality: 40 };
export const DEFAULT_PRICE = 5, DEFAULT_CURRENCY = 'USD';

// 125 random bits from the device, written as five groups of five signs. Make a billion tags, and the chance that
// any two of them are the same is about one in a hundred billion billion.
export function newId(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(16);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let id = '';
  for (let i = 0; i < 25; i++) id += LETTERS[parseInt(bits.slice(i * 5, i * 5 + 5), 2)] + (i % 5 === 4 && i < 24 ? '-' : '');
  return id;
}
const ID_SHAPE = /^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){4}$/;
const tidy = (text, max) => String(text ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const money = (n) => Math.round(Number(n) * 100) / 100;

// Check and clean what a tag may hold. Returns the tag, or throws with a plain reason.
export function cleanTag({ id, name = '', location = '', quality = '', price = DEFAULT_PRICE, currency = DEFAULT_CURRENCY, made = '' }) {
  if (!ID_SHAPE.test(String(id))) throw new Error('The identifier is not in the right shape.');
  const amount = money(price);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e9) throw new Error('The price must be a number, zero or more.');
  const money3 = String(currency).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(money3)) throw new Error('The currency is three letters, like USD or EUR.');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(made)) ? String(made) : '';
  return { id: String(id), name: tidy(name, TAG_LIMITS.name), location: tidy(location, TAG_LIMITS.location), quality: tidy(quality, TAG_LIMITS.quality), price: amount, currency: money3, made: day };
}
export function newTag(facts = {}, { today = new Date(), random } = {}) {
  return cleanTag({ ...facts, id: newId(random), made: today.toISOString().slice(0, 10) });
}

// ---------- in and out of a QR code ----------
const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// Short names inside the code keep it small, and a small code is easier to scan. Empty facts are left out.
export function packTag(tag) {
  const t = cleanTag(tag);
  const short = { v: TAG_VERSION, i: t.id, ...(t.name ? { n: t.name } : {}), ...(t.location ? { l: t.location } : {}), ...(t.quality ? { q: t.quality } : {}), p: t.price, c: t.currency, ...(t.made ? { d: t.made } : {}) };
  return toBase64Url(new TextEncoder().encode(JSON.stringify(short)));
}
export const tagLink = (tag, site = '') => `${String(site).replace(/\/+$/, '')}/codes.html#t=${packTag(tag)}`;
// Read a tag back from a link, from what follows the #, or from the bare code. Anything else gives null: a code
// made by a stranger is only ever text to this page, never something to run.
export function readTag(text) {
  try {
    const code = String(text).trim().replace(/^.*#/, '').replace(/^t=/, '');
    if (!/^[A-Za-z0-9_-]{20,2000}$/.test(code)) return null;
    const short = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(code)));
    if (!short || typeof short !== 'object' || short.v !== TAG_VERSION) return null;
    return cleanTag({ id: short.i, name: short.n, location: short.l, quality: short.q, price: short.p, currency: short.c, made: short.d });
  } catch { return null; }
}

// The same facts in the shape NFT marketplaces and CosmWasm cw721 contracts read: a name, a description and a list
// of attributes. The identifier is the token's own name on a chain.
export function nftMetadata(tag, { site = '' } = {}) {
  const t = cleanTag(tag);
  return {
    name: t.name || `Tag ${t.id}`,
    description: 'A tag made by the Game of Life. It carries its own identifier and facts; it is not looked up in any database.',
    ...(site ? { external_url: tagLink(t, site) } : {}),
    attributes: [
      { trait_type: 'Identifier', value: t.id },
      ...(t.location ? [{ trait_type: 'Location', value: t.location }] : []),
      ...(t.quality ? [{ trait_type: 'Quality', value: t.quality }] : []),
      { trait_type: 'Price', value: t.price, display_type: 'number' },
      { trait_type: 'Currency', value: t.currency },
      ...(t.made ? [{ trait_type: 'Made', value: t.made }] : []),
    ],
  };
}
// The price the way a person reads it: 5 USD, 4.50 EUR.
export const priceText = (tag) => `${Number.isInteger(tag.price) ? tag.price : tag.price.toFixed(2)} ${tag.currency}`;
