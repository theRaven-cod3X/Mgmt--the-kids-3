// Bedtime with Pip, a quiet corner of the music page (music.html): dim colours, Pip's lullaby and a small world that moves slowly
// until nothing in it moves any more. The lullaby gets slower and softer with it, and then everything is quiet and dark.
// It opens only by a tap, ends by itself and asks for nothing, and nothing brings a bright page back. Nothing is kept or sent.
// It is a script of its own, and the way in stays hidden without it: the page works on a server with an older list.
import { pip as ghost } from './film-art.js';
import { TRACKS, board, lifeStep } from './music.js';
import { calm, make, nextLife } from './tour-kit.js';

export const WIDE = 18;
/** The first evening of the small world. By the rules of life it rests after thirty steps, with eighteen lights still on. */
export const WORLD = '##....#....##.....|...#..#....#......|......##....#.#...|#........#.....##.|#.................|#.#..........#....|...#........#.....|...#.#............|..##.........#....|.....#.......#....|............#.....|..........#..#....';
/** Every step of that world until it rests. @returns {Uint8Array[]} */
export function evenings() {
  const all = [Uint8Array.from(WORLD.split('|').join(''), (c) => c === '#' ? 1 : 0)];
  while (all.length < 100) {
    const now = all[all.length - 1], then = nextLife(now, WIDE);
    if (then.every((cell, i) => cell === now[i])) return all;
    all.push(then);
  }
  return all;
}
/** Seconds for one beat of the lullaby: slower as the evening goes on. @param {number} done from 0 to 1 */
export const pace = (done) => .46 + .3 * done;
/** How loud it is: quiet at the start and silent at the end. @param {number} done from 0 to 1 */
export const hush = (done) => .13 * (1 - done) ** 1.3;
/** Beats of the lullaby for one step of the world. */
export const BEATS = 8;

if (typeof document !== 'undefined' && document.getElementById('bedtime')) {
  const way = /** @type {HTMLElement} */ (document.getElementById('bedtime')), lullaby = TRACKS[1], worlds = evenings();
  const PIP = `<svg viewBox="-37 -58 74 96">${ghost(3)}<path fill="#14173a" d="M-18 0h12v3h-12zM6 0h12v3H6z"/></svg>`;

  function open() {
    const dialog = /** @type {HTMLDialogElement} */ (make('dialog', 'm-bed')), title = make('h2', '', 'Good night.'), sky = make('div', 'm-bed-sky'), pip = make('div', 'm-bed-pip'), close = make('button', '', 'Close');
    const lights = [...worlds[0]].map(() => { const light = make('i'); sky.append(light); return light; });
    const boards = [board(lullaby.seed), lifeStep(board(lullaby.seed))];
    /** @type {AudioContext | null} */
    let sound = null;
    let timer = 0, beat = 0;
    const last = (worlds.length - 1) * BEATS;
    title.id = 'bed-title';
    dialog.setAttribute('aria-labelledby', title.id);
    for (const picture of [sky, pip]) picture.setAttribute('aria-hidden', 'true');
    pip.innerHTML = PIP;
    dialog.classList.toggle('still', calm.matches || document.body.classList.contains('vn-larger'));

    function quiet() { clearTimeout(timer); if (sound && sound.state !== 'closed') void sound.close(); sound = null; }
    /** @param {number} pitch @param {number} loud */
    function note(pitch, loud) {
      if (!sound || sound.state !== 'running' || loud < .002) return;
      const voice = sound.createOscillator(), gain = sound.createGain(), now = sound.currentTime + .03;
      voice.frequency.value = pitch / 2; // an octave below the player's own lullaby
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(loud, now + .06);
      gain.gain.exponentialRampToValueAtTime(.0001, now + 1.6);
      voice.connect(gain).connect(sound.destination);
      voice.start(now);
      voice.stop(now + 1.7);
    }
    function next() {
      const done = beat / last;
      if (beat % BEATS === 0) {
        worlds[beat / BEATS].forEach((alive, i) => lights[i].classList.toggle('on', alive === 1));
        dialog.style.setProperty('--dusk', String(1 - .72 * done));
      }
      if (beat >= last) { quiet(); dialog.classList.add('rests'); return; }
      const cells = boards[Math.floor(beat / 16) % 2];
      for (let row = 0; row < 8; row++) if (cells[row * 16 + beat % 16]) note(lullaby.scale[7 - row], hush(done));
      beat++;
      timer = window.setTimeout(next, pace(done) * 1000);
    }
    const away = () => { if (document.hidden) quiet(); else if (!sound && beat < last) next(); }; // back on the page the world goes on, in silence
    close.addEventListener('click', () => dialog.close());
    document.addEventListener('visibilitychange', away);
    addEventListener('pagehide', quiet);
    dialog.addEventListener('close', () => {
      quiet();
      document.removeEventListener('visibilitychange', away);
      removeEventListener('pagehide', quiet);
      dialog.remove();
      way.focus({ preventScroll: true });
    }, { once: true });
    dialog.append(sky, pip, title, close);
    document.body.append(dialog);
    // The player and the heart round fall silent first.
    for (const other of ['pip-round-start', 'pip-overlay-open']) document.dispatchEvent(new Event(other));
    try { sound = new AudioContext(); sound.resume().catch(() => {}); } catch { /* without sound the world still goes to sleep */ }
    dialog.showModal();
    next();
  }
  way.addEventListener('click', open);
  way.hidden = false;
}
