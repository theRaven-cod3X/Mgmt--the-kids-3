// A small GIF writer for pictures with few colours. Every picture is stored whole.

/**
 * @param {number} width @param {number} height
 * @param {readonly (readonly [number, number, number])[]} colours at most 16
 */
export function gif(width, height, colours) {
  /** @type {Uint8Array[]} */
  const parts = [];
  const word = (/** @type {number} */ n) => [n & 255, n >> 8];
  const table = new Uint8Array(48);
  colours.slice(0, 16).forEach((c, i) => table.set(c, i * 3));
  parts.push(Uint8Array.from([71, 73, 70, 56, 57, 97, ...word(width), ...word(height), 0xB3, 0, 0]), table,
    Uint8Array.from([0x21, 0xFF, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0])); // again and again
  return {
    /** @param {Uint8Array} squares a colour's number for each point @param {number} wait in hundredths of a second */
    add(squares, wait) {
      parts.push(Uint8Array.from([0x21, 0xF9, 4, 4, ...word(wait), 0, 0, 0x2C, 0, 0, 0, 0, ...word(width), ...word(height), 0, 4]), blocks(lzw(squares)), Uint8Array.of(0));
    },
    /** @returns {Uint8Array[]} */
    end: () => [...parts, Uint8Array.of(0x3B)],
  };
}

/** GIF cuts its data into blocks of at most 255. @param {Uint8Array} data */
function blocks(data) {
  const out = new Uint8Array(data.length + Math.ceil(data.length / 255));
  for (let from = 0, to = 0; from < data.length; from += 255) {
    const part = data.subarray(from, from + 255);
    out[to++] = part.length; out.set(part, to); to += part.length;
  }
  return out;
}

/** GIF's compression, for colours of four bits. @param {Uint8Array} squares */
function lzw(squares) {
  const CLEAR = 16, END = 17;
  let out = new Uint8Array(4096), length = 0, held = 0, bits = 0, width = 5, next = END + 1;
  const known = new Int16Array(4096 * 16).fill(-1); // what comes of a code and one more colour
  const put = (/** @type {number} */ code) => {
    held |= code << bits; bits += width;
    while (bits >= 8) {
      if (length === out.length) { const more = new Uint8Array(length * 2); more.set(out); out = more; }
      out[length++] = held & 255; held >>>= 8; bits -= 8;
    }
  };
  put(CLEAR);
  let run = squares[0];
  for (let i = 1; i < squares.length; i++) {
    const at = run * 16 + squares[i];
    if (known[at] >= 0) { run = known[at]; continue; }
    put(run);
    if (next < 4096) {
      if (next === 1 << width) width++;
      known[at] = next++;
    } else { put(CLEAR); known.fill(-1); width = 5; next = END + 1; }
    run = squares[i];
  }
  put(run);
  if (next === 1 << width && width < 12) width++; // the reader has added one more by now
  put(END);
  if (bits) { width = 8 - bits; put(0); }
  return out.slice(0, length);
}
