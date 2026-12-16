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
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { checksumAddress, verifyEthSignature } from './eth.js';
import { verifyWalletSignature } from './dao.js';
import { addressBytes } from '../public/bech32.js';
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
    if (SECRET_NAMES.test(k)) found = `a field named "${k}"`;
    else if (k !== 'publicKey' && k !== 'proof' && looksSecret(v)) found = `a value under "${k}" that looks like a secret`;
  });
  return found;
}

/** Whether an address is valid for its chain. @param {Chain} chain @param {string} address */
export function validAddress(chain, address) {
  if (chain === 'ethereum' || chain === 'bnb') return !!checksumAddress(address) && checksumAddress(address) === address;
  if (chain === 'cosmos') { const a = addressBytes(address); return !!a && a.prefix === 'cosmos'; }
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

/**
 * The manifest, checked: { made, wallets } or an error saying why it is refused.
 * @param {unknown} data @returns {{ ok: true, made: string, statement: string, wallets: PublicWallet[] } | { ok: false, why: string }}
 */
export function checkWallets(data) {
  const secret = secretIn(data);
  if (secret) return { ok: false, why: `It holds ${secret}. Only public addresses belong on the server.` };
  const d = /** @type {{ format?: unknown, made?: unknown, statement?: unknown, wallets?: unknown }} */ (data || {});
  if (d.format !== WALLET_FORMAT) return { ok: false, why: `Not a ${WALLET_FORMAT} file.` };
  if (typeof d.made !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.made)) return { ok: false, why: 'made is not a date.' };
  if (!Array.isArray(d.wallets) || !d.wallets.length || d.wallets.length > 200) return { ok: false, why: 'No wallets.' };
  /** @type {PublicWallet[]} */
  const wallets = [];
  for (const raw of d.wallets) {
    const w = /** @type {Record<string, unknown>} */ (raw || {});
    const vault = w.vault === 'community' || w.vault === 'founder' ? w.vault : null;
    const chain = /** @type {Chain | null} */ (CHAINS.includes(/** @type {Chain} */ (w.chain)) ? w.chain : null);
    if (!vault || !chain || typeof w.role !== 'string' || !ROLES[vault].includes(w.role)) return { ok: false, why: 'A wallet with an unknown vault, role or chain.' };
    if (typeof w.address !== 'string' || !validAddress(chain, w.address)) return { ok: false, why: `Not a valid ${chain} address: ${String(w.address).slice(0, 60)}` };
    if (typeof w.path !== 'string' || !/^m(\/\d+'?){3,6}$/.test(w.path) || typeof w.publicKey !== 'string' || w.publicKey.length > 100) return { ok: false, why: `A wallet without its path or public key: ${w.address}` };
    if (w.proof !== null && (typeof w.proof !== 'string' || w.proof.length > 300)) return { ok: false, why: `A malformed proof: ${w.address}` };
    if (w.proof === null && PROVEN_CHAINS.includes(chain)) return { ok: false, why: `${chain} ${w.address} has no proof. Make the file again with tools/wallets/wallets.py.` };
    const wallet = /** @type {PublicWallet} */ ({ vault, role: w.role, chain, address: w.address, path: w.path, publicKey: w.publicKey, proof: /** @type {string | null} */ (w.proof), proven: false });
    wallet.proven = proven(d.made, wallet);
    // A proof that is there but wrong means the file was changed after it was signed: refused whole.
    if (wallet.proof && !wallet.proven) return { ok: false, why: `The proof of ${chain} ${w.address} does not match. Make the file again with tools/wallets/wallets.py.` };
    wallets.push(wallet);
  }
  return { ok: true, made: d.made, statement: typeof d.statement === 'string' ? d.statement.slice(0, 400) : '', wallets };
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
  try { data = JSON.parse(bytes.toString('utf8')); } catch { throw new Error(`${file} is not JSON.`); }
  const r = checkWallets(data);
  if (!r.ok) throw new Error(`${file} was refused: ${r.why}`);
  const sha256 = fingerprintOf(bytes);
  if (!pin) { warn(`${file} is not published: WALLETS_SHA256 in public/config.js is empty. Put  export const WALLETS_SHA256 = '${sha256}';  there and commit it.`); return null; }
  if (pin.toLowerCase() !== sha256) { warn(`${file} is not published: its SHA-256 is ${sha256}, but WALLETS_SHA256 in public/config.js says ${pin}. A changed file is never shown to donors.`); return null; }
  return { ...r, sha256 };
}
