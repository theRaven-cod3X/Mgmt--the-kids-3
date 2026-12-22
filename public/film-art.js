// Seven original, self-contained pictures, drawn in squares of the Game of Life like Pip's lands (tools/lands.py).
// Their story and controls live outside the drawing. Each position is in camera coordinates (960 × 540). Animated
// groups sit inside their static poses so even with CSS disabled the last frame still makes sense.
/** @typedef {'title'|'mars'|'earth'|'city'|'window'|'family'|'farewell'} FilmShot */

/** @param {number} count @param {(n: number) => string} paint */
const draw = (count, paint) => Array.from({ length: count }, (_, n) => paint(n)).join('');

/** A sheet of squares. Shapes are given in the drawing's own units, and a square is filled when its middle is inside.
 * @param {number} size the side of a square @param {(x: number, y: number) => boolean} [inside] where drawing is allowed */
export function sheet(size, inside = () => true) {
  /** @type {Map<number, Map<number, string>>} */
  const rows = new Map();
  /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {string} colour @param {(x: number, y: number) => boolean} [test] */
  function fill(x0, y0, x1, y1, colour, test = () => true) {
    for (let j = Math.floor(y0 / size); j < Math.ceil(y1 / size); j++) for (let i = Math.floor(x0 / size); i < Math.ceil(x1 / size); i++) {
      const x = (i + .5) * size, y = (j + .5) * size;
      if (x < x0 || x > x1 || y < y0 || y > y1 || !inside(x, y) || !test(x, y)) continue;
      let row = rows.get(j);
      if (!row) rows.set(j, row = new Map());
      row.set(i, colour);
    }
    return self;
  }
  const self = {
    fill,
    /** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} colour */
    rect: (x, y, w, h, colour) => fill(x, y, x + w, y + h, colour),
    /** @param {number} x @param {number} y @param {number} rx @param {number} ry @param {string} colour @param {number} [top] @param {number} [bottom] */
    disc: (x, y, rx, ry, colour, top = y - ry, bottom = y + ry) => fill(x - rx, top, x + rx, bottom, colour, (a, b) => ((a - x) / rx) ** 2 + ((b - y) / ry) ** 2 <= 1),
    /** @param {number[]} points x and y in turn @param {string} colour */
    shape(points, colour) {
      const xs = points.filter((_, i) => i % 2 === 0), ys = points.filter((_, i) => i % 2);
      return fill(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), colour, (x, y) => {
        let odd = false;
        for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
          if ((ys[i] > y) !== (ys[j] > y) && x < (xs[j] - xs[i]) * (y - ys[i]) / (ys[j] - ys[i]) + xs[i]) odd = !odd;
        }
        return odd;
      });
    },
    /** One path for each colour, a run of squares at a time. A moving sheet gets a hair of its own colour, which closes the seams.
     * @param {boolean} [moving] */
    svg(moving = false) {
      /** @type {Map<string, string>} */
      const paths = new Map();
      for (const [j, row] of rows) {
        for (const i of [...row.keys()].sort((a, b) => a - b)) {
          const colour = row.get(i);
          if (!colour || row.get(i - 1) === colour) continue;
          let n = 1;
          while (row.get(i + n) === colour) n++;
          paths.set(colour, (paths.get(colour) ?? '') + `M${+(i * size).toFixed(2)} ${+(j * size).toFixed(2)}h${+(n * size).toFixed(2)}v${size}h-${+(n * size).toFixed(2)}z`);
        }
      }
      return [...paths].map(([colour, d]) => `<path fill="${colour}"${moving ? ` stroke="${colour}" stroke-width=".6"` : ' shape-rendering="crispEdges"'} d="${d}"/>`).join('');
    },
  };
  return self;
}

/** Light in three steps, like the squares around a lantern. @param {number} r @param {string} colour @param {number} [size] @param {number} [ry] */
export const glow = (r, colour, size = 6, ry = r) => [1, .7, .42].map(part =>
  `<g opacity=".15">${sheet(size).disc(0, 0, r * part, ry * part, colour).svg()}</g>`).join('');

export const S = 6;
/** Bands of sky; where two meet, one row is a quarter and one row half of the next colour. Fixed stars stay in place from shot to shot.
 * @param {string[]} bands @param {number} [foot] where the last band begins */
export function sky(bands, foot = 432) {
  const step = Math.round(foot / (bands.length - 1) / S) * S;
  return `<defs>
  <path id="fa-star" d="M-3-9h6v6h6v6h-6v6h-6v-6h-6v-6h6z"/>
  <g id="fa-moon">${glow(96, '#ffd98f')}${sheet(S).disc(0, 0, 45, 45, '#ffe9b0').fill(-48, -48, 48, 48, '#f2c46e', (x, y) => x * x + y * y <= 2025 && x + y > 27).svg()}</g>
  <g id="fa-heart">${sheet(5).shape([-20, -20, -5, -20, -5, -15, 5, -15, 5, -20, 20, -20, 25, -15, 25, 0, 0, 25, -25, 0, -25, -15], '#ff5f7e').rect(-20, -15, 10, 5, '#ffc2cb').rect(-20, -10, 5, 5, '#ffc2cb').svg(true)}</g>
  <g id="fa-beacon">${glow(48, '#ffd166')}<use href="#fa-star" fill="#fff3c8"/></g>
</defs>
<path fill="${bands[0]}" d="M0 0H960V540H0z"/>
${bands.slice(1).map((colour, i) => { const y = (i + 1) * step; return `<path fill="${colour}" d="M0 ${y}H960V540H0z"/><path stroke="${colour}" stroke-width="${S}" stroke-dasharray="6 18" d="M0 ${y - 9}H960"/><path stroke="${colour}" stroke-width="${S}" stroke-dasharray="6 6" d="M6 ${y - 3}H960"/>`; }).join('')}
<g fill="#ffe9b0">${draw(118, i => {
  const x = 12 + Math.floor((193 * i + i * i * 19) % 932 / S) * S, y = 12 + Math.floor((127 * i + i * i * 31 + 53) % 500 / S) * S;
  return i % 11 ? `<path opacity=".${3 + i % 6}" d="M${x} ${y}h${S}v${S}h-${S}z"/>`
    : `<g transform="translate(${x + 3} ${y + 3})"><use class="fa-twinkle" href="#fa-star" style="animation-delay:-${i % 3}s"/></g>`;
})}</g>`;
}
const SPACE = ['#0a1130', '#0f1540', '#161a4e', '#1f1f5c', '#2b2468', '#3b2a72', '#4f317b'];
export const DUSK = ['#20143f', '#2c1848', '#3a1c52', '#54265a', '#75325f', '#9c4862', '#c96a60', '#e58560'];
const MARS = ['#1e1038', '#2a1340', '#3f1848', '#5b204c', '#7d2a4c', '#a63f48', '#cf5a42', '#e8703f'];

/** Pip, the same little ghost as on every land. Finer squares give him a smile. @param {number} size */
export function pip(size) {
  const eye = Math.max(size, 7), fine = size < 4;
  const body = sheet(size).shape([-15, -26, -25, -46, -19, -48, -9, -28], '#f6f3ff').shape([15, -26, 25, -46, 19, -48, 9, -28], '#f6f3ff')
    .disc(-22, -47, 7.5, 7.5, '#7fe9d8').disc(22, -47, 7.5, 7.5, '#7fe9d8')
    .disc(0, 0, 35, 35, '#f6f3ff', -35, 0).rect(-35, 0, 70, 26, '#f6f3ff')
    .rect(-35, 25, 15, 11, '#f6f3ff').rect(-7.5, 25, 15, 11, '#f6f3ff').rect(20, 25, 15, 11, '#f6f3ff')
    .rect(-27, 10, 10, 5, '#ff9fb0').rect(17, 10, 10, 5, '#ff9fb0');
  if (fine) body.fill(20, -20, 35, 36, '#ddd6f2', (x, y) => x > 35 - 7 && (y > 0 || x * x + y * y <= 1225) && (y < 25 || x > 20));
  const u = size, y = Math.round(13 / u) * u;
  if (size < 5) body.rect(-3 * u, y, u, u, '#14173a').rect(2 * u, y, u, u, '#14173a').rect(-2 * u, y + u, 4 * u, u, '#14173a');
  return `${body.svg(true)}<g class="fa-eyes" fill="#14173a"><path d="M${-12 - eye / 2}-7h${eye}V7h-${eye}zM${12 - eye / 2}-7h${eye}V7h-${eye}z"/></g>`;
}

/** @param {string} crew */
const hull = crew => `<g class="fa-hover">
  <g transform="translate(0 52)">${glow(110, '#7fe9d8', 4, 32)}</g>
  ${sheet(4).disc(0, 28, 62, 25, '#3b2a72').disc(0, 45, 37, 10, '#7fe9d8').disc(0, 11, 97, 29, '#ff6b6b').disc(0, 16, 90, 24, '#b93a5c', 18, 44)
    .disc(0, 3, 96, 22, '#fff1dc').disc(0, 0, 63, 62, '#6fb3c6', -62, 6).disc(0, 0, 55, 54, '#24407c', -54, 6).rect(-44, -28, 4, 12, '#d9ffff').rect(-40, -36, 4, 8, '#d9ffff').rect(-36, -40, 8, 4, '#d9ffff').svg(true)}
  ${crew}
  ${sheet(4).disc(0, 2, 66, 14, '#cbc5e8', 2, 16).disc(0, 10, 60, 11, '#fff1dc', 12, 22).svg(true)}
  <g fill="#ffd166">${draw(5, i => `<path class="fa-port" d="M${(i - 2) * 34 - 4} ${[18,24,27,24,18][i]}h8v8h-8z" style="animation-delay:${i * 160}ms"/>`)}</g>
</g>`;
const ship = hull(`<g transform="translate(0 -14) scale(.8)">${pip(5)}</g>`);

// Pip steps out of the saucer to say thank you: little mittens, a bow, a wave and hearts that rise.
// The resting pose (arm up, hearts above) reads as a thank-you even without animation.
const thankful = `<g class="fa-float-in"><g class="fa-hover">
  ${glow(88, '#ffd166', 4)}
  <g class="fa-bow">
    ${sheet(4).shape([-31, 8, -31, 18, -48, 34, -56, 28, -44, 14], '#f6f3ff').disc(-50, 31, 8, 8, '#ff9fb0').svg(true)}
    <g class="fa-wave">${sheet(4).shape([31, 0, 31, 12, 44, 6, 60, -20, 52, -24, 40, -6], '#f6f3ff').disc(56, -24, 8, 8, '#ff9fb0').svg(true)}</g>
    ${pip(4)}
    <g class="fa-bow-eyes" fill="#14173a" opacity="0">
      <path d="M-20 0h4v4h-4zM-16-4h8v4h-8zM-8 0h4v4h-4zM4 0h4v4H4zM8-4h8v4H8zM16 0h4v4h-4z"/>
    </g>
  </g>
  ${[[-24,-76,.46],[22,-100,.58],[-4,-136,.38]].map(([x, y, size], i) => `<g transform="translate(${x} ${y}) scale(${size})">
    <g class="fa-rise" style="animation-delay:${2300 + i * 700}ms"><use href="#fa-heart"/></g>
  </g>`).join('')}
</g></g>`;

// Life cells light up from the edges of a heart.
function title() {
  const rows = ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000'];
  return `${sky(SPACE)}
    <g transform="translate(480 270)">${glow(420, '#7e4fb5', 12, 300)}</g>
    <g transform="translate(480 275) rotate(-17)">
      <ellipse rx="351" ry="102" fill="none" stroke="#c9b8ff" stroke-width="6" opacity=".4" stroke-dasharray="6 18"/>
      <g transform="scale(1 .29)">
        <g class="fa-orbit" transform="translate(-351 0)" style="animation-delay:-5s"><g transform="scale(1 3.45) rotate(17)">
          ${glow(36, '#ffd166')}<path d="M-9-9H9V9H-9z" fill="#ffd982"/>
        </g></g>
        <g class="fa-orbit" transform="translate(286 -200)" style="animation-delay:-9s"><g transform="scale(1 3.45) rotate(17)">
          ${glow(36, '#7fe9d8')}<path d="M-9-9H9V9H-9z" fill="#7fe9d8"/>
        </g></g>
      </g>
    </g>
    <g transform="translate(480 250)">
      ${rows.map((row, y) => draw(row.length, x => row[x] === '0' ? '' :
        `<g transform="translate(${(x-4)*54+3} ${(y-3)*54+3})"><path class="fa-cell" d="M0 0H48V48H0z"
         fill="${x < 3 && y < 2 ? '#ffa5b0' : ['#ffc36b','#ff9d6e','#ff7d6b','#ff5f7e','#d9487d','#a83a92'][y]}" style="animation-delay:${(x + y) * 85}ms"/></g>`)).join('')}
      <g transform="translate(0 6) scale(2.4)"><g class="fa-hello"><g class="fa-hover">${pip(2.5)}</g></g></g>
    </g>`;
}

/** A row of hills in squares: the crest is lit, and a few lighter squares lie on the slope.
 * @param {ReturnType<typeof sheet>} on @param {[number, number]} span @param {(x: number) => number} crest @param {string} colour @param {string} lit @param {string} [fleck] the colour of the squares on the slope */
export function hills(on, [from, to], crest, colour, lit, fleck = lit) {
  for (let x = from, i = 0; x < to; x += S, i++) {
    const y = Math.round(crest(Math.floor(i / 2) * 2 * S + from) / S) * S;
    on.rect(x, y, S, 546 - y, colour).rect(x, y, S, S, lit);
    for (let k = 3; y + k * S < 540; k++) if ((i * 37 + k * 53 + i * k * 7) % 41 === 0) on.rect(x, y + k * S, S, S, fleck);
  }
  return on;
}

function mars() {
  const land = sheet(S);
  hills(land, [0, 960], x => 318 + 30 * Math.sin(x * .0062 + .3) + 13 * Math.sin(x * .0166), '#6e2744', '#a63f48');
  hills(land, [0, 960], x => 368 + 17 * Math.sin(x * .0075 + 2.9) + 9 * Math.sin(x * .017 + 1), '#5a1f3a', '#e0693f', '#8f354a');
  // The glass houses Pip leaves behind, their windows still lit.
  for (const [x, r] of [[132, 48], [216, 30], [768, 54], [864, 36]]) {
    land.disc(x, 426, r, r, '#bfe6ea', 426 - r, 426).fill(x, 426 - r, x + r, 426, '#6fb3c6', (a, b) => (a - x) ** 2 + (b - 426) ** 2 <= r * r && a - x + b - 426 > -r * .2)
      .rect(x - 3, 426 - r, 6, r, '#4e8ea6').rect(x - 21, 402, 12, 12, '#ffd982').rect(x + 9, 402, 12, 12, '#ffd982');
  }
  hills(land, [0, 960], x => 424 + 7 * Math.sin(x * .008 + 4.4) + 4 * Math.sin(x * .021), '#3a1230', '#ff8a4c', '#6e2744');
  for (const [x, y, w] of [[90, 474, 60], [270, 504, 42], [636, 486, 72], [846, 510, 48], [396, 468, 30]]) land.rect(x, y, w, 12, '#2a0f2a').rect(x, y + 12, w, 6, '#8f354a');
  return `${sky(MARS, 330)}
  <g transform="translate(153 126)">${sheet(S).disc(0, 0, 44, 44, '#a77be8').fill(-44, -44, 44, 44, '#d9b8ff', (x, y) => x * x + y * y <= 1936 && x + y < -14)
    .shape([-90, 30, -84, 42, 90, -30, 84, -42], '#ffd982').disc(0, 0, 44, 44, '#d9b8ff', -44, -6).svg()}</g>
  ${land.svg()}
  <g class="fa-shadow">${sheet(S).disc(473, 440, 110, 13, '#210a22').svg()}</g>
  <g transform="translate(475 425)">
    <g class="fa-liftoff" opacity="0">${glow(182, '#7fe9d8', 6, 47)}</g>
    <g class="fa-dust" opacity="0">${sheet(S).disc(-140, -6, 42, 18, '#ffb07c').disc(-96, -14, 36, 24, '#ffb07c').disc(100, -14, 36, 24, '#ffb07c').disc(144, -6, 42, 18, '#ffb07c')
      .rect(-234, -36, 72, 6, '#ffe0a6').rect(-210, 6, 60, 6, '#ffe0a6').rect(174, -36, 60, 6, '#ffe0a6').rect(150, 6, 72, 6, '#ffe0a6').svg(true)}</g>
  </g>
  <g transform="translate(475 236) scale(1.6)"><g class="fa-launch">${ship}</g></g>`;
}

function earth() {
  const round = (/** @type {number} */ x, /** @type {number} */ y) => x * x + y * y <= 222 * 222;
  const globe = sheet(S, round).disc(0, 0, 222, 222, '#2a7fc4')
    .fill(-222, -222, 222, 222, '#3fc1cf', (x, y) => (x + 90) ** 2 + (y + 96) ** 2 < 120 ** 2)
    .fill(-222, -222, 222, 222, '#3fa0d0', (x, y) => { const d = (x + 90) ** 2 + (y + 96) ** 2; return d >= 120 ** 2 && d < 190 ** 2; });
  const night = (/** @type {number} */ x, /** @type {number} */ y) => (x + 74) ** 2 + (y + 74) ** 2 > 236 ** 2;
  globe.fill(-222, -222, 222, 222, '#24407c', night);
  const lands = [[-224,-65,-159,-145,-113,-150,-97,-179,-12,-201,-4,-166,-45,-140,-56,-102,-97,-76,-139,-71,-148,-34,-117,-11,-122,7,-165,-25,-179,-65],
    [-124,7,-79,-10,-68,9,-25,28,-29,68,-57,89,-90,168,-87,187,-117,161,-108,97,-131,59],
    [247,-118,118,-207,54,-143,22,-140,31,-119,14,-99,54,-84,47,-66,16,-71,-17,-23,-8,26,42,22,68,114,99,97,113,37,142,-19,118,-23,93,-62,116,-62,152,-29,155,2,177,7,180,-29,218,-48]];
  let dusk = '';
  for (const land of lands) {
    globe.shape(land, '#4dbb74');
    // The night side of each land: the same shape again, only where the light has gone.
    dusk += sheet(S, (x, y) => round(x, y) && night(x, y)).shape(land, '#1f5a55').svg(true);
  }
  return `${sky(SPACE)}<defs><clipPath id="fa-earth"><circle r="222"/></clipPath></defs>
  <g transform="translate(704 270)"><g class="fa-approach">
    ${glow(318, '#4e72e8', 12)}
    ${sheet(S).disc(0, 0, 230, 230, '#a9e4ff').svg(true)}
    ${globe.svg(true)}${dusk}
    <g clip-path="url(#fa-earth)"><g class="fa-clouds" opacity=".88">${sheet(S).rect(-252, -138, 96, 12, '#fff1dc').rect(-180, -126, 108, 12, '#fff1dc').rect(-90, -114, 72, 12, '#fff1dc').rect(24, -114, 84, 12, '#fff1dc').rect(78, -126, 72, 12, '#fff1dc')
      .rect(-84, 114, 60, 12, '#fff1dc').rect(-42, 126, 120, 12, '#fff1dc').rect(66, 114, 96, 12, '#fff1dc').rect(150, 126, 90, 12, '#fff1dc').rect(-204, 0, 54, 12, '#fff1dc').rect(-168, 12, 54, 12, '#fff1dc')
      .rect(-198, 84, 48, 6, '#fff1dc').rect(-162, 96, 60, 6, '#fff1dc').rect(54, -54, 78, 6, '#fff1dc').rect(114, -66, 60, 6, '#fff1dc').svg(true)}</g></g>
    <g transform="translate(47 -107)">
      <g class="fa-signal">
        <path class="fa-echo" d="M-36-36H36V36H-36z" fill="none" stroke="#fff3c8" stroke-width="6" stroke-dasharray="6 6" opacity="0"/>
        <use href="#fa-beacon"/>
      </g>
    </g>
  </g></g>
  <g transform="translate(224 242) scale(1.32)"><g class="fa-travel">
    <path class="fa-stream" d="M-380 44H-60M-480 60H-70M-420 28H-90" stroke="#7fe9d8" stroke-width="5"/>
    ${ship}
  </g></g>`;
}

const WALLS = ['#6b3a78', '#833f6e', '#4f3277'], ROOFS = ['#d9644f', '#3c2660'];
/** A house of the village: a stepped roof and windows, some lit.
 * @param {ReturnType<typeof sheet>} on @param {number} x @param {number} top @param {number} w @param {number} n */
export function house(on, x, top, w, n) {
  const roof = ROOFS[n % 2];
  on.rect(x, top, w, 552 - top, WALLS[n % 3]).rect(x + w - S, top, S, 552 - top, '#2e1b50');
  for (let i = 0; i * 12 < w + 12; i++) on.rect(x - S + i * S, top - S - i * S, w + 12 - i * 12, S, roof);
  on.rect(x + w - 24, top - 42, 12, 24, '#2e1b50');
  for (let j = 0, y = top + 18; y < 520; y += 36, j++) for (let i = 0, wx = x + 12; wx + 12 < x + w; wx += 24, i++) {
    on.rect(wx, y, 12, 18, ['#ffd982', '#e98f6a', '#2a1746', '#2a1746', '#ffe9b0'][(n + i + j * 3) % 5]);
  }
}
// An unnamed city. Three layers of squares move at different speeds as the ship drifts past.
/** The layers never change, so they are drawn once. */
let townDrawn = '';
function town() {
  if (townDrawn) return townDrawn;
  const towers = [96, 142, 48, 72, 126, 54, 66, 90, 66, 108, 60, 96, 42];
  const far = sheet(S), roofs = sheet(S), near = sheet(S);
  hills(far, [-102, 1062], x => 270 + 27 * Math.sin(x * .0066 + 2) + 13 * Math.sin(x * .017 + 4), '#5a2a60', '#8c3c63');
  hills(far, [-102, 1062], x => 312 + 15 * Math.sin(x * .009 + .5) + 8 * Math.sin(x * .02), '#48245a', '#6b2f62');
  for (let i = 0; i < 32; i++) {
    const x = -102 + i * 36, y = 378 - Math.round(towers[i % 13] / 12) * S;
    far.rect(x, y, 30, 170, '#3a1f54');
    for (let k = 0; k < (i % 7 === 1 ? 9 : 2); k++) far.rect(x + 6 + (k > 2 ? 6 : 0), y - (k + 1) * S, k > 2 ? 6 : 18, S, '#3a1f54');
  }
  // The clock tower, with the light Pip saw from the sky.
  roofs.rect(726, 246, 72, 300, WALLS[0]).rect(792, 246, 6, 300, '#2e1b50').rect(714, 234, 96, 12, ROOFS[0]);
  for (let i = 0; i < 16; i++) roofs.rect(726 + Math.floor(i / 2.6) * S, 228 - i * S, 72 - Math.floor(i / 2.6) * 12, S, ROOFS[0]);
  roofs.rect(759, 114, 6, 30, '#2e1b50').disc(762, 282, 21, 21, '#ffe9b0').rect(759, 267, 6, 18, '#2a1746').rect(759, 279, 14, 6, '#2a1746');
  for (const x of [744, 762, 780]) roofs.rect(x - 6, 318, 6, 48, '#ffd982');
  for (let i = 0; i < 14; i++) house(roofs, i * 96 - 192, Math.round((468 - towers[i % 13]) / S) * S, 84, i);
  hills(near, [-312, 1062], x => 486 + 21 * Math.sin(x * .011 + 1) + 11 * Math.sin(x * .027), '#1b1136', '#5b2c56');
  for (let i = 0; i < 15; i++) {
    const x = Math.round((i * 99 - 228) / S) * S, h = [16, 9, 19, 13, 8, 7, 11, 5][i % 8];
    near.rect(x - 3, 546 - 24, 6, 24, '#1b1136');
    for (let k = 0; k < h; k++) near.rect(x - 3 - Math.floor((k % 5 + k / 2) / 1.6) * S, 528 - (h - k) * S, 6 + Math.floor((k % 5 + k / 2) / 1.6) * 12, S, '#1b1136');
  }
  return townDrawn = `<use href="#fa-moon" x="144" y="108"/>
  <g class="fa-clouds" opacity=".34">${sheet(S).rect(66, 198, 306, 6, '#ffb48a').rect(156, 186, 114, 12, '#ffb48a').rect(672, 132, 222, 6, '#ffb48a').rect(738, 120, 84, 12, '#ffb48a').rect(438, 234, 420, 6, '#ffb48a').rect(588, 222, 144, 12, '#ffb48a').svg(true)}</g>
  <g class="fa-hills">${far.svg(true)}</g>
  <g class="fa-roofs">${roofs.svg(true)}
    <g transform="translate(762 111)"><use class="fa-signal" href="#fa-beacon"/></g>
    ${draw(14, i => `<g transform="translate(${i * 97 - 142} 486)"><g class="fa-lantern" opacity=".28" style="animation-delay:${(i * .24).toFixed(2)}s">${glow(42, '#ffd166')}</g></g>`)}
  </g>
  <g class="fa-near">${near.svg(true)}</g>`;
}

function city() {
  return `${sky(DUSK, 380)}${town()}
    <g transform="translate(474 193) scale(1.13)"><g class="fa-glide">
      <path class="fa-wake-trail" d="M-330 18Q-156 62-19 45" stroke="#7fe9d8" fill="none" stroke-dasharray="5 16" stroke-width="5"/>
      ${ship}
    </g></g>`;
}

// The warm rectangle picked out of the dozens of little windows below.
function windowLight() {
  const wall = sheet(S).rect(450, -60, 600, 670, '#43235e').rect(450, -60, 60, 670, '#5a2a60').rect(450, -60, 12, 670, '#a65570');
  for (let i = 0; i < 40; i++) wall.rect(528 + (i * 7 % 13) * 36, (i * 5 % 23) * 24 + 6, 24, 6, '#54305f');
  wall.rect(552, 54, 354, 372, '#2a1746').rect(570, 66, 318, 348, '#ffc16b')
    .fill(570, 66, 888, 414, '#ffd982', (x, y) => ((x - 729) / 130) ** 2 + ((y - 240) / 140) ** 2 < 1)
    .fill(570, 66, 888, 414, '#ffe9b0', (x, y) => ((x - 729) / 74) ** 2 + ((y - 240) / 84) ** 2 < 1)
    .shape([570, 66, 702, 66, 672, 156, 630, 222, 594, 252, 624, 318, 636, 414, 570, 414], '#d9487d').shape([888, 66, 756, 66, 786, 156, 828, 222, 864, 252, 834, 318, 822, 414, 888, 414], '#d9487d');
  for (const x of [588, 612, 636, 660]) wall.fill(x, 66, x + 6, 414, '#a83a6c', (a, b) => a < 702 - (b - 66) * .55 || (b > 252 && a < 594 + (b - 252) * .4)).fill(1458 - x - 6, 66, 1458 - x, 414, '#a83a6c', (a, b) => a > 756 + (b - 66) * .55 || (b > 252 && a > 864 - (b - 252) * .4));
  wall.rect(558, 54, 12, 366, '#6e3a4e').rect(888, 54, 12, 366, '#6e3a4e').rect(558, 54, 342, 12, '#6e3a4e').rect(723, 66, 12, 348, '#6e3a4e').rect(570, 240, 318, 12, '#6e3a4e')
    .rect(540, 408, 378, 12, '#ffd9a0').rect(546, 420, 366, 24, '#8c4a5e')
    // a flower pot on the sill
    .shape([576, 360, 642, 360, 630, 408, 588, 408], '#d9644f').rect(570, 354, 78, 12, '#ff8a6b').rect(606, 300, 6, 54, '#58c47c').rect(588, 324, 18, 6, '#58c47c').rect(612, 312, 18, 6, '#58c47c')
    .rect(600, 282, 18, 18, '#ffd166').rect(594, 288, 30, 6, '#ffd166').rect(606, 288, 6, 6, '#fff3c8');
  return `${sky(DUSK, 380)}${town()}
  <g class="fa-window">
    ${wall.svg(true)}
    <g class="fa-light-up" opacity=".74"><g transform="translate(729 240)">${glow(330, '#ffd166', 12)}</g></g>
    <g transform="translate(792 324)"><g class="fa-knock"><use href="#fa-heart" transform="scale(1.3)"/></g></g>
    <use class="fa-note" href="#fa-beacon" opacity="0"/>
  </g>
  <g transform="translate(301 244) scale(1.45)"><g class="fa-arrive">${ship}</g></g>`;
}

// The opening heart returns as seven lights, one for each of the dedications.
// The saucer drifts off to wait while Pip floats in front of the city, bows and waves thank you.
function farewell() {
  const lights = [[-79,28], [-108,-40], [-53,-86], [53,-86], [108,-40], [79,28], [0,97]];
  return `${sky(DUSK, 380)}${town()}
    <path class="fa-trail" d="M93 481Q375 286 744 83" stroke="#ffe9b0" fill="none" stroke-width="5" stroke-dasharray="5 20"/>
    <g transform="translate(440 148)">
      <path class="fa-constellation" d="M0 97L-79 28L-108-40L-53-86L0-50L53-86L108-40L79 28L0 97"
        fill="none" stroke="#ffd982" stroke-width="4" opacity=".7" pathLength="1"/>
      ${lights.map(([x, y], i) => `<g transform="translate(${x} ${y})">
        <g class="fa-dedication" style="animation-delay:${1950 + 300 * i}ms"><use href="#fa-beacon"/></g>
      </g>`).join('')}
    </g>
    <g transform="translate(674 117) scale(.5)"><g class="fa-depart">${hull('')}</g></g>
    <g transform="translate(236 222) scale(1.45)">${thankful}</g>`;
}

// A pair of toy-like figures sitting shoulder to shoulder, with room on the rug for Bonnie.
/** @param {boolean} longHair */
export function sitter(longHair) {
  const wool = longHair ? '#ff6b6b' : '#4fa8e8', fold = longHair ? '#c9446a' : '#2f6fb3', hair = longHair ? '#7a3340' : '#3a2038';
  const body = sheet(4);
  if (longHair) body.shape([-44, -56, 44, -56, 56, -40, 56, 64, 44, 80, -44, 80, -56, 64, -56, -40], hair);
  body.rect(-40, 96, 32, 80, '#2e1b50').rect(8, 96, 32, 80, '#2e1b50').rect(-56, 172, 48, 16, '#fff1dc').rect(8, 172, 48, 16, '#fff1dc').rect(-56, 184, 48, 4, '#d8b9a0').rect(8, 184, 48, 4, '#d8b9a0')
    .shape([-44, 32, 44, 32, 56, 44, 66, 84, 60, 112, 40, 120, -40, 120, -60, 112, -66, 84, -56, 44], wool).rect(-48, 112, 96, 8, fold).rect(-40, 76, 4, 28, fold).rect(36, 76, 4, 28, fold)
    .rect(-32, 88, 28, 20, '#ffc792').rect(4, 88, 28, 20, '#ffc792');
  const head = sheet(4).disc(0, 0, 48, 48, '#ffce9d')
    .shape(longHair ? [-56, 24, -56, -36, -32, -60, 32, -60, 56, -36, 56, 24, 44, 4, 24, -8, 4, -36, -16, -12, -44, 4] : [-52, 4, -52, -36, -32, -56, 24, -60, 48, -44, 52, 4, 44, -20, 20, -28, -4, -20, -28, -28, -44, -8], hair)
    .rect(-36, 12, 12, 8, '#f08c76').rect(24, 12, 12, 8, '#f08c76');
  for (const x of [-24, 12]) head.rect(x, 0, 4, 4, hair).rect(x + 4, -4, 8, 4, hair).rect(x + 12, 0, 4, 4, hair);
  head.rect(-12, 16, 4, 4, hair).rect(8, 16, 4, 4, hair).rect(-8, 20, 16, 4, hair);
  return `<g transform="translate(${longHair ? 740 : 604} 249)">${body.svg()}
    <g class="fa-smile" style="animation-delay:${longHair ? 5.2 : 3.2}s">${head.svg(true)}</g>
  </g>`;
}

/** Bonnie's head, looking to the right. */
export const puppyHead = `${sheet(4).disc(0, 0, 41, 41, '#ffbe72').shape([-12, -36, -40, -36, -56, -20, -56, 8, -44, 20, -28, 12, -16, -8], '#904338')
    .shape([-20, 20, 24, 24, 24, 36, 0, 40, -20, 32], '#d9487d').rect(0, 32, 12, 12, '#ffd166')
    .rect(36, 16, 12, 16, '#ff8f87').disc(37, 5, 31, 18, '#fff1dc').rect(48, -12, 20, 16, '#241433').rect(8, -20, 12, 12, '#241433').rect(16, -20, 4, 4, '#fff').rect(28, 12, 24, 4, '#241433').rect(52, 8, 4, 4, '#241433').svg(true)}`;
const puppy = `<g transform="translate(299 459)"><g class="fa-land">
  <g class="fa-tail">${sheet(4).shape([-48, -44, -56, -64, -72, -64, -88, -80, -88, -100, -76, -96, -64, -80, -44, -64], '#e8a04f').svg(true)}</g>
  ${sheet(4).rect(-52, -40, 16, 40, '#d5894c').rect(-24, -36, 16, 36, '#d5894c').rect(12, -36, 16, 36, '#d5894c').rect(36, -40, 16, 40, '#d5894c').rect(-52, -4, 104, 4, '#fff1dc')
    .disc(0, -44, 65, 32, '#fabc68').disc(-28, -62, 24, 16, '#cf7a48').svg(true)}
  <g transform="translate(58 -86)"><g class="fa-nod">${puppyHead}</g></g>
</g></g>`;

// Three gifts travel together to Dad. One stays, one goes to Mom, one to Bonnie.
// The outer translations are the final poses, also used in the still illustration.
function gifts() {
  return draw(3, i => `<g transform="translate(${[392,589,754][i]} ${i ? 145 : 304})">
    <g class="${['fa-to-bonnie','fa-to-dad','fa-to-mom'][i]}">
      <g class="fa-love" style="animation-delay:${2100 + i * 320}ms; --fa-from:${220 - (527 + i * 62)}px">
        <g class="fa-beat">
          ${glow(56, '#ffd166', 5)}
          <use href="#fa-heart"/>
        </g>
      </g>
    </g>
  </g>`);
}

/** The family's room. A festive one keeps the same people and adds a tree, lights and snow (crossroads/homecoming-art.js).
 * @param {{ pane?: string, wall?: string, floor?: string, hat?: string }} [festive] drawings behind the window, on the wall, on the floor and on Pip */
export function family({ pane = '', wall = '', floor = '', hat = '' } = {}) {
  const room = sheet(4).rect(0, 0, 960, 440, '#54305f').rect(0, 440, 960, 100, '#9c4a5a').rect(0, 432, 960, 8, '#e98f6a');
  // Squares in the wallpaper and boards on the floor.
  for (let y = 24, j = 0; y < 420; y += 48, j++) for (let x = 24 + j % 2 * 32; x < 960; x += 64) room.rect(x, y, 8, 8, '#633a6c');
  for (let y = 464, j = 0; y < 540; y += 24, j++) { room.rect(0, y, 960, 4, '#84394f'); for (let x = 60 + j % 2 * 80; x < 960; x += 160) room.rect(x, y, 4, 24, '#84394f'); }
  const frame = sheet(4).rect(52, 40, 328, 12, '#e8b07a').rect(52, 288, 328, 12, '#e8b07a').rect(52, 40, 12, 260, '#e8b07a').rect(368, 40, 12, 260, '#e8b07a').rect(210, 48, 12, 240, '#e8b07a').rect(60, 156, 312, 12, '#e8b07a')
    .shape([52, 32, 128, 32, 124, 104, 104, 152, 76, 188, 108, 252, 124, 328, 52, 328], '#d9487d').shape([380, 32, 304, 32, 308, 104, 328, 152, 356, 188, 324, 252, 308, 328, 380, 328], '#d9487d')
    .rect(68, 32, 4, 296, '#a83a6c').rect(88, 32, 4, 128, '#a83a6c').rect(88, 232, 4, 96, '#a83a6c').rect(360, 32, 4, 296, '#a83a6c').rect(340, 32, 4, 128, '#a83a6c').rect(340, 232, 4, 96, '#a83a6c').rect(28, 24, 376, 12, '#2a1746');
  const sofa = sheet(4).rect(480, 444, 400, 16, '#743347').shape([484, 248, 860, 248, 876, 264, 876, 424, 468, 424, 468, 264], '#b9503f').rect(488, 264, 368, 120, '#e07a45').rect(668, 264, 4, 120, '#b9503f')
    .rect(476, 348, 388, 52, '#ff9a4d').rect(476, 348, 388, 8, '#ffc36b').shape([444, 312, 508, 312, 516, 320, 516, 444, 436, 444, 436, 320], '#f0893f').shape([832, 312, 896, 312, 904, 320, 904, 444, 824, 444, 824, 320], '#f0893f').rect(444, 316, 60, 8, '#ffc36b').rect(832, 316, 60, 8, '#ffc36b');
  return `${sky(DUSK, 380)}<defs><clipPath id="fa-pane"><path d="M60 46H372V290H60z"/></clipPath></defs>
  ${room.svg()}
  <g clip-path="url(#fa-pane)"><g transform="translate(87 41) scale(.5)">
    ${DUSK.map((colour, i) => `<path d="M-70 ${i * 54 - (i ? 0 : 60)}H690V560H-70z" fill="${colour}"/>`).join('')}${town()}
  </g>${pane}</g>
  ${frame.svg()}
  <g transform="translate(668 120)">${glow(380, '#ffb04d', 12, 330)}</g>
  <g class="fa-lamp">${sheet(4).rect(664, 0, 8, 48, '#241433').rect(652, 80, 32, 16, '#fff3c8').shape([640, 40, 696, 40, 732, 84, 604, 84], '#ff9a4d').rect(604, 80, 128, 4, '#ffe9b0').svg(true)}</g>
  ${wall}${sofa.svg()}
  ${sitter(false)}${sitter(true)}
  ${sheet(4).disc(308, 472, 229, 45, '#5a2447').disc(308, 472, 212, 38, '#ff9d6e').disc(308, 472, 200, 33, '#c23a5e').disc(308, 472, 150, 22, '#d9566e').svg()}
  <g class="fa-rug">${sheet(4).disc(308, 460, 102, 14, '#7a2447').svg()}</g>
  <g transform="translate(190 202) scale(1.22)"><g class="fa-enter"><g class="fa-hover">${pip(2.5)}${hat}</g></g></g>
  ${floor}${puppy}
  <g transform="translate(118 462)">${sheet(4).rect(-68, 20, 136, 8, '#5a2447').shape([-52, -16, 52, -16, 64, 24, -64, 24], '#2f6fb3').rect(-52, -20, 104, 8, '#7fe9d8').rect(-44, -16, 88, 4, '#241433').svg()}
    <text y="17" text-anchor="middle" fill="#fff3c8" font-family="Nunito, ui-rounded, system-ui, sans-serif" font-size="24" font-weight="800">Bonnie</text>
  </g>
  ${gifts()}`;
}

const shots = { title, mars, earth, city, window: windowLight, family, farewell };
let frame = 0;
/** @param {FilmShot} shot */
export function filmArt(shot) { return framed(shot, shots[shot]()); }
/** @param {string} shot @param {string} drawing */
export function framed(shot, drawing) {
  // Adjacent shots can overlap briefly during a dissolve. Keep paint servers inside each frame.
  const key = `fa${++frame}-`;
  const content = drawing.replaceAll('id="fa-', 'id="' + key).replaceAll('#fa-', '#' + key);
  return `<svg class="film-art fa-${shot}" aria-hidden="true" focusable="false" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice">${content}</svg>`;
}
