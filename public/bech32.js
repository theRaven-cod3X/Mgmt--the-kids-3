// Bech32 (BIP-173), the address format Cosmos wallets use: cosmos1… with a checksum at the end.
// Shared by the browser (to check a typed address) and the server (to check addresses and derive them from public keys).
const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

/** @param {Iterable<number>} values */
function polymod(values) {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GENERATOR[i];
  }
  return chk >>> 0;
}
/** @param {string} hrp @returns {number[]} */
const hrpExpand = (hrp) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

/** @param {string} hrp @param {number[]} words @returns {string} */
export function encode(hrp, words) {
  const mod = polymod([...hrpExpand(hrp), ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum = [0, 1, 2, 3, 4, 5].map((i) => (mod >>> (5 * (5 - i))) & 31);
  return hrp + '1' + [...words, ...checksum].map((d) => CHARSET[d]).join('');
}

// Returns { hrp, words } or null when the string is not valid bech32.
/** @param {unknown} text @returns {{ hrp: string, words: number[] } | null} */
export function decode(text) {
  if (typeof text !== 'string' || text.length < 8 || text.length > 90) return null;
  if (text !== text.toLowerCase() && text !== text.toUpperCase()) return null; // mixed case is never valid
  const lower = text.toLowerCase();
  const at = lower.lastIndexOf('1');
  if (at < 1 || at + 7 > lower.length) return null;
  const hrp = lower.slice(0, at);
  if ([...hrp].some((c) => c.charCodeAt(0) < 33 || c.charCodeAt(0) > 126)) return null;
  const data = [];
  for (const c of lower.slice(at + 1)) { const d = CHARSET.indexOf(c); if (d === -1) return null; data.push(d); }
  if (polymod([...hrpExpand(hrp), ...data]) !== 1) return null;
  return { hrp, words: data.slice(0, -6) };
}

// Regroups bits, e.g. 8-bit bytes into 5-bit words and back. Returns null when the input cannot be regrouped exactly.
/**
 * @param {Iterable<number>} data
 * @param {number} from
 * @param {number} to
 * @param {boolean} pad
 * @returns {number[] | null}
 */
export function convertBits(data, from, to, pad) {
  let acc = 0, bits = 0;
  const out = [], max = (1 << to) - 1;
  for (const value of data) {
    if (value < 0 || value >> from) return null;
    acc = (acc << from) | value; bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & max); }
  }
  if (pad) { if (bits) out.push((acc << (to - bits)) & max); }
  else if (bits >= from || ((acc << (to - bits)) & max)) return null;
  return out;
}

// A Cosmos Hub account address: the prefix cosmos and 20 bytes, with a valid checksum.
/** @param {string} text @returns {boolean} */
export function isCosmosAddress(text) {
  const parsed = decode(text);
  if (!parsed || parsed.hrp !== 'cosmos' || text !== text.toLowerCase()) return false;
  const bytes = convertBits(parsed.words, 5, 8, false);
  return !!bytes && bytes.length === 20;
}

// The 20 account bytes behind an address, and its prefix; null when it is not a lower-case account address.
/** @param {unknown} text @returns {{ prefix: string, bytes: number[] } | null} */
export function addressBytes(text) {
  const parsed = typeof text === 'string' && text === text.toLowerCase() ? decode(text) : null;
  const bytes = parsed && convertBits(parsed.words, 5, 8, false);
  return bytes && bytes.length === 20 ? { prefix: parsed.hrp, bytes } : null;
}
// The same account on another Cosmos chain: same key, same bytes, another prefix (cosmos1… → yourchain1…).
/** @param {unknown} address @param {string} prefix @returns {string | null} */
export function withPrefix(address, prefix) {
  const account = addressBytes(address);
  return account ? encode(prefix, /** @type {number[]} */ (convertBits(account.bytes, 8, 5, true))) : null; // padded bytes always regroup
}
// An account address on one of the given chains' prefixes.
/** @type {(text: unknown, prefixes?: string[]) => boolean} */
export const isAccountAddress = (text, prefixes = ['cosmos']) => { const a = addressBytes(text); return !!a && prefixes.includes(a.prefix); };
