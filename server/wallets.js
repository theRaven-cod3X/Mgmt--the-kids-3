// The DAO's public wallets: the community treasury, the Founder's three locked pools, and the Founder's fundraiser
// wallet on each major chain. Made offline by tools/wallets/wallets.py on the owner's own computer; only the public
// manifest ever reaches this server (WALLETS_FILE, /etc/game/wallets.json). Nothing here can move a coin.
//
// Loading is strict: the file must have the published shape, every address must be valid for its chain, and anything
// that looks like a secret (a private key, seed words, an extended key) makes the whole file refused, so a mistake at
// the owner's desk never becomes a secret on an internet-facing machine. Each wallet's proof (a signature over the
// published statement) is checked here: EVM by EIP-191, Cosmos by ADR-036, Solana by Ed25519. Bitcoin and Tron carry
// no proof and are shown as such.
//
// A proof is a signature by the key behind the address, so it shows that a key exists and that the address was not
// mistyped. It cannot show who published the address: anyone can make a key and sign the statement with it. That is
// what WALLETS_SHA256 in public/config.js is for: the fingerprint of the whole file, in the repository, where the server
// alone cannot change it. A file without that fingerprint is not published.
import { createHash, createPublicKey, ECDH, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { addressOf, checksumAddress, verifyEthSignature } from './eth.js';
import { verifyWalletSignature } from './dao.js';
import { addressBytes, convertBits, encode } from '../public/bech32.js';
import { WALLETS_SHA256 } from '../public/config.js';

export const WALLET_FORMAT = 'violent-night-wallets/v1';
export const CHAINS = /** @type {const} */ (['cosmos', 'ethereum', 'bnb', 'solana', 'bitcoin', 'tron']);
// The chains whose entries must carry a proof. Bitcoin and Tron have none (BIP-322 and TIP-191 are not done).
export const PROVEN_CHAINS = /** @type {readonly string[]} */ (['cosmos', 'ethereum', 'bnb', 'solana']);
/** The fingerprint of a wallet file: SHA-256 of its exact bytes, in hex, as sha256sum prints it. @param {Uint8Array | string} bytes */
export const fingerprintOf = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** @type {Readonly<Record<'community' | 'founder', readonly string[]>>} */
export const ROLES = Object.freeze({ community: ['treasury'], founder: ['fundraiser', 'grab', 'take', 'give'] });
/** @typedef {typeof CHAINS[number]} Chain */
/** @typedef {{ vault: 'community' | 'founder', role: string, chain: Chain, address: string, path: string, publicKey: string, proof: string | null, proven: boolean }} PublicWallet */

const B58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
// What a secret looks like, wherever it hides: a key named like one, 12 to 24 lower-case words, 64 hex digits outside
// a public key, a base58 string as long as a Solana secret key, or an extended private key.
const SECRET_NAMES = /private|secret|mnemonic|seed|words|xprv|passphrase|entropy|share/i;
/** @param {unknown} value */
function looksSecret(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (/^([a-z]+\s+){11,23}[a-z]+$/.test(v)) return true;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(v)) return true;
  if (/^[xyzt]prv[1-9A-HJ-NP-Za-km-z]{100,}$/.test(v)) return true;
  if (B58.test(v) && v.length >= 86 && v.length <= 90) return true;
  return false;
}
/** Every key and value of a JSON value, depth first. @param {unknown} node @param {(key: string, value: unknown) => void} visit */
function walk(node, visit) {
  if (Array.isArray(node)) { for (const v of node) walk(v, visit); return; }
  if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) { visit(k, v); walk(v, visit); }
}
/** Why a manifest is refused, or null. Its shape is checked by loadWallets. @param {unknown} data */
export function secretIn(data) {
  /** @type {string | null} */
  let found = null;
  walk(data, (k, v) => {
    if (found) return;
    if (SECRET_NAMES.test(k)) found = 'a restricted field';
    else if (k !== 'publicKey' && k !== 'proof' && looksSecret(v)) found = 'a value that looks like a secret';
  });
  return found;
}

/** Whether an address is valid for its chain. @param {Chain} chain @param {string} address */
export function validAddress(chain, address) {
  if (chain === 'ethereum' || chain === 'bnb') return !!checksumAddress(address) && checksumAddress(address) === address;
  if (chain === 'cosmos') { const a = addressBytes(address); return !!a && (a.prefix === 'cosmos' || a.prefix === 'dukat'); }
  if (chain === 'solana') return B58.test(address) && address.length >= 32 && address.length <= 44;
  if (chain === 'bitcoin') return /^bc1q[02-9ac-hj-np-z]{38,58}$/.test(address);
  if (chain === 'tron') return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
  return false;
}

// The DER prefix Node needs around a raw 32-byte Ed25519 public key.
const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');
/** The statement each wallet signed, as tools/wallets writes it. @param {string} made @param {PublicWallet} w */
export const statementFor = (made, w) => `Game of Life DAO wallets, made ${made}. ${w.vault}/${w.role} on ${w.chain}: ${w.address}. Public addresses only; the keys stay offline.`;

/** Whether a wallet's proof is a valid signature over its statement. @param {string} made @param {PublicWallet} w */
export function proven(made, w) {
  if (!w.proof) return false;
  const message = statementFor(made, w);
  try {
    if (w.chain === 'ethereum' || w.chain === 'bnb') return verifyEthSignature({ address: w.address, message, signature: w.proof });
    if (w.chain === 'cosmos') return verifyWalletSignature({ address: w.address, message, publicKey: w.publicKey, signature: w.proof });
    if (w.chain === 'solana') {
      const key = Buffer.from(w.publicKey, 'base64');
      if (key.length !== 32) return false;
      return verify(null, Buffer.from(message, 'utf8'), createPublicKey({ key: Buffer.concat([SPKI_ED25519, key]), format: 'der', type: 'spki' }), Buffer.from(w.proof, 'base64'));
    }
  } catch { return false; }
  return false;
}

/** @param {object} row @param {string[]} keys */
function exactly(row, keys) {
  return Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row, k));
}

/** The account index for each role matches tools/wallets/manifest.py.
 * @param {Chain} chain @param {string} role */
function pathFor(chain, role) {
  const account = ['treasury', 'fundraiser'].includes(role) ? 0 : ['grab', 'take', 'give'].indexOf(role) + 1;
  if (account && chain !== 'cosmos') return null;
  switch (chain) {
    case 'cosmos': return `m/44'/118'/0'/0/${account}`;
    case 'ethereum': case 'bnb': return "m/44'/60'/0'/0/0";
    case 'solana': return "m/44'/501'/0'/0'";
    case 'bitcoin': return "m/84'/0'/0'/0/0";
    case 'tron': return "m/44'/195'/0'/0/0";
  }
}

/** Fixed-size public address bytes only. @param {Buffer} bytes */
function base58(bytes) {
  let n = BigInt('0x' + bytes.toString('hex')), result = '';
  while (n > 0n) {
    result = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[Number(n % 58n)] + result;
    n /= 58n;
  }
  for (const byte of bytes) { if (byte) break; result = '1' + result; }
  return result;
}

/** The signer AND the published public key have to agree with the address.
 * Bitcoin and Tron can only demonstrate this second property.
 * @param {Chain} chain @param {string} address @param {string} publicKey */
function matchesKey(chain, address, publicKey) {
  if (publicKey.length !== 44) return false;
  const raw = Buffer.from(publicKey, 'base64');
  if (raw.toString('base64') !== publicKey) return false;
  if (chain === 'solana') return raw.length === 32 && base58(raw) === address;
  if (raw.length !== 33 || ![2, 3].includes(raw[0])) return false;
  try {
    const key = ECDH.convertKey(raw, 'secp256k1', undefined, undefined, 'uncompressed');
    if (!Buffer.isBuffer(key)) return false;
    if (chain === 'cosmos') return true; // verifyWalletSignature also binds this key to the account.
    if (chain === 'bitcoin') {
      const hash = createHash('ripemd160').update(createHash('sha256').update(raw).digest()).digest();
      const words = convertBits([...hash], 8, 5, true);
      return !!words && encode('bc', [0, ...words]) === address;
    }
    const evm = addressOf(key.subarray(1));
    if (chain !== 'tron') return evm === address;
    const payload = Buffer.from('41' + evm.slice(2), 'hex');
    const checksum = createHash('sha256').update(createHash('sha256').update(payload).digest()).digest();
    return base58(Buffer.concat([payload, checksum.subarray(0, 4)])) === address;
  } catch { return false; }
}

/** @param {string} made */
export const statementTemplate = made =>
  `Game of Life DAO wallets, made ${made}. <vault>/<role> on <chain>: <address>. Public addresses only; the keys stay offline.`;

/**
 * Check the same fixed fields as the offline writer. Diagnostics never quote file contents.
 * @param {unknown} data @returns {{ ok: true, made: string, statement: string, wallets: PublicWallet[] } | { ok: false, why: string }}
 */
export function checkWallets(data) {
  const d = /** @type {{ format?: unknown, made?: unknown, statement?: unknown, wallets?: unknown }} */ (data || {});
  if (d.format !== WALLET_FORMAT || !exactly(d, ['format', 'made', 'statement', 'wallets'])) return { ok: false, why: 'Unexpected public manifest fields or format.' };
  if (typeof d.made !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.made) || d.made.startsWith('0000') ||
      !Number.isFinite(Date.parse(d.made)) || new Date(d.made).toISOString().slice(0, 10) !== d.made) return { ok: false, why: 'Invalid calendar date.' };
  if (d.statement !== statementTemplate(d.made)) return { ok: false, why: 'Unexpected statement template.' };
  if (!Array.isArray(d.wallets) || !d.wallets.length || d.wallets.length > 200) return { ok: false, why: 'Invalid wallet count.' };
  /** @type {PublicWallet[]} */
  const wallets = [];
  const slots = new Set(), owners = new Map(), cosmosKeys = new Map();
  for (const raw of d.wallets) {
    const w = /** @type {Record<string, unknown>} */ (raw || {});
    if (!exactly(w, ['vault', 'role', 'chain', 'address', 'path', 'publicKey', 'proof'])) return { ok: false, why: 'Unexpected wallet fields.' };
    const vault = w.vault === 'community' || w.vault === 'founder' ? w.vault : null;
    const chain = /** @type {Chain | null} */ (CHAINS.includes(/** @type {Chain} */ (w.chain)) ? w.chain : null);
    if (!vault || !chain || typeof w.role !== 'string' || !ROLES[vault].includes(w.role)) return { ok: false, why: 'Unknown vault, role or chain.' };
    if (typeof w.path !== 'string' || w.path !== pathFor(chain, w.role)) return { ok: false, why: 'Unexpected path or chain for this role.' };
    if (typeof w.address !== 'string' || !validAddress(chain, w.address)) return { ok: false, why: `Invalid ${chain} address.` };
    if (typeof w.publicKey !== 'string' || !matchesKey(chain, w.address, w.publicKey)) return { ok: false, why: 'The public key does not match the address.' };
    const role = vault + '/' + w.role;
    const network = chain === 'cosmos' ? addressBytes(w.address)?.prefix : chain;
    const slot = role + '/' + network;
    if (slots.has(slot)) return { ok: false, why: 'Repeated role on the same network.' };
    slots.add(slot);
    if (chain === 'cosmos') {
      if (cosmosKeys.has(role) && cosmosKeys.get(role) !== w.publicKey) return { ok: false, why: 'Cosmos aliases disagree.' };
      cosmosKeys.set(role, w.publicKey);
    }
    if (owners.has(w.publicKey) && owners.get(w.publicKey) !== role) return { ok: false, why: 'Key reused across roles.' };
    owners.set(w.publicKey, role);
    const required = PROVEN_CHAINS.includes(chain);
    if (required && !w.proof) return { ok: false, why: `${chain} has no proof.` };
    if (required ? typeof w.proof !== 'string' || w.proof.length > 132 : w.proof !== null) return { ok: false, why: 'Unexpected proof format.' };
    if (typeof w.proof === 'string' && (chain === 'cosmos' || chain === 'solana') &&
        (w.proof.length !== 88 || Buffer.from(w.proof, 'base64').toString('base64') !== w.proof)) return { ok: false, why: 'Invalid proof encoding.' };
    const wallet = /** @type {PublicWallet} */ ({ vault, role: w.role, chain, address: w.address, path: w.path, publicKey: w.publicKey, proof: w.proof, proven: false });
    wallet.proven = proven(d.made, wallet);
    if (required && !wallet.proven) return { ok: false, why: `The proof of ${chain} does not match.` };
    wallets.push(wallet);
  }
  // At this point only fixed and scalar fields remain, even on untrusted input.
  if (secretIn(data)) return { ok: false, why: 'A restricted field or value is present.' };
  return { ok: true, made: d.made, statement: d.statement, wallets };
}

/**
 * Reads and checks WALLETS_FILE. null when there is none, or when its fingerprint is not the one in the repository
 * (said through warn: the game runs on, the wallets are simply not shown). An error when the file is refused.
 * @param {string | undefined} file @param {{ pin?: string | null, warn?: (message: string) => void }} [options]
 * @returns {{ ok: true, made: string, statement: string, wallets: PublicWallet[], sha256: string } | null}
 */
export function loadWallets(file, { pin = WALLETS_SHA256, warn = (m) => console.warn(m) } = {}) {
  if (!file) return null;
  let bytes;
  try { bytes = readFileSync(file); } catch { return null; }
  /** @type {unknown} */
  let data;
  try { data = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('Wallet file is not JSON.'); }
  const r = checkWallets(data);
  if (!r.ok) throw new Error(`Wallet file was refused: ${r.why}`);
  const sha256 = fingerprintOf(bytes);
  if (!pin) { warn(`Wallet file is not published: WALLETS_SHA256 in public/config.js is empty. Put  export const WALLETS_SHA256 = '${sha256}';  there and commit it.`); return null; }
  if (pin.toLowerCase() !== sha256) { warn('Wallet file is not published: its digest differs from WALLETS_SHA256.'); return null; }
  return { ...r, sha256 };
}
