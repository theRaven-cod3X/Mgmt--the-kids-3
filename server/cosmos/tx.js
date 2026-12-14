// Cosmos SDK transactions, built by hand: the messages the game sends, the body, the signer's details and fee,
// the document that is signed (SIGN_MODE_DIRECT) and the raw transaction that is broadcast.
// Field numbers follow cosmos/tx/v1beta1/tx.proto, cosmos/bank/v1beta1/tx.proto and cosmwasm/wasm/v1/tx.proto.
import { createHash } from 'node:crypto';
import { Writer, readFields, all, one } from './proto.js';

/** @typedef {{ denom: string, amount: string | number }} Coin */
/** @typedef {{ typeUrl: string, value: Uint8Array }} Msg */

export const SIGN_MODE_DIRECT = 1;
export const TYPE = {
  send: '/cosmos.bank.v1beta1.MsgSend',
  execute: '/cosmwasm.wasm.v1.MsgExecuteContract',
  secp256k1: '/cosmos.crypto.secp256k1.PubKey',
};

/** @type {(c: Coin) => Buffer} */
const coin = ({ denom, amount }) => new Writer().string(1, denom).string(2, String(amount)).finish();
/** @type {(typeUrl: string, value: Uint8Array) => Buffer} */
const any = (typeUrl, value) => new Writer().string(1, typeUrl).bytes(2, value).finish();

/** @param {{ from: string, to: string, amount: Coin[] }} send @returns {Msg} */
export function msgSend({ from, to, amount }) {
  const w = new Writer().string(1, from).string(2, to);
  for (const c of amount) w.message(3, coin(c));
  return { typeUrl: TYPE.send, value: w.finish() };
}
// msg is the contract's JSON message, e.g. { update_members: { add: [...], remove: [...] } }. No funds are ever sent.
/** @param {{ sender: string, contract: string, msg: unknown }} execute @returns {Msg} */
export function msgExecuteContract({ sender, contract, msg }) {
  return { typeUrl: TYPE.execute, value: new Writer().string(1, sender).string(2, contract).bytes(3, Buffer.from(JSON.stringify(msg), 'utf8')).finish() };
}

/** @param {{ messages: Msg[], memo?: string, timeoutHeight?: number | bigint }} body @returns {Buffer} */
export function txBody({ messages, memo = '', timeoutHeight = 0 }) {
  const w = new Writer();
  for (const m of messages) w.message(1, any(m.typeUrl, m.value));
  return w.string(2, memo).uint64(3, timeoutHeight).finish();
}
/** @param {{ publicKey: Uint8Array, sequence: number | bigint, fee: { amount: Coin[], gasLimit: number | bigint } }} info @returns {Buffer} */
export function authInfo({ publicKey, sequence, fee }) {
  const pubKey = any(TYPE.secp256k1, new Writer().bytes(1, publicKey).finish());
  const modeInfo = new Writer().message(1, new Writer().uint64(1, SIGN_MODE_DIRECT).finish()).finish();
  const signerInfo = new Writer().message(1, pubKey).message(2, modeInfo).uint64(3, sequence).finish();
  const feeWriter = new Writer();
  for (const c of fee.amount) feeWriter.message(1, coin(c));
  feeWriter.uint64(2, fee.gasLimit);
  return new Writer().message(1, signerInfo).message(2, feeWriter.finish()).finish();
}
/** @type {(doc: { bodyBytes: Uint8Array, authInfoBytes: Uint8Array, chainId: string, accountNumber: number | bigint }) => Buffer} */
export const signDoc = ({ bodyBytes, authInfoBytes, chainId, accountNumber }) =>
  new Writer().bytes(1, bodyBytes).bytes(2, authInfoBytes).string(3, chainId).uint64(4, accountNumber).finish();
/** @param {{ bodyBytes: Uint8Array, authInfoBytes: Uint8Array, signatures: Uint8Array[] }} tx @returns {Buffer} */
export function txRaw({ bodyBytes, authInfoBytes, signatures }) {
  const w = new Writer().bytes(1, bodyBytes).bytes(2, authInfoBytes);
  for (const s of signatures) w.message(3, s); // every signature is written, even an empty one (for simulation)
  return w.finish();
}
// The hash explorers and the chain use for a transaction: SHA-256 of its bytes, in capitals.
/** @type {(bytes: Uint8Array) => string} */
export const txHash = (bytes) => createHash('sha256').update(bytes).digest('hex').toUpperCase();

// ---------- reading (for tests, and for anyone who wants to check what the game sends) ----------
// Length-delimited fields come back as Buffers and varints as BigInts; the field numbers say which is which.
/** @type {(b: bigint | Buffer | undefined) => string} */
const str = (b) => (b ? /** @type {Buffer} */ (b).toString('utf8') : '');
/** @type {(b: bigint | Buffer) => Coin} */
const readCoin = (b) => { const f = readFields(/** @type {Buffer} */ (b)); return { denom: str(one(f, 1)), amount: str(one(f, 2)) }; };
/** @param {Uint8Array} bytes */
export function decodeTx(bytes) {
  const raw = readFields(bytes);
  const bodyBytes = /** @type {Buffer} */ (one(raw, 1)), authInfoBytes = /** @type {Buffer} */ (one(raw, 2)), signatures = /** @type {Buffer[]} */ (all(raw, 3));
  const body = readFields(bodyBytes);
  const messages = all(body, 1).map((m) => {
    const f = readFields(/** @type {Buffer} */ (m)), typeUrl = str(one(f, 1)), value = /** @type {Buffer} */ (one(f, 2) || Buffer.alloc(0)), v = readFields(value);
    if (typeUrl === TYPE.send) return { typeUrl, from: str(one(v, 1)), to: str(one(v, 2)), amount: all(v, 3).map(readCoin) };
    if (typeUrl === TYPE.execute) return { typeUrl, sender: str(one(v, 1)), contract: str(one(v, 2)), msg: JSON.parse(str(one(v, 3)) || 'null') };
    return { typeUrl, value };
  });
  const auth = readFields(authInfoBytes);
  const signer = readFields(/** @type {Buffer} */ (one(auth, 1))), fee = readFields(/** @type {Buffer} */ (one(auth, 2) || Buffer.alloc(0)));
  const pubAny = readFields(/** @type {Buffer} */ (one(signer, 1))), mode = readFields(/** @type {Buffer} */ (one(readFields(/** @type {Buffer} */ (one(signer, 2))), 1)));
  return {
    bodyBytes, authInfoBytes, signatures, messages, memo: str(one(body, 2)), timeoutHeight: one(body, 3) ?? 0n,
    signer: { typeUrl: str(one(pubAny, 1)), publicKey: one(readFields(/** @type {Buffer} */ (one(pubAny, 2))), 1), mode: Number(one(mode, 1) ?? 0n), sequence: one(signer, 3) ?? 0n },
    fee: { amount: all(fee, 1).map(readCoin), gasLimit: one(fee, 2) ?? 0n },
  };
}
