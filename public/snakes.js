// The logo: a smooth green snake and a snake made of squares, each biting the other's tail.
// `fraction` (0..1) is how much of the ring has grown; 1 is the closed ring.
/**
 * @param {number} [fraction]
 * @param {{ green?: string, gold?: string, eye?: string, label?: string }} [colours]
 * @returns {string} the <svg>
 */
export function snakeRing(fraction = 1, { green = '#3E9B5F', gold = '#E39B1C', eye = '#1E2A44', label = 'Two snakes in a ring, each biting the other’s tail' } = {}) {
  const R = 70, C = 100;
  /** @param {number} n */
  const f = (n) => n.toFixed(1);
  /** @param {number} r @param {number} deg @returns {[number, number]} */
  const pt = (r, deg) => { const a = (deg * Math.PI) / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };

  const end = 4 + 162 * fraction;
  const outer = [], inner = [];
  for (let d = 4; d <= end + 0.01; d += 3) {
    const t = (d - 4) / Math.max(1, end - 4);
    const w = 1.5 + 10.5 * Math.pow(t, 0.75);
    outer.push(pt(R + w, d));
    inner.push(pt(R - w, d));
  }
  const body = 'M' + outer.concat(inner.reverse()).map((p) => f(p[0]) + ' ' + f(p[1])).join(' L') + ' Z';
  const head = pt(R, end + 2), headEye = pt(R + 6, end + 4);

  const count = Math.max(2, Math.round(11 * fraction));
  let sizes = [];
  for (let i = 0; i < count; i++) sizes.push(7 + (15 * i) / Math.max(1, count - 1));
  sizes.push(30);
  const angles = [0];
  for (let i = 1; i < sizes.length; i++) angles.push(angles[i - 1] + ((sizes[i - 1] / 2 + sizes[i] / 2 + 2.5) / R) * (180 / Math.PI));
  const scale = (163 * fraction) / angles[angles.length - 1];
  if (scale < 1) sizes = sizes.map((v) => v * scale);
  /** @param {[number, number]} c @param {number} s @param {number} deg */
  const box = (c, s, deg) => {
    const a = (deg * Math.PI) / 180, cs = (Math.cos(a) * s) / 2, sn = (Math.sin(a) * s) / 2;
    return 'M' + [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((v) => f(c[0] + v[0] * cs - v[1] * sn) + ' ' + f(c[1] + v[0] * sn + v[1] * cs)).join(' L') + ' Z ';
  };
  let squares = '', squareEye = '';
  sizes.forEach((s, i) => {
    const d = 185 + angles[i] * scale;
    squares += box(pt(R, d), s, d);
    if (i === sizes.length - 1) squareEye = box(pt(R + 7, d + 3), 6, d);
  });

  return `<svg viewBox="0 0 200 200" role="img" aria-label="${label}">
<g class="snake-smooth"><path d="${body}" fill="${green}"/><circle cx="${f(head[0])}" cy="${f(head[1])}" r="16" fill="${green}"/><circle cx="${f(headEye[0])}" cy="${f(headEye[1])}" r="3.2" fill="${eye}"/></g>
<g class="snake-square"><path d="${squares}" fill="${gold}"/><path d="${squareEye}" fill="${eye}"/></g></svg>`;
}
