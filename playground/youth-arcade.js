// Pip's games 8 to 12 in the garden (malign.me) and the workshop (malign.tech).
// The five games are plain modules with no imports and no requests (public/arcade-*.js); Caddy
// serves exactly those ten files on these two hosts. A round lives only while its window is open:
// nothing is saved, nothing is sent, and the score disappears when the window closes.
// Brought back from codex/release-navigation (15ddfe8), fitted to the garden's own page.

import * as falling from './arcade-falling.js';
import * as beat from './arcade-beat.js';
import * as mail from './arcade-mail.js';
import * as comet from './arcade-comet.js';
import * as seed from './arcade-seed.js';

// The contract of public/arcade-types.js, repeated here: these pages name no module beyond their own files.
/** @typedef {{seed:number,relaxed:boolean,duet?:boolean,actions:number[],act:(value:number)=>boolean,note:(hz:number,seconds?:number)=>void,t:(key:string)=>string}} ArcadeContext */
/** @typedef {{done:boolean,won:boolean,score:number,stats:Record<string,number>}} Outcome */
/** @typedef {{simulate: (seed: number, actions: number[], relaxed: boolean) => Outcome | null,
 *  mount: (root: HTMLElement, ctx: ArcadeContext) => () => void}} ArcadeModule */
/** @typedef {'falling'|'beat'|'mail'|'comet'|'seed'} GameId */

/** @type {{id: GameId, n: number, title: string, rule: string}[]} */
const GAMES = [
  { id: 'falling', n: 8, title: 'Falling Garden', rule: 'Match four seeds. Plant 24 pairs.' },
  { id: 'beat', n: 9, title: 'Bonnie’s Beat', rule: 'Tap the glowing paw' },
  { id: 'mail', n: 10, title: 'Mars Mail', rule: 'Turn the paths to connect Mars and Earth.' },
  { id: 'comet', n: 11, title: 'Comet Curling', rule: 'Pull back and release' },
  { id: 'seed', n: 12, title: 'One Seed of Life', rule: 'Plant one seed to keep life going.' },
];
/** @type {Record<string, string>} */
const MEASURES = { flowers: 'Flowers', chains: 'Chains', accuracy: 'Accuracy', streak: 'Streak', perfect: 'Perfect',
  precision: 'Precision', longest: 'Longest throw', deliveries: 'Deliveries', rescued: 'Rescued',
  generations: 'Generations', population: 'Population', moves: 'Moves', turns: 'Turns' };

// The same small pictures as the game's shelf (public/scene-games.js gameBadge).
const seeds = ['01010', '11111', '01110', '00100'].flatMap((row, y) => [...row].map((on, x) =>
  `<rect x="${7 + x * 7}" y="${4 + y * 7}" width="6" height="6" rx="2" fill="${on === '1' ? '#8de8b0' : '#c9ffe431'}" stroke="none"/>`)).join('');
/** @type {Record<GameId, string>} */
const DRAWINGS = {
  falling: '<path d="M24 30v15" stroke="#aaf18e" stroke-width="3"/><path d="M24 41q-9 0-11-8 9-1 11 8" fill="#aaf18e" stroke="#154e39"/><g fill="#ff91b3" stroke="#52235a"><circle cx="24" cy="10" r="6.5"/><circle cx="34" cy="17" r="6.5"/><circle cx="30" cy="29" r="6.5"/><circle cx="18" cy="29" r="6.5"/><circle cx="14" cy="17" r="6.5"/></g><circle cx="24" cy="20" r="6.5" fill="#ffda75" stroke="#52235a"/>',
  beat: '<path d="M43 3v12" stroke="#ffda7c" stroke-width="3"/><ellipse cx="40" cy="15" rx="4" ry="3" fill="#ffda7c"/><g fill="#ffcc92" stroke="#432448"><path d="M10 35q0-11 11-11t11 11q0 8-11 8T10 35Z"/><ellipse cx="7" cy="24" rx="4" ry="5"/><ellipse cx="15" cy="15" rx="4" ry="5"/><ellipse cx="27" cy="15" rx="4" ry="5"/><ellipse cx="35" cy="24" rx="4" ry="5"/></g><path d="M17 35q4 3 8 0" stroke="#ff7892" stroke-width="2.5"/>',
  mail: '<circle cx="9" cy="39" r="7.5" fill="#f8856c"/><circle cx="40" cy="8" r="5.5" fill="#7adeff"/><path d="M11 30Q13 12 33 10" stroke="#ffda7c" stroke-dasharray="2 3"/><g transform="rotate(-12 26 27)"><rect x="13" y="18" width="27" height="19" rx="3" fill="#fff2cb" stroke="#273455"/><path d="m14 20 12.5 9 12.5-9" stroke="#273455"/><path d="M26.5 27c-3-4-7 1 0 5 7-4 3-9 0-5Z" fill="#ff6279"/></g>',
  comet: '<ellipse cx="33" cy="38" rx="13" ry="6" fill="#673b79" stroke="#ffacbe" stroke-width="2.5"/><ellipse cx="33" cy="38" rx="6" ry="2.6" fill="#fc6594" stroke="#fff"/><path d="M2 5q18 2 23 15l-6 6Q13 13 3 9Z" fill="#ff905d"/><path d="M9 9q10 3 13 10" stroke="#ffdc68" stroke-width="2.5"/><circle cx="23" cy="24" r="8" fill="#fff0b0" stroke="#f48940" stroke-width="2.5"/>',
  seed: seeds + '<path d="M24 34v11" stroke="#aaf18e" stroke-width="3"/><path d="M24 40q-9 0-10-7 9-1 10 7m0-2q8 0 10-7-9-1-10 7" fill="#aaf18e" stroke="#154e39"/>',
};

/** @template {keyof HTMLElementTagNameMap} T @param {T} tag @param {string} [cls] @param {string} [text] */
function node(tag, cls = '', text = '') {
  const part = document.createElement(tag);
  if (cls) part.className = cls;
  if (text) part.textContent = text;
  return part;
}
/** @param {GameId} id */
function badge(id) {
  const art = node('span', 'yg-badge');
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' + DRAWINGS[id] + '</svg>';
  return art;
}

// The same ten files as on gameoflife.digital, served on these two hosts by Caddy (deploy/vps-setup.sh).
/** @type {Record<GameId, ArcadeModule>} */
const MODULES = { falling, beat, mail, comet, seed };
const styled = new Set();
/** Each game's own stylesheet arrives the first time a child opens that game. @param {GameId} id */
function load(id) {
  if (!styled.has(id)) {
    styled.add(id);
    const style = node('link');
    style.rel = 'stylesheet'; style.href = 'arcade-' + id + '.css';
    document.head.append(style);
  }
  return MODULES[id];
}

/**
 * @param {HTMLElement} host where the five cards go
 * @param {{relaxed: boolean}} options relaxed: the gentler round for younger players (fewer seed colours, wider paths)
 */
export function mountYouthArcade(host, { relaxed }) {
  const dialog = node('dialog', 'youth-game');
  dialog.setAttribute('aria-labelledby', 'yg-title');
  const head = node('header', 'yg-head');
  const art = node('span', 'yg-art');
  const titles = node('div', 'yg-titles');
  const number = node('p', 'yg-number');
  const title = node('h2', 'yg-title');
  title.id = 'yg-title';
  titles.append(number, title);
  const close = node('button', 'yg-close', 'Close');
  close.type = 'button';
  head.append(art, titles, close);
  const bar = node('div', 'yg-bar');
  const score = node('strong', 'yg-score');
  const music = node('button', 'yg-sound', 'Game sound');
  music.type = 'button'; music.setAttribute('aria-pressed', 'false');
  bar.append(score, music);
  const board = node('div', 'yg-board');
  const status = node('p', 'yg-status');
  status.setAttribute('role', 'status');
  const summary = node('dl', 'yg-summary');
  const again = node('button', 'yg-again', 'Play again');
  again.type = 'button';
  const keep = node('p', 'yg-note', 'Nothing is kept. The score goes away when you close this window.');
  dialog.append(head, bar, board, status, summary, again, keep);
  document.body.append(dialog);

  /** @type {GameId} */
  let current = 'falling';
  /** @type {(() => void) | null} */
  let unmount = null;
  /** @type {AudioContext | null} */
  let audio = null;
  let timer = 0, round = 0;
  /** @type {HTMLElement | null} */
  let opener = null;

  /** @param {number} hz @param {number} [seconds] */
  function note(hz, seconds = .22) {
    if (!audio || document.hidden || !Number.isFinite(hz)) return;
    const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.03, now + .01);
    gain.gain.exponentialRampToValueAtTime(.0001, now + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start(); osc.stop(now + seconds + .02);
  }
  music.addEventListener('click', async () => {
    if (audio) { void audio.close().catch(() => {}); audio = null; music.setAttribute('aria-pressed', 'false'); return; }
    try {
      audio = new AudioContext();
      await audio.resume();
      music.setAttribute('aria-pressed', 'true');
      note(523);
    } catch { audio = null; music.disabled = true; }
  });

  function stop() {
    clearTimeout(timer);
    unmount?.(); unmount = null;
    board.replaceChildren();
  }
  function start() {
    stop();
    const ticket = ++round;
    const info = /** @type {(typeof GAMES)[number]} */ (GAMES.find(g => g.id === current));
    dialog.dataset.game = current;
    art.replaceChildren(badge(current));
    number.textContent = 'Game ' + info.n + ' of 12';
    title.textContent = info.title;
    summary.replaceChildren(); summary.hidden = true;
    again.hidden = true;
    score.textContent = 'Score 0';
    const game = load(current);
    if (ticket !== round || !dialog.open) return;
    status.textContent = current === 'falling' ? info.rule : '';
    // A new board every time. The same number always deals the same round.
    const deal = crypto.getRandomValues(new Uint32Array(1))[0];
    /** @type {number[]} */
    const actions = [];
    let state = game.simulate(deal, actions, relaxed);
    if (!state) return;
    /** @param {number} action */
    const act = action => {
      if (ticket !== round || !state || state.done) return false;
      const next = game.simulate(deal, [...actions, action], relaxed);
      if (!next) return false;
      actions.push(action);
      state = next;
      score.textContent = 'Score ' + next.score;
      if (next.done) timer = window.setTimeout(finish, current === 'seed' ? 1200 : 680);
      return true;
    };
    const finish = () => {
      if (ticket !== round || !state) return;
      summary.replaceChildren();
      for (const [key, value] of Object.entries(state.stats)) {
        if (!Object.hasOwn(MEASURES, key)) continue;
        const pair = node('div');
        pair.append(node('dt', '', MEASURES[key]), node('dd', '', String(value) + (key === 'accuracy' || key === 'precision' ? '%' : '')));
        summary.append(pair);
      }
      summary.hidden = !summary.childElementCount;
      status.textContent = state.won ? 'Well done! Score ' + state.score + '.' : 'Score ' + state.score + '. Want another go?';
      again.hidden = false;
      again.focus();
    };
    unmount = game.mount(board, { seed: deal, relaxed, actions, act, note, t: key => key });
  }
  again.addEventListener('click', start);
  const shut = () => { round++; stop(); if (dialog.open) dialog.close(); };
  close.addEventListener('click', shut);
  dialog.addEventListener('close', () => {
    round++; stop();
    void audio?.close().catch(() => {}); audio = null; music.setAttribute('aria-pressed', 'false');
    opener?.focus({ preventScroll: true });
  });
  // A page kept for Back must not show the last round to the next visitor.
  addEventListener('pagehide', () => { if (dialog.open) dialog.close(); });

  const list = node('ul', 'yg-list');
  for (const info of GAMES) {
    const item = node('li');
    const open = node('button', 'yg-card');
    open.type = 'button';
    open.setAttribute('aria-haspopup', 'dialog');
    open.dataset.game = info.id;
    const words = node('span', 'yg-words');
    words.append(node('strong', '', info.title), node('span', '', info.rule));
    const play = node('span', 'yg-play');
    play.setAttribute('aria-hidden', 'true');
    open.append(badge(info.id), words, play);
    open.addEventListener('click', () => {
      opener = open;
      current = info.id;
      dialog.showModal();
      close.focus();
      start();
    });
    item.append(open);
    list.append(item);
  }
  host.append(list);
}

const host = document.getElementById('pip-games');
if (host) mountYouthArcade(host, { relaxed: document.body.classList.contains('kids') });
