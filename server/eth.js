// MetaMask sign-in, with Node's built-ins only: Keccak-256 (Ethereum's hash, which is not the SHA3-256 Node has),
// secp256k1 public-key recovery from a signature, EIP-55 addresses, EIP-191 "personal_sign" and EIP-4361
// "Sign-In with Ethereum" messages. A wallet proves it owns an address by signing a plain message; nothing is paid,
// nothing moves, and no private key ever reaches this server.

// ---------- Keccak-256 ----------
const MASK = (1n << 64n) - 1n;
const ROUND = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const ROTATE = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
/** @type {(x: bigint, n: number) => bigint} */
const rotl = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK);

/** @param {bigint[]} s the 25 lanes, changed in place */
function permute(s) {
  for (let round = 0; round < 24; round++) {
    const c = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) s[x + y] ^= d;
    }
    /** @type {bigint[]} */
    const b = new Array(25);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROTATE[x + 5 * y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 25; y += 5) s[x + y] = b[x + y] ^ (~b[((x + 1) % 5) + y] & MASK & b[((x + 2) % 5) + y]);
    s[0] ^= ROUND[round];
  }
}

/** Keccak-256 of some bytes or text (as UTF-8). @param {Uint8Array | string} data @returns {Buffer} */
export function keccak256(data) {
  const bytes = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);
  const rate = 136, padded = Buffer.alloc((Math.floor(bytes.length / rate) + 1) * rate);
  bytes.copy(padded);
  padded[bytes.length] ^= 0x01; // Keccak's padding (SHA3-256 would use 0x06 here)
  padded[padded.length - 1] ^= 0x80;
  const s = new Array(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) s[i] ^= padded.readBigUInt64LE(off + i * 8);
    permute(s);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i], i * 8);
  return out;
}

// ---------- secp256k1 ----------
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
export const ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = { x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n };
/** @typedef {{ x: bigint, y: bigint } | null} Point null is the point at infinity */
/** @type {(a: bigint, m?: bigint) => bigint} */
const mod = (a, m = P) => { const r = a % m; return r < 0n ? r + m : r; };
/** @type {(base: bigint, exp: bigint, m: bigint) => bigint} */
function power(base, exp, m) {
  let result = 1n, b = mod(base, m), e = exp;
  while (e > 0n) { if (e & 1n) result = (result * b) % m; b = (b * b) % m; e >>= 1n; }
  return result;
}
/** @type {(a: bigint, m?: bigint) => bigint} */
const inverse = (a, m = P) => power(a, m - 2n, m); // both moduli are prime

/** @param {Point} a @param {Point} b @returns {Point} */
function add(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (a.x === b.x) {
    if (mod(a.y + b.y) === 0n) return null;
    const l = mod(3n * a.x * a.x * inverse(2n * a.y));
    const x = mod(l * l - 2n * a.x);
    return { x, y: mod(l * (a.x - x) - a.y) };
  }
  const l = mod((b.y - a.y) * inverse(b.x - a.x));
  const x = mod(l * l - a.x - b.x);
  return { x, y: mod(l * (a.x - x) - a.y) };
}
/** @param {bigint} k @param {Point} point @returns {Point} */
function multiply(k, point) {
  let result = /** @type {Point} */ (null), addend = point, n = mod(k, ORDER);
  while (n > 0n) { if (n & 1n) result = add(result, addend); addend = add(addend, addend); n >>= 1n; }
  return result;
}
/** @type {(n: bigint) => Buffer} */
const bytes32 = (n) => Buffer.from(n.toString(16).padStart(64, '0'), 'hex');
/** @type {(b: Uint8Array) => bigint} */
const big = (b) => BigInt('0x' + (Buffer.from(b).toString('hex') || '0'));

/**
 * The public key that made a signature over a 32-byte hash, as 64 bytes (x and y), or null.
 * @param {Uint8Array} hash @param {bigint} r @param {bigint} s @param {number} recovery 0 or 1: which of the two points r names
 * @returns {Buffer | null}
 */
export function recoverPublicKey(hash, r, s, recovery) {
  if (r <= 0n || r >= ORDER || s <= 0n || s >= ORDER || (recovery !== 0 && recovery !== 1)) return null;
  const x = r, ySquared = mod(x * x * x + 7n), y0 = power(ySquared, (P + 1n) / 4n, P);
  if (mod(y0 * y0) !== ySquared) return null;
  const y = (y0 & 1n) === BigInt(recovery) ? y0 : P - y0;
  const e = mod(big(hash), ORDER), rInverse = inverse(r, ORDER);
  const q = add(multiply(mod(s * rInverse, ORDER), { x, y }), multiply(mod(-e * rInverse, ORDER), G));
  return q ? Buffer.concat([bytes32(q.x), bytes32(q.y)]) : null;
}

/**
 * An ECDSA signature over a 32-byte hash, in Ethereum's 65-byte form (r, s, v = 27 or 28). For tests and tools only:
 * the server never holds a key. k comes from RFC 6979-like hashing of the key and the hash, so the same input signs the same way.
 * @param {Uint8Array} hash @param {Uint8Array} privateKey @returns {Buffer}
 */
export function signHash(hash, privateKey) {
  const d = big(privateKey);
  for (let counter = 0; ; counter++) {
    const k = mod(big(keccak256(Buffer.concat([Buffer.from(privateKey), Buffer.from(hash), Buffer.from([counter])]))), ORDER);
    if (k === 0n) continue;
    const point = /** @type {{ x: bigint, y: bigint }} */ (multiply(k, G));
    const r = mod(point.x, ORDER);
    if (r === 0n || point.x >= ORDER) continue;
    let s = mod(inverse(k, ORDER) * (big(hash) + r * d), ORDER), recovery = Number(point.y & 1n);
    if (s === 0n) continue;
    if (s > ORDER / 2n) { s = ORDER - s; recovery ^= 1; } // the low form, as wallets make it
    return Buffer.concat([bytes32(r), bytes32(s), Buffer.from([27 + recovery])]);
  }
}
/** The 64-byte public key (x and y) of a private key. @param {Uint8Array} privateKey @returns {Buffer} */
export function publicKeyFor(privateKey) {
  const q = /** @type {{ x: bigint, y: bigint }} */ (multiply(big(privateKey), G));
  return Buffer.concat([bytes32(q.x), bytes32(q.y)]);
}

// ---------- addresses and signed messages ----------
/** An address in its mixed-case checksum form (EIP-55), or null. @param {unknown} text @returns {string | null} */
export function checksumAddress(text) {
  if (typeof text !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(text)) return null;
  const lower = text.slice(2).toLowerCase(), hash = keccak256(lower).toString('hex');
  const out = '0x' + [...lower].map((c, i) => (Number.parseInt(hash[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
  // Mixed case given must be the right mixed case; all lower or all upper is fine.
  const given = text.slice(2);
  if (given !== given.toLowerCase() && given !== given.toUpperCase() && '0x' + given !== out) return null;
  return out;
}
/** The address of a 64-byte public key. @param {Uint8Array} publicKey @returns {string} */
export const addressOf = (publicKey) => /** @type {string} */ (checksumAddress('0x' + keccak256(publicKey).subarray(12).toString('hex')));

/** What personal_sign signs: EIP-191's prefix, the byte length and the message. @param {string} message @returns {Buffer} */
export function personalHash(message) {
  const bytes = Buffer.from(message, 'utf8');
  return keccak256(Buffer.concat([Buffer.from(`\x19Ethereum Signed Message:\n${bytes.length}`, 'utf8'), bytes]));
}
/** The address that signed a message with personal_sign, or null. @param {string} message @param {unknown} signature 0x and 130 hex digits @returns {string | null} */
export function recoverAddress(message, signature) {
  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return null;
  const sig = Buffer.from(signature.slice(2), 'hex'), v = sig[64];
  const recovery = v >= 27 ? v - 27 : v;
  const key = recoverPublicKey(personalHash(message), big(sig.subarray(0, 32)), big(sig.subarray(32, 64)), recovery);
  return key ? addressOf(key) : null;
}
/** True only when the address signed exactly this message. @param {{ address: string, message: string, signature: unknown }} signed */
export function verifyEthSignature({ address, message, signature }) {
  const want = checksumAddress(address), got = recoverAddress(message, signature);
  return !!want && !!got && want === got;
}

// ---------- Sign-In with Ethereum (EIP-4361) ----------
// The exact words a wallet is asked to sign. MetaMask recognises this shape and checks that the domain is the site's own.
/**
 * @param {{ domain: string, address: string, statement: string, uri: string, nonce: string, issuedAt: string, expiresAt: string, chainId?: number }} m
 * @returns {string}
 */
export function siweMessage({ domain, address, statement, uri, nonce, issuedAt, expiresAt, chainId = 1 }) {
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    address,
    '',
    statement,
    '',
    `URI: ${uri}`,
    'Version: 1',
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expiresAt}`,
  ].join('\n');
}
