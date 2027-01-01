// The small tools that every screen of the landing tour shares: drawings from squares, quiet sounds after a tap, and
// hearts that fly. Nothing here is kept or sent.
export const calm = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');

/** A drawing from rows of letters, one square for each letter that has a colour.
 * @param {string[]} rows @param {Record<string, string>} colours @param {number} [size] */
export function squares(rows, colours, size = 4) {
  /** @type {Record<string, string>} */
  const paths = {};
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    if (colours[letter]) paths[letter] = (paths[letter] || '') + `M${x * size} ${y * size}h${size + .3}v${size + .3}h-${size + .3}z`;
  }));
  return Object.entries(paths).map(([letter, d]) => `<path fill="${colours[letter]}" d="${d}"/>`).join('');
}
export const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
export const heart = '<svg viewBox="0 0 11 10" aria-hidden="true"><path fill="#ff5f7e" d="M1 1h3v1h3V1h3v1h1v3h-1v1H9v1H8v1H7v1H4V8H3V7H2V6H1V5H0V2h1z"/><path fill="#ffb3c0" d="M2 2h2v1H3v1H2z"/></svg>';
export const star = (on = true) => `<svg class="tour-star" viewBox="0 0 11 11" aria-hidden="true"><path fill="${on ? '#FFCC73' : 'currentColor'}" opacity="${on ? 1 : .28}" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v1h1v2h1v1H8v-1H7V9H4v1H3v1H1v-1h1V8h1V7H2V6H1V5H0V4h4V2h1z"/></svg>`;
export const hull = squares(['....rr.......', 'f...rrwwwww..', 'ff..wwwwbbwr.', 'fffrwwwwbbwrr', 'ff..wwwwbbwr.', 'f...rrwwwww..', '....rr.......'],
  { r: '#ff6b6b', w: '#fff1dc', b: '#5ed5ed', f: '#ffcc73' });
export const rocket = `<svg viewBox="0 0 52 28" aria-hidden="true">${hull}</svg>`;

// ---------- sound: only ever after the visitor's own tap ----------
export const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784];
/** @type {AudioContext | undefined} */
let audio;
let loud = true;
export const isLoud = () => loud;
export function setLoud(/** @type {boolean} */ on) { loud = on; if (on) tone(523); }
/** @param {number} pitch @param {number} [seconds] @param {number} [volume] */
export function tone(pitch, seconds = .22, volume = .09) {
  if (!loud) return;
  try {
    audio ||= new AudioContext();
    void audio.resume();
    const voice = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    voice.type = 'triangle';
    voice.frequency.value = pitch;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.0008, now + seconds);
    voice.connect(gain).connect(audio.destination);
    voice.start(now);
    voice.stop(now + seconds);
  } catch { /* a browser without sound plays on in silence */ }
}
export function cheer() { [2, 4, 6, 7].forEach((note, i) => setTimeout(() => tone(SCALE[note]), i * 90)); }

/** A short buzz, on phones that can (iPhones cannot). Never in calm mode or for Bigger and slower, and only after a tap on
 * the page. @param {number | number[]} pattern */
export function buzz(pattern) {
  if (calm.matches || document.body.classList.contains('vn-larger') || !navigator.userActivation?.hasBeenActive) return;
  try { navigator.vibrate?.(pattern); } catch { /* it plays on without */ }
}

/** Little drawings that fly out from a point and fade. @param {Element} box @param {number} x @param {number} y @param {number} [count] @param {string} [drawing] */
export function burst(box, x, y, count = 8, drawing = heart) {
  if (calm.matches) return;
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('i'), angle = i / count * 6.28 + Math.random();
    bit.className = 'tour-bit';
    bit.innerHTML = drawing;
    bit.style.cssText = `left:${x - 11}px;top:${y - 10}px;--dx:${Math.cos(angle) * 90}px;--dy:${Math.sin(angle) * 70 - 50}px;--turn:${Math.random() * 90 - 45}deg`;
    bit.addEventListener('animationend', () => bit.remove());
    box.append(bit);
  }
}
/** The middle of an element, measured inside its box. @param {Element} el @param {Element} box @returns {[number, number]} */
export function middle(el, box) {
  const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  return [a.x - b.x + a.width / 2, a.y - b.y + a.height / 2];
}

/** One step of Conway's Game of Life on a board whose edges meet. @param {Uint8Array} cells @param {number} width */
export function nextLife(cells, width) {
  const height = cells.length / width, next = new Uint8Array(cells.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let near = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j) near += cells[(y + j + height) % height * width + (x + i + width) % width];
    next[y * width + x] = near === 3 || near === 2 && cells[y * width + x] ? 1 : 0;
  }
  return next;
}

/** @param {string} tag @param {string} [className] @param {string} [text] */
export function make(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  if (el instanceof HTMLButtonElement) el.type = 'button';
  return el;
}
/** A row of buttons under a toy. @param {[string, (button: HTMLElement) => void][]} list */
export function tools(list) {
  const row = make('div', 'tour-tools');
  for (const [name, act] of list) {
    const button = make('button', 'tour-btn', name);
    button.addEventListener('click', () => act(button));
    row.append(button);
  }
  return row;
}
