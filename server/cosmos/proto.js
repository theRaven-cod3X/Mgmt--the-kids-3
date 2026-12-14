// The small part of Protocol Buffers that Cosmos transactions need: varints, strings, bytes and nested messages.
// Fields are written in the order they are added (callers add them by field number) and empty scalars are left out,
// which is the "deterministic" encoding the Cosmos SDK signs (ADR-027).
export class Writer {
  constructor() { this.parts = /** @type {Uint8Array[]} */ ([]); }
  /** @param {number | bigint} n */
  varint(n) {
    let v = BigInt(n);
    const out = [];
    do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; out.push(b); } while (v);
    this.parts.push(Uint8Array.from(out));
    return this;
  }
  /** @param {number} field @param {number} wire */
  key(field, wire) { return this.varint((field << 3) | wire); }
  /** @param {number} field @param {number | bigint | null} [n] @returns {this} */
  uint64(field, n) { return n === undefined || n === null || BigInt(n) === 0n ? this : this.key(field, 0).varint(n); }
  /** @param {number} field @param {Uint8Array | null} [buf] @returns {this} */
  bytes(field, buf) { return !buf || !buf.length ? this : this.key(field, 2).varint(buf.length).raw(buf); }
  /** @param {number} field @param {string | null} [text] @returns {this} */
  string(field, text) { return text ? this.bytes(field, Buffer.from(text, 'utf8')) : this; }
  // A nested message or an element of a repeated field: always written, even when empty.
  /** @param {number} field @param {Uint8Array} buf @returns {this} */
  message(field, buf) { return this.key(field, 2).varint(buf.length).raw(buf); }
  /** @param {ArrayLike<number>} buf @returns {this} */
  raw(buf) { this.parts.push(Uint8Array.from(buf)); return this; }
  /** @returns {Buffer} */
  finish() { return Buffer.concat(this.parts); }
}

// Reads one message into [{ field, wire, value }]: value is a BigInt for varints and a Buffer for length-delimited fields.
/** @typedef {{ field: number, wire: number, value: bigint | Buffer }} ProtoField */
/** @param {Uint8Array} buf @returns {ProtoField[]} */
export function readFields(buf) {
  /** @type {ProtoField[]} */
  const out = [];
  let at = 0;
  const varint = () => { let v = 0n, shift = 0n, b; do { if (at >= buf.length) throw new Error('Truncated varint'); b = buf[at++]; v |= BigInt(b & 0x7f) << shift; shift += 7n; } while (b & 0x80); return v; };
  while (at < buf.length) {
    const key = Number(varint()), field = key >>> 3, wire = key & 7;
    if (wire === 0) out.push({ field, wire, value: varint() });
    else if (wire === 2) { const len = Number(varint()); if (at + len > buf.length) throw new Error('Truncated field'); out.push({ field, wire, value: Buffer.from(buf.subarray(at, at + len)) }); at += len; }
    else throw new Error(`Unsupported wire type ${wire}`);
  }
  return out;
}
// Helpers for reading: every value of a field, or the first one.
/** @type {(fields: ProtoField[], n: number) => (bigint | Buffer)[]} */
export const all = (fields, n) => fields.filter((f) => f.field === n).map((f) => f.value);
/** @type {(fields: ProtoField[], n: number) => bigint | Buffer | undefined} */
export const one = (fields, n) => all(fields, n)[0];
