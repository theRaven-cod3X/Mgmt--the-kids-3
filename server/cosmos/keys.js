// Keys for the game's operator account, with Node's crypto only: BIP39 words to a seed, BIP32 down the Cosmos path
// m/44'/118'/0'/0/0 (the same account Keplr shows for those words), and secp256k1 signatures in the form Cosmos accepts.
import { createECDH, createHmac, createPrivateKey, pbkdf2Sync, sign } from 'node:crypto';

const ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n; // the number of points on secp256k1
/** @type {(buf: Uint8Array) => bigint} */
const big = (buf) => BigInt('0x' + Buffer.from(buf).toString('hex'));
/** @type {(n: bigint) => Buffer} */
const bytes32 = (n) => Buffer.from(n.toString(16).padStart(64, '0'), 'hex');

export const COSMOS_PATH = "m/44'/118'/0'/0/0";

/** @type {(words: string, passphrase?: string) => Buffer} */
export const seedFromWords = (words, passphrase = '') =>
  pbkdf2Sync(Buffer.from(words.normalize('NFKD'), 'utf8'), Buffer.from(('mnemonic' + passphrase).normalize('NFKD'), 'utf8'), 2048, 64, 'sha512');

/** @param {Uint8Array} privateKey @param {boolean} [compressed] @returns {Buffer} */
export function publicKeyOf(privateKey, compressed = true) {
  const ecdh = createECDH('secp256k1');
  ecdh.setPrivateKey(Buffer.from(privateKey));
  return ecdh.getPublicKey(null, compressed ? 'compressed' : 'uncompressed');
}

/** @typedef {{ key: Buffer, chainCode: Buffer }} KeyNode */
/** @param {Uint8Array} seed @returns {KeyNode} */
export function masterKey(seed) {
  const I = createHmac('sha512', 'Bitcoin seed').update(seed).digest();
  return { key: I.subarray(0, 32), chainCode: I.subarray(32) };
}
/** @param {KeyNode} node @param {number} index @returns {KeyNode} */
export function childKey({ key, chainCode }, index) {
  const data = Buffer.alloc(37);
  if (index >= 0x80000000) Buffer.from(key).copy(data, 1); // hardened: 0x00 and the private key
  else publicKeyOf(key).copy(data, 0); // normal: the compressed public key
  data.writeUInt32BE(index >>> 0, 33);
  const I = createHmac('sha512', chainCode).update(data).digest();
  const left = big(I.subarray(0, 32)), k = (left + big(key)) % ORDER;
  if (left >= ORDER || k === 0n) throw new Error('This index gives no valid key; use the next one');
  return { key: bytes32(k), chainCode: I.subarray(32) };
}
/** @param {Uint8Array} seed @param {string} [path] @returns {KeyNode} */
export function derivePath(seed, path = COSMOS_PATH) {
  let node = masterKey(seed);
  for (const part of path.split('/').slice(1)) {
    const hardened = /['hH]$/.test(part), index = Number.parseInt(part, 10);
    if (!Number.isInteger(index) || index < 0 || index >= 0x80000000) throw new Error(`Bad path step ${part}`);
    node = childKey(node, hardened ? index + 0x80000000 : index);
  }
  return node;
}

// The operator's secret, as kept in its key file: 12 to 24 words, or 64 hexadecimal characters.
/** @param {unknown} text @returns {Buffer} */
export function privateKeyFromSecret(text) {
  const secret = String(text).trim();
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(secret)) return Buffer.from(secret.replace(/^0x/, ''), 'hex');
  const words = secret.toLowerCase().split(/\s+/);
  if (![12, 15, 18, 21, 24].includes(words.length)) throw new Error('The operator key file must hold 12 to 24 words, or 64 hexadecimal characters.');
  return derivePath(seedFromWords(words.join(' ')), COSMOS_PATH).key;
}

// 64 bytes r and s over SHA-256 of the message. Cosmos refuses an s in the upper half of the range, so it is folded down.
/** @param {Uint8Array} privateKey @param {Uint8Array} message @returns {Buffer} */
export function signCosmos(privateKey, message) {
  const point = publicKeyOf(privateKey, false); // 0x04, x, y
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'secp256k1', d: Buffer.from(privateKey).toString('base64url'),
    x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') }, format: 'jwk' });
  const signature = sign('sha256', message, { key, dsaEncoding: 'ieee-p1363' });
  let s = big(signature.subarray(32));
  if (s > ORDER / 2n) s = ORDER - s;
  return Buffer.concat([signature.subarray(0, 32), bytes32(s)]);
}
/** @type {(signature: Buffer) => boolean} */
export const isLowS = (signature) => big(signature.subarray(32)) <= ORDER / 2n;
