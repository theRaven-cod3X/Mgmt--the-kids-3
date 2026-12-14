// The small part of Protocol Buffers that Cosmos transactions need: varints, strings, bytes and nested messages.
// Fields are written in the order they are added (callers add them by field number) and empty scalars are left out,
// which is the "deterministic" encoding the Cosmos SDK signs (ADR-027).
export class Writer {
  constructor() { this.parts = []; }
  varint(n) {
    let v = BigInt(n);
    const out = [];
    do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; out.push(b); } while (v);
    this.parts.push(Uint8Array.from(out));
    return this;
  }
  key(field, wire) { return this.varint((field << 3) | wire); }
  uint64(field, n) { return n === undefined || n === null || BigInt(n) === 0n ? this : this.key(field, 0).varint(n); }
  bytes(field, buf) { return !buf || !buf.length ? this : this.key(field, 2).varint(buf.length).raw(buf); }
  string(field, text) { return text ? this.bytes(field, Buffer.from(text, 'utf8')) : this; }
  // A nested message or an element of a repeated field: always written, even when empty.
  message(field, buf) { return this.key(field, 2).varint(buf.length).raw(buf); }
  raw(buf) { this.parts.push(Uint8Array.from(buf)); return this; }
  finish() { return Buffer.concat(this.parts); }
}

// Reads one message into [{ field, wire, value }]: value is a BigInt for varints and a Buffer for length-delimited fields.
export function readFields(buf) {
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
export const all = (fields, n) => fields.filter((f) => f.field === n).map((f) => f.value);
export const one = (fields, n) => all(fields, n)[0];
