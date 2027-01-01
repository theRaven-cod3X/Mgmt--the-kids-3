// The three pictures after the flight: the rocket in the snow, Bonnie at the window, Christmas in the family's room.
// Drawn with the film's own squares (film-art.js, a copy of the game's), so the ending belongs to the same story.
// Every picture makes sense standing still. homecoming.css moves the groups named hc-.
import { flagCloth, inPaint, rocketNow } from './rocket-paint.js';
import { S, family, framed, glow, hills, house, pip, puppyHead, sheet, sky } from './film-art.js';

/** @typedef {'crash' | 'window' | 'christmas'} HomeShot */
/** @param {number} count @param {(n: number) => string} paint */
const draw = (count, paint) => Array.from({ length: count }, (_, n) => paint(n)).join('');
const NIGHT = ['#0a1130', '#101a45', '#18265c', '#223472', '#314785', '#4a6199', '#6f86b5'];

/** Snow in squares. Every flake has its own place, so a still picture is snowing too.
 * @param {number} count @param {number} width @param {number} height */
const snow = (count, width, height) => draw(count, i => {
  const size = i % 5 ? S : S + 4;
  return `<path class="hc-flake" style="animation-delay:-${(i * 1.37 % 9).toFixed(2)}s;animation-duration:${7 + i % 4 * 1.4}s" fill="#fff" opacity=".${5 + i % 5}" d="M${(i * 211 + 37) % width} ${(i * 127 + 19) % height}h${size}v${size}h-${size}z"/>`;
});

// The Nikola Tesla from the launch pad, in squares.
const rocket = sheet(4).shape([-26, 26, -58, 62, -62, 98, -24, 78], '#ff6b6b').shape([26, 26, 58, 62, 62, 98, 24, 78], '#b93a5c')
  .rect(-16, 80, 32, 12, '#3b2a72').disc(0, 0, 36, 92, '#f6f3ff', -92, 82).fill(12, -92, 36, 82, '#cbc5e8', (x, y) => (x / 36) ** 2 + (y / 92) ** 2 <= 1)
  .disc(0, 0, 36, 92, '#ff6b6b', -92, -44).fill(12, -92, 36, -44, '#b93a5c', (x, y) => (x / 36) ** 2 + (y / 92) ** 2 <= 1)
  .disc(0, -10, 24, 24, '#ffd166').disc(0, -10, 18, 18, '#24407c').rect(-10, -20, 8, 8, '#d9ffff').rect(-36, 46, 72, 6, '#ffd166').svg(true);
/** The same rocket in the pilot's paint, with their flag. */
export const ship = () => `${rocketNow()[1] ? `<path fill="#3b2a72" d="M-84-24h52v6h-52z"/><g transform="translate(-80 -16) scale(1.4)">${flagCloth(rocketNow()[1])}</g>` : ''}${inPaint(rocket)}`;
const jet = sheet(4).shape([-18, 92, 18, 92, 0, 156], '#ff9a4d').shape([-10, 92, 10, 92, 0, 130], '#ffe9b0').svg(true);

/** A present with a bow. @param {string} paper @param {string} ribbon @param {number} [w] @param {number} [h] */
const present = (paper, ribbon, w = 48, h = 40) => sheet(4).rect(-w / 2, -h, w, h, paper).rect(-w / 2, -h, w, 8, ribbon).rect(-4, -h, 8, h, ribbon)
  .shape([0, -h, -18, -h - 16, -22, -h - 4], ribbon).shape([0, -h, 18, -h - 16, 22, -h - 4], ribbon).svg(true);
const PAPER = [['#ff5f7e', '#ffe9b0'], ['#3fc1cf', '#fff1dc'], ['#ffd166', '#d9487d'], ['#8a5fd0', '#7fe9d8'], ['#58c47c', '#ff6b6b'], ['#ff9a4d', '#fff1dc'], ['#4fa8e8', '#ffd166']];
/** @param {number} n */
export const parcel = n => present(PAPER[n % 7][0], PAPER[n % 7][1], n % 3 === 1 ? 40 : 48, n % 2 ? 32 : 44);

/** Pip's red hat, for his head at the size pip(2.5) or pip(4) draws it. @param {number} size */
const hat = size => sheet(size).shape([-30, -26, 30, -26, 22, -48, 40, -64, 4, -68, -18, -52], '#e0304f').shape([22, -48, 40, -64, 4, -68, 14, -52], '#b91f40')
  .rect(-34, -32, 68, 10, '#fff').disc(42, -60, 9, 9, '#fff').svg(true);

/** A string of small lights. @param {number} from @param {number} to @param {number} y @param {number} sag @param {number} count */
export function lights(from, to, y, sag, count) {
  const wire = sheet(4), at = (/** @type {number} */ t) => y + sag * (1 - (2 * (t * 3 % 1) - 1) ** 2);
  for (let i = 0; i <= 160; i++) wire.rect(from + (to - from) * i / 160, at(i / 160), 6, 4, '#173a34');
  return wire.svg() + draw(count, i => {
    const t = (i + .5) / count;
    return `<path class="hc-light" style="animation-delay:-${i % 4 * .45}s" fill="${['#ff5f7e', '#ffd166', '#7fe9d8', '#8cf0b4'][i % 4]}" d="M${Math.round(from + (to - from) * t) - 5} ${Math.round(at(t)) + 4}h10v14h-10z"/>`;
  });
}

const SNOW = /** @type {const} */ (['#c5d2f2', '#ffffff', '#e2eafc']);
/** The snowy village under the stars. */
function village() {
  const far = sheet(S), homes = sheet(S);
  hills(far, [0, 960], x => 300 + 26 * Math.sin(x * .0066 + 2) + 12 * Math.sin(x * .017 + 4), '#3a4f8c', '#8fa4d6', '#4b62a3');
  for (const [i, x] of [18, 126, 246, 690, 798, 888].entries()) {
    const top = 354 - [0, 36, 12, 24, 0, 42][i];
    house(homes, x, top, 84, i);
    // snow on the stepped roof
    for (let k = 0; k < 8; k++) homes.rect(x - S + k * S, top - S - k * S, S * 2, S, '#fff').rect(x + 84 - k * S - S, top - S - k * S, S * 2, S, '#dfe8ff');
    homes.rect(x + 36, top - 54, 12, S, '#fff');
  }
  return far.svg() + homes.svg();
}
// Bonnie's lantern: the tiny light that Pip saw all the way from Mars.
const lantern = `<g transform="translate(596 346)">${glow(76, '#fff3c8', 8, 170)}</g>${sheet(4).rect(576, 312, 40, 6, '#7a4a2c').rect(588, 302, 16, 10, '#7a4a2c').rect(580, 318, 32, 62, '#ffe9b0').rect(588, 336, 16, 38, '#ffb347').rect(592, 344, 8, 26, '#fffbe6')
  .rect(576, 318, 4, 62, '#7a4a2c').rect(612, 318, 4, 62, '#7a4a2c').rect(572, 380, 48, 10, '#7a4a2c').svg(true)}`;
const winterSky = () => `${sky(NIGHT, 340)}<use href="#fa-moon" x="150" y="104"/>`;

// The rocket spins down over the roofs, bounces twice and ploughs into a soft bank. Pip pops out and waves.
function crash() {
  const back = hills(sheet(S), [0, 960], x => 408 + 12 * Math.sin(x * .008 + 1), SNOW[0], SNOW[1], SNOW[2]).svg();
  const bank = sheet(S).disc(560, 508, 214, 74, '#fff', 434, 546).disc(590, 520, 196, 66, '#e2eafc', 460, 546);
  hills(bank, [0, 960], x => 478 + 14 * Math.sin(x * .007 + 3.6) + 6 * Math.sin(x * .021), SNOW[2], '#fff', SNOW[0]);
  return `${winterSky()}<g class="hc-quake">${village()}${back}
    <path class="hc-smoke" d="M-20 60Q250 40 470 300" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="10 26" opacity=".35"/>
    <g transform="translate(556 392) rotate(154)"><g class="hc-crash"><g class="hc-jet" opacity="0">${jet}</g>${ship()}</g></g>
    ${bank.svg()}
    <g transform="translate(556 452)"><g class="hc-puff" opacity="0">${draw(9, i => `<path fill="#fff" d="M${(i - 4) * 38 - 14} ${-Math.round(Math.sin((i + 1) / 10 * Math.PI) * 82) - 6}h${20 + i % 3 * 8}v${20 + i % 3 * 8}h-${20 + i % 3 * 8}z"/>`)}</g></g>
    ${[[232, 486, 0], [330, 504, 1], [776, 500, 2]].map(([x, y, n]) => `<g transform="translate(${x} ${y})"><g class="hc-toss" style="animation-delay:${1.9 + n * .16}s">${parcel(n)}</g></g>`).join('')}
    <g transform="translate(404 436) scale(1.25)"><g class="hc-pop">${sheet(4).shape([31, 0, 31, 12, 44, 6, 60, -20, 52, -24, 40, -6], '#f6f3ff').svg(true)}${pip(4)}${hat(4)}</g></g>
    ${sheet(S).disc(404, 498, 92, 26, '#fff').svg()}
  </g><g class="hc-snow">${snow(44, 960, 540)}</g>`;
}

// Bonnie looks out: something fell into the garden, and it is coming up the path with presents.
function atWindow() {
  const wall = sheet(S).rect(420, 0, 540, 540, '#5a3350').rect(420, 0, 12, 540, '#8a4f66');
  for (let i = 0; i < 34; i++) wall.rect(444 + (i * 7 % 13) * 40, (i * 5 % 22) * 24 + 12, 24, 6, '#6b3f5e');
  wall.rect(510, 84, 384, 330, '#2a1746').rect(528, 102, 348, 294, '#ffc16b')
    .fill(528, 102, 876, 396, '#ffd982', (x, y) => ((x - 702) / 160) ** 2 + ((y - 250) / 140) ** 2 < 1);
  const front = sheet(S).rect(498, 402, 408, 18, '#ffd9a0').rect(504, 420, 396, 18, '#8c4a5e').rect(498, 390, 408, 12, '#fff')
    .shape([528, 102, 600, 102, 570, 190, 540, 250, 528, 250], '#d9487d').shape([876, 102, 804, 102, 834, 190, 864, 250, 876, 250], '#d9487d');
  const garden = hills(sheet(S), [0, 426], x => 424 + 14 * Math.sin(x * .013 + 1), SNOW[2], '#fff', SNOW[0]);
  for (let i = 0; i < 5; i++) garden.rect(132 + i * 54, 482 + i % 2 * 12, 18, 6, '#9fb2e0');
  return `${winterSky()}${village()}
    <g transform="translate(74 410) rotate(158) scale(.62)">${ship()}</g>
    ${garden.svg()}<g class="hc-snow">${snow(22, 420, 540)}</g>
    <g transform="translate(262 418) scale(1.3)"><g class="hc-walk">
      ${draw(3, i => `<g transform="translate(${[46, 50, 47][i]} ${36 - i * 34}) scale(.85)">${parcel(i)}</g>`)}${pip(4)}${hat(4)}
    </g></g>
    ${wall.svg()}<g transform="translate(702 250)">${glow(230, '#fff3c8', 12, 170)}</g>
    <g class="hc-bonnie"><g transform="matrix(-2.6 0 0 2.6 722 296)"><g class="fa-nod">${puppyHead}</g></g></g>
    ${front.svg()}
    ${sheet(S).disc(642, 392, 30, 18, '#fabc68').disc(780, 392, 30, 18, '#fabc68').svg()}
    ${lantern}
    ${lights(498, 906, 66, 26, 12)}`;
}

/** Christmas in the room. The three Pip always brings, and up to seven when the pilot caught more, lie under the tree. @param {number} caught */
function christmas(caught) {
  const tree = sheet(4).rect(420, 420, 24, 40, '#6e3a4e');
  for (const [top, half, foot] of [[104, 48, 196], [160, 68, 286], [236, 88, 376], [308, 104, 436]]) {
    tree.shape([432, top, 432 + half, foot, 432 - half, foot], '#1f7a55').shape([432, top, 432 + half, foot, 432 + half * .3, foot], '#165a46').rect(432 - half, foot - 4, half * 2, 4, '#58c47c');
  }
  const wall = `${lights(4, 956, 18, 20, 24)}${tree.svg()}
    ${draw(17, i => { const row = Math.floor(Math.sqrt(i + 1)), y = 150 + row * 66 + i % 2 * 14; return `<path class="hc-light" style="animation-delay:-${i % 5 * .4}s" fill="${['#ff5f7e', '#ffd166', '#7fe9d8', '#fff3c8', '#ff9a4d'][i % 5]}" d="M${Math.round(432 + (i * 47 % (row * 40 + 24)) - row * 20 - 12)} ${y}h10v10h-10z"/>`; })}
    <g transform="translate(432 100) scale(1.5)"><g class="hc-star"><use href="#fa-beacon"/></g></g>`;
  const spots = [[430, 480], [496, 486], [462, 508], [530, 512], [400, 516], [572, 494], [434, 534]];
  const floor = draw(Math.max(3, Math.min(caught, 7)), i => `<g transform="translate(${spots[i][0]} ${spots[i][1]})"><g class="hc-gift" style="animation-delay:${1.4 + i * .18}s">${parcel(i + 1)}</g></g>`);
  return family({ pane: `<g class="hc-snow">${snow(20, 380, 290)}</g>`, wall, floor, hat: hat(2.5) });
}

/** @param {HomeShot} shot @param {number} [caught] */
export function homeArt(shot, caught = 0) {
  return framed(shot === 'christmas' ? 'family' : shot, shot === 'crash' ? crash() : shot === 'window' ? atWindow() : christmas(caught));
}
