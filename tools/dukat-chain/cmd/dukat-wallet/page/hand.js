// Drawing on the next board by hand, at every growth of a world. The chain knows the same field (../../../mining/hand.go):
// 64 by 64 squares around the corner where the old board ends. The old board lies in its top left quarter, where nobody
// can draw, and the rest is new ground.
export const HAND = 64, CORNER = HAND / 2;
/** Whether a square of the field is new ground. @param {number} i */
export const onNew = (i) => i % HAND >= CORNER || Math.floor(i / HAND) >= CORNER;
/** The drawing as the chain wants it: one bit a square, the lowest first, in base 64. Nothing drawn is an empty text. @param {Uint8Array} cells */
export function handText(cells) {
  if (!cells.some(Boolean)) return '';
  const bits = new Uint8Array(cells.length / 8);
  cells.forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7); });
  return btoa(String.fromCharCode(...bits));
}
/** The other way round. @param {string} text */
export function handCells(text) {
  const bits = atob(text);
  return Uint8Array.from({ length: HAND * HAND }, (_, i) => (bits.charCodeAt(i >> 3) >> (i & 7)) & 1);
}
