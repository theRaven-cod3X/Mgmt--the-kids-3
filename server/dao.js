// What the game hands to the DAO, and how anyone can check it. No private key ever reaches this server:
// a wallet proves it owns an address by signing a plain message, and games are published only as fingerprints.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { encode, convertBits, addressBytes } from '../public/bech32.js';

/** @type {(...parts: (string | Uint8Array)[]) => Buffer} */
const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p) : p)))).digest();

// ---------- wallet addresses ----------
// A Cosmos address is the bech32 form of RIPEMD-160(SHA-256(compressed public key)).
/** @param {Uint8Array} publicKey @param {string} [prefix] @returns {string} */
export function addressFromPublicKey(publicKey, prefix = 'cosmos') {
  const hash = createHash('ripemd160').update(sha256(publicKey)).digest();
  return encode(prefix, /** @type {number[]} */ (convertBits([...hash], 8, 5, true))); // bytes always regroup, so never null
}

// The DER wrapping Node needs around a 33-byte compressed secp256k1 key.
const SPKI_SECP256K1 = Buffer.from('3036301006072a8648ce3d020106052b8104000a032200', 'hex');

// The document a wallet signs for ADR-036 "sign arbitrary data" (Keplr and Leap: signArbitrary).
// Keys are in sorted order and nothing in them needs escaping, so this is the exact byte string the wallet signs.
/** @param {string} signer @param {string} message @returns {Buffer} */
export function adr036SignDoc(signer, message) {
  return Buffer.from(JSON.stringify({
    account_number: '0', chain_id: '', fee: { amount: [], gas: '0' }, memo: '',
    msgs: [{ type: 'sign/MsgSignData', value: { data: Buffer.from(message, 'utf8').toString('base64'), signer } }],
    sequence: '0',
  }));
}

// Buffer.from accepts ignored characters, alternate alphabets and trailing data.
// Require the exact wallet encoding before storing a key in a public membership record.
/** @param {unknown} value @param {string} [address] */
function walletKey(value, address) {
  if (typeof value !== 'string' || value.length !== 44) return null;
  const key = Buffer.from(value, 'base64');
  if (key.length !== 33 || (key[0] !== 2 && key[0] !== 3) || key.toString('base64') !== value) return null;
  if (address !== undefined) {
    const account = addressBytes(address);
    if (!account || addressFromPublicKey(key, account.prefix) !== address) return null;
  }
  try {
    return createPublicKey({ key: Buffer.concat([SPKI_SECP256K1, key]), format: 'der', type: 'spki' });
  } catch { return null; }
}

/** Recheck older keys at the export boundary, too.
 * @param {unknown} value @param {string} [address] @returns {string | null} */
export function safePublicKey(value, address) {
  return typeof value === 'string' && walletKey(value, address) ? value : null;
}

// True only when the public key belongs to the address and the signature over the message is valid.
/** @param {{ address: string, message: string, publicKey: unknown, signature: unknown }} signed publicKey and signature as the browser sent them (base64) */
export function verifyWalletSignature({ address, message, publicKey, signature }) {
  if (typeof address !== 'string' || typeof signature !== 'string' || signature.length !== 88) return false;
  const sig = Buffer.from(signature, 'base64');
  if (sig.length !== 64 || sig.toString('base64') !== signature) return false;
  const spki = walletKey(publicKey, address);
  if (!spki) return false;
  try {
    return verify('sha256', adr036SignDoc(address, message), { key: spki, dsaEncoding: 'ieee-p1363' }, sig);
  } catch { return false; }
}

// Where and until when a signed message counts, in the words Sign-In with Ethereum uses. Keplr and Leap show the page
// that asks, but nothing in an ADR-036 message says which site it is for: these lines do, so a person can see that a
// message shown on another site is not meant for it, and the server takes it only until it runs out.
/** @param {{ uri?: string, issuedAt?: string, expiresAt?: string }} at @returns {string[]} */
export const whereAndWhen = ({ uri, issuedAt, expiresAt }) => [...(uri ? [`URI: ${uri}`] : []), ...(issuedAt ? [`Issued At: ${issuedAt}`] : []), ...(expiresAt ? [`Expiration Time: ${expiresAt}`] : [])];

// The exact words a wallet is asked to sign. They say what happens, where, until when, and that nothing is paid.
/** @param {{ action: string, address: string, nonce: string, name?: string | null, uri?: string, issuedAt?: string, expiresAt?: string }} challenge @returns {string} */
export function daoMessage({ action, address, nonce, name, uri, issuedAt, expiresAt }) {
  return [
    'Violent Night DAO',
    action === 'leave' ? 'I want to leave the Violent Night DAO and erase my profile.' : 'I want to join the Violent Night DAO with this wallet.',
    `Address: ${address}`,
    ...(action === 'join' && name ? [`Name: ${name}`] : []),
    `Nonce: ${nonce}`,
    ...whereAndWhen({ uri, issuedAt, expiresAt }),
    'Signing this costs nothing and moves no funds.',
  ].join('\n');
}

// ---------- game fingerprints and the daily ledger ----------
// A game's fingerprint covers everything public about it. Anyone can recompute it from the gallery and replay the game.
// A continued world (level 1 and up) also names the world it grew from, which has its own fingerprint.
/** @typedef {Pick<import('./types.js').Game, 'id' | 'parentId' | 'level' | 'small' | 'big' | 'guess' | 'alive' | 'generations' | 'createdAt'>} ProvenGame */
/** @param {ProvenGame} game @returns {string} */
export function gameProof(game) {
  const lines = game.level
    ? ['violent-night/game/v2', game.id, game.parentId, game.level, game.small, game.big, game.guess, game.alive ? 1 : 0, game.generations, game.createdAt]
    : ['violent-night/game/v1', game.id, game.small, game.big, game.guess, game.alive ? 1 : 0, game.generations, game.createdAt];
  return sha256(lines.join('\n')).toString('hex');
}

// Check the original spelling before decoding. Buffer.from(..., 'hex') silently
// truncates an odd nibble or stops at the first non-hex character.
/** @param {unknown} value @returns {value is string} */
export function isLedgerHash(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

// Keep the published Merkle format. Leaves and inner nodes have different
// prefixes (as in RFC 6962), and an odd node moves up unchanged.
/** @type {(proof: string) => Buffer} */
const leafHash = (proof) => sha256(Buffer.from([0]), Buffer.from(proof, 'hex'));
/** @type {(left: Buffer, right: Buffer) => Buffer} */
const nodeHash = (left, right) => sha256(Buffer.from([1]), left, right);

/** @param {string[]} proofs @returns {Buffer[][]} */
function levels(proofs) {
  const leaves = [];
  for (const proof of proofs) {
    if (!isLedgerHash(proof)) throw new TypeError('Invalid game fingerprint.');
    leaves.push(leafHash(proof));
  }
  const out = [leaves];
  while (/** @type {Buffer[]} */ (out.at(-1)).length > 1) {
    const below = /** @type {Buffer[]} */ (out.at(-1)), up = [];
    for (let i = 0; i < below.length; i += 2) up.push(i + 1 < below.length ? nodeHash(below[i], below[i + 1]) : below[i]);
    out.push(up);
  }
  return out;
}

/** @param {string[]} proofs @returns {string | null} */
export function merkleRoot(proofs) {
  if (!Array.isArray(proofs)) throw new TypeError('Expected a list of game fingerprints.');
  return proofs.length ? /** @type {Buffer[]} */ (levels(proofs).at(-1))[0].toString('hex') : null;
}

// The hashes needed to climb from one game to the day's root, bottom first.
/** @typedef {{ side: 'left' | 'right', hash: string }} PathStep */
/** @param {string[]} proofs @param {number} index @returns {PathStep[]} */
export function merklePath(proofs, index) {
  if (!Array.isArray(proofs)) throw new TypeError('Expected a list of game fingerprints.');
  if (!Number.isInteger(index) || index < 0 || index >= proofs.length) throw new RangeError('No game at this position.');
  /** @type {PathStep[]} */
  const path = [];
  for (const level of levels(proofs).slice(0, -1)) {
    const sibling = index % 2 ? index - 1 : index + 1;
    if (sibling < level.length) path.push({ side: index % 2 ? 'left' : 'right', hash: level[sibling].toString('hex') });
    index = Math.floor(index / 2);
  }
  return path;
}

/** @param {string} proof @param {PathStep[]} path @param {string | null} root */
export function verifyMerklePath(proof, path, root) {
  if (!isLedgerHash(proof) || !isLedgerHash(root) || !Array.isArray(path) || path.length > 64) return false;
  let hash = leafHash(proof);
  for (const step of path) {
    if (!step || typeof step !== 'object' || Array.isArray(step) || Object.keys(step).length !== 2 ||
        !Object.hasOwn(step, 'side') || !Object.hasOwn(step, 'hash') ||
        (step.side !== 'left' && step.side !== 'right') || !isLedgerHash(step.hash)) return false;
    const sibling = Buffer.from(step.hash, 'hex');
    hash = step.side === 'left' ? nodeHash(sibling, hash) : nodeHash(hash, sibling);
  }
  return hash.toString('hex') === root;
}

// One day's ledger: its entries in game-ID order and their root.
/**
 * @template {import('./types.js').LedgerEntry} E
 * @param {E[]} entries
 * @returns {{ entries: E[], root: string | null }}
 */
export function dayLedger(entries) {
  if (!Array.isArray(entries)) throw new TypeError('Expected a list of ledger entries.');
  for (const entry of entries) {
    if (typeof entry?.id !== 'string' || !entry.id) throw new TypeError('Missing game ID.');
  }
  const sorted = [...entries].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // An ID must name exactly one leaf when a receipt is requested.
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].id === sorted[i - 1].id) throw new TypeError('Duplicate game ID.');
  }
  return { entries: sorted, root: merkleRoot(sorted.map((e) => e.proof)) };
}
// What the game writes on a chain for a closed day: readable by anyone on a block explorer.
/** @type {(day: string, root: string | null, games: number) => string} */
export const anchorMemo = (day, root, games) => `violent-night/ledger/v1 ${day} ${root} ${games}`;
