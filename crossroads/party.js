// Pip's birthday party in Bonnie's house: a cake made of living squares and seven candles to tap out, one note of the
// birthday song for each. No clock and no score; the candles can be lit again as often as anybody likes. Nothing is
// kept or sent.
import { family, framed, sheet } from './film-art.js';
import { lights, parcel } from './homecoming-art.js';
import { burst, calm, cheer, make, star, tone } from './tour-kit.js';
import { WIDE, caked, drop, freshCake, grow } from './party-cake.js';

const by = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const still = () => calm.matches || document.body.classList.contains('vn-larger');

// ---------- the room ----------
const hat = sheet(2.5).shape([-22, -30, 22, -30, 4, -76, -4, -76], '#7fe9d8').shape([4, -30, 22, -30, 4, -76], '#3fc1cf').disc(0, -78, 7, 7, '#ffd166').rect(-14, -44, 6, 6, '#ff5f7e').rect(4, -52, 6, 6, '#ff5f7e').svg(true);
/** @param {number} x @param {number} y @param {string} colour @param {string} lit */
const balloon = (x, y, colour, lit) => `<g transform="translate(${x} ${y})"><path d="M0 40v96" stroke="#fff3c8" stroke-width="3" opacity=".6"/>${sheet(4).disc(0, 0, 30, 38, colour).disc(-10, -14, 8, 10, lit).rect(-4, 36, 8, 8, colour).svg(true)}</g>`;
by('party-room').innerHTML = framed('family', family({
  wall: `${lights(4, 956, 18, 20, 24)}${balloon(430, 150, '#ff5f7e', '#ffb3c0')}${balloon(500, 110, '#7fe9d8', '#d7fff8')}${balloon(904, 128, '#ffd166', '#fff3c8')}`,
  floor: [[440, 484], [502, 508], [566, 494]].map(([x, y], i) => `<g transform="translate(${x} ${y})">${parcel(i + 1)}</g>`).join(''), hat }));

// ---------- the cake ----------
const NS = 'http://www.w3.org/2000/svg', plate = by('cake'), board = document.createElementNS(NS, 'svg'), said = by('party-said'), again = by('party-again');
board.setAttribute('viewBox', '0 -60 210 200');
// A button for everybody: a tap wakes the squares under it, Enter or Space some of them anywhere.
board.setAttribute('role', 'button');
board.setAttribute('tabindex', '0');
board.setAttribute('aria-label', 'Tap the cake and its squares wake up.');
let cells = freshCake();
/** @type {(SVGRectElement | null)[]} */
const squares = [...cells].map((_, i) => {
  if (!caked(i)) return null;
  const one = document.createElementNS(NS, 'rect'), y = Math.floor(i / WIDE);
  for (const [name, value] of Object.entries({ x: i % WIDE * 10 + .4, y: y * 10 + .4, width: 9.2, height: 9.2, rx: 1.5 })) one.setAttribute(name, String(value));
  one.setAttribute('class', y < 6 ? 'top' : 'low');
  board.append(one);
  return one;
});
board.insertAdjacentHTML('beforeend', '<path class="dish" d="M-6 131H216V138H-6z"/>');
const paint = () => squares.forEach((one, i) => one?.classList.toggle('on', !!cells[i]));
paint();
board.addEventListener('click', (event) => {
  const at = board.getBoundingClientRect(), size = at.width / 210;
  cells = drop(cells, Math.floor((event.clientX - at.x) / size / 10), Math.floor(((event.clientY - at.y) / size - 60) / 10));
  paint();
  tone(523, .16, .05);
});

board.addEventListener('keydown', (event) => {
  if (event.repeat || event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  cells = drop(cells, 2 + Math.floor(Math.random() * 17), 2 + Math.floor(Math.random() * 9));
  paint();
  tone(523, .16, .05);
});

// ---------- the candles: the birthday song, a note for each, and its last line when all are out ----------
const SONG = [392, 392, 440, 392, 523, 494, 392], LAST = [698, 698, 659, 523, 587, 523];
const COLOURS = ['#ff5f7e', '#7fe9d8', '#ffd166', '#c9b8ff', '#ff9a4d', '#5fa8ff', '#79e8be'];
let burning = 0;
const candles = COLOURS.map((colour, i) => {
  const one = make('button', 'candle');
  one.style.cssText = `inset-inline-start:${i * 100 / 7}%;top:${i > 1 && i < 5 ? 0 : 30}%`;
  one.innerHTML = `<svg viewBox="0 0 30 60" aria-hidden="true"><g class="lit"><path fill="#ff9a4d" d="M12 6h6v3h3v9h-3v3h-6v-3H9V9h3z"/><path fill="#ffe9b0" d="M13.500 11h3v8h-3z"/></g><path class="smoke" fill="#cfdafa" d="M14 14h3v3h-3zM17 8h3v3h-3zM13 2h3v3h-3z"/><path fill="#5a2447" d="M14 21h2v5h-2z"/><path fill="${colour}" d="M10 26h10v34H10z"/><path fill="#fff" opacity=".6" d="M10 32h10v4H10zM10 44h10v4H10z"/></svg>`;
  one.addEventListener('click', () => blow(one));
  return one;
});
plate.append(board, ...candles);

function light() {
  burning = candles.length;
  candles.forEach((one, i) => { one.classList.remove('out'); one.removeAttribute('aria-disabled'); one.setAttribute('aria-label', 'Candle ' + (i + 1)); });
  document.body.classList.remove('party-on');
  again.hidden = true;
  said.textContent = 'Seven candles for one wish. Tap each one to blow it out.';
}
/** @param {HTMLElement} one */
function blow(one) {
  if (one.classList.contains('out')) return;
  one.classList.add('out');
  one.setAttribute('aria-disabled', 'true');
  tone(SONG[candles.length - burning], .5);
  burning--;
  if (burning) { said.textContent = 'Candles left: ' + burning; return; }
  said.textContent = 'Happy birthday to all of us! Did you make a wish? You don’t have to tell me.';
  document.body.classList.add('party-on');
  again.hidden = false;
  LAST.forEach((note, i) => setTimeout(() => tone(note, i === 5 ? .9 : .4), 500 + i * 320));
  if (still()) return;
  cells = freshCake();
  burst(plate, plate.clientWidth / 2, plate.clientHeight * .3, 18, star());
  setTimeout(cheer, 2500);
}
again.addEventListener('click', () => { light(); candles[0].focus({ preventScroll: true }); });
light();

// The cake lives slowly while it is on the screen. With less motion it waits for a tap.
setInterval(() => {
  if (document.hidden || still()) return;
  cells = grow(cells);
  paint();
}, 650);
