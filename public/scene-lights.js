/// <reference path="./types.d.ts" />
// Play with light in three scenes. Nothing here outlives the round.
import { t } from './speak.js';
import { createInstrument, sound } from './sound.js';

/** @param {string} cls @param {string} label @param {() => void} click @param {AbortSignal} signal */
function key(cls, label, click, signal) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'lm-key ' + cls;
  button.textContent = button.dataset.tip = label;
  button.addEventListener('click', click, { signal });
  return button;
}

/** @param {HTMLElement} host @param {'stars'|'music'|'pairs'} id @param {number} variant
 * @param {(mistakes: number) => void} done @param {AbortSignal} signal */
export function mountLights(host, id, variant, done, signal) {
  if (signal.aborted) return;
  const game = document.createElement('section'), task = document.createElement('p');
  const board = document.createElement('div'), status = document.createElement('p');
  game.className = 'light-mini';
  board.className = 'lm-board lm-' + id;
  board.dir = 'ltr'; // The number order of the windows also sets the rising pitches.
  status.className = 'lm-status';
  status.setAttribute('role', 'status');
  game.append(task, board, status);
  host.replaceChildren(game);
  let mistakes = 0;
  /** @param {number} count @param {number} total @param {string} [message] */
  function update(count, total, message = '') {
    status.textContent = (message ? message + ' · ' : '') + count + ' / ' + total;
    if (count === total) {
      game.querySelectorAll('button').forEach(button => { button.disabled = true; });
      done(mistakes);
    }
  }

  if (id === 'stars') {
    task.textContent = t('Connect the stars in number order.');
    const paths = [
      [[13,61],[31,24],[53,57],[68,21],[88,47]],
      [[14,33],[33,68],[49,22],[68,65],[87,34]],
      [[28,22],[12,64],[49,48],[86,69],[72,21]],
      [[52,20],[20,33],[31,70],[68,69],[84,29]],
    ];
    const points = paths[variant % paths.length];
    const sky = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    sky.setAttribute('viewBox', '0 0 100 100');
    sky.setAttribute('preserveAspectRatio', 'none');
    sky.setAttribute('aria-hidden', 'true');
    board.append(sky);
    let at = 0;
    update(0, points.length);
    points.forEach(([x, y], i) => {
      const star = key('lm-star', t('Star') + ' ' + (i + 1), () => {
        if (i < at) return;
        if (at !== i) {
          mistakes++;
          return update(at, points.length, t('Try again') + ' · ' + t('Star') + ' ' + (at + 1));
        }
        if (at) {
          const line = document.createElementNS(sky.namespaceURI, 'path');
          line.setAttribute('d', 'M' + points[i - 1].join(' ') + ' L' + x + ' ' + y);
          line.setAttribute('pathLength', '1');
          sky.append(line);
        }
        star.setAttribute('aria-pressed', 'true');
        star.setAttribute('aria-disabled', 'true');
        update(++at, points.length);
      }, signal);
      star.setAttribute('aria-label', star.dataset.tip || '');
      star.textContent = String(i + 1);
      star.style.left = x + '%';
      star.style.top = y + '%';
      board.append(star);
    });
    return;
  }

  if (id === 'pairs') {
    task.textContent = t('Find three matching pairs.');
    const names = [t('Star'), t('Heart'), t('Rocket')];
    const drawings = [
      '<path fill="#ffe17f" d="M24 2l6 14 16 2-12 11 3 16-13-8-14 8 3-16L2 18l16-2Z"/>',
      '<path fill="#ff809c" d="M24 43C-18 17 11-7 24 12 37-7 66 17 24 43Z"/>',
      '<g transform="rotate(32 24 24)"><path fill="#ffb356" d="m18 34 6 13 6-13Z"/><path fill="#77c3f8" d="m17 20-6 7-2 12 10-6h10l10 6-2-12-6-7Z"/><path fill="#fff5da" d="M24 1Q11 10 18 34h12Q37 10 24 1"/><circle fill="#4664ae" cx="24" cy="18" r="5"/></g>',
    ];
    const layouts = [[0,1,2,1,2,0],[1,2,0,0,1,2],[2,1,0,2,0,1]];
    const tiles = layouts[variant % layouts.length];
    let matched = 0;
    /** @type {HTMLButtonElement[]} */
    const open = [];
    /** @param {HTMLButtonElement} tile */
    function hide(tile) {
      delete tile.dataset.face;
      tile.textContent = '?';
      tile.setAttribute('aria-label', tile.dataset.tip = tile.value + ' · ?');
      tile.setAttribute('aria-pressed', 'false');
    }
    update(0, names.length);
    tiles.forEach((face, i) => {
      const tile = key('lm-tile', '', () => {
        // Leave misses visible until another tap, so nobody has to race a timer.
        if (open.length === 2) open.splice(0).forEach(hide);
        if (open.includes(tile) || tile.getAttribute('aria-disabled')) return;
        tile.dataset.face = String(face);
        tile.innerHTML = '<svg aria-hidden="true" viewBox="0 0 48 48">' + drawings[face] + '</svg>';
        tile.setAttribute('aria-label', tile.dataset.tip = tile.value + ' · ' + names[face]);
        tile.setAttribute('aria-pressed', 'true');
        open.push(tile);
        if (open.length === 1) return update(matched, names.length, names[face]);
        if (tiles[Number(open[0].value) - 1] !== face) {
          mistakes++;
          return update(matched, names.length, names[face] + ' · ' + t('Try again'));
        }
        open.splice(0).forEach(card => card.setAttribute('aria-disabled', 'true'));
        update(++matched, names.length, names[face]);
      }, signal);
      tile.value = String(i + 1);
      hide(tile);
      board.append(tile);
    });
    return;
  }

  // Window melody: three clear phases (Watch, Your turn, Complete), a light for each note already right, and
  // keys 1 to 4. A wrong window never takes away the notes already played right. Sound stays off until asked for.
  task.textContent = t('Watch the windows. Tap or press 1–4 to repeat the tune.');
  const tunes = [[1,3,2,4],[4,2,3,1],[1,2,4,3],[2,3,1,4]];
  const tune = tunes[variant % tunes.length];
  const notes = [261.63, 329.63, 392, 523.25];
  const calm = () => document.documentElement.matches('.calm, .slow') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phases = document.createElement('ol');
  phases.className = 'lm-phases';
  const phaseNames = [t('Watch'), t('Your turn'), t('Complete')];
  for (const name of phaseNames) phases.append(Object.assign(document.createElement('li'), { textContent: name }));
  /** @param {number} at 0 watch, 1 your turn, 2 complete */
  const phase = (at) => [...phases.children].forEach((li, i) => {
    li.classList.toggle('done', i < at);
    if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  const dots = document.createElement('div');
  dots.className = 'lm-progress';
  dots.dir = 'ltr';
  status.setAttribute('aria-atomic', 'true');
  dots.setAttribute('aria-hidden', 'true');
  const marks = tune.map(() => dots.appendChild(document.createElement('span')));
  // In calm mode, and for anyone who wants it, the whole tune is written out: no timing to follow.
  const written = document.createElement('p');
  written.className = 'lm-sequence';
  written.dir = 'ltr';
  written.hidden = true;
  written.append(...tune.map((n) => Object.assign(document.createElement('b'), { textContent: String(n) })));
  const demo = key('lm-listen', t('Show the tune'), show, signal);
  demo.dataset.tip = t('Show the tune again without losing your place.');
  const music = key('lm-audio', t('Game sound'), toggle, signal);
  music.setAttribute('aria-pressed', 'false');
  const controls = document.createElement('div');
  controls.className = 'lm-controls';
  controls.append(demo, music);
  const keysHint = Object.assign(document.createElement('p'), { className: 'lm-keys', textContent: t('Keys 1 to 4 play the windows.') });
  task.after(phases);
  board.before(controls, written);
  board.after(dots);
  status.after(keysHint);
  let progress = 0, timer = 0, watching = false;
  /** @type {AudioContext | null} */
  let audio = null;
  /** @type {ReturnType<typeof createInstrument> | null} */
  let voice = null;
  function mute() {
    void audio?.close().catch(() => {});
    audio = voice = null;
    music.setAttribute('aria-pressed', 'false');
  }
  async function toggle() {
    if (audio) return mute();
    const Audio = window.AudioContext || window.webkitAudioContext;
    let pending = null;
    try {
      pending = audio = new Audio();
      await pending.resume();
      if (pending !== audio) return;
      if (pending.state !== 'running') throw new Error();
      voice = createInstrument(pending);
      voice.master.gain.value = sound.volume() * .006;
      music.setAttribute('aria-pressed', 'true');
    } catch {
      if (pending !== audio) return;
      mute();
      status.textContent = t('Sound is unavailable.');
    }
  }
  /** @param {number} number */
  function play(number) {
    if (audio && voice && !document.hidden) voice.beep(notes[number - 1], audio.currentTime, { length: .6, loud: .26 });
  }
  const paintProgress = () => marks.forEach((m, i) => { m.className = i < progress ? 'kept' : ''; m.textContent = i < progress ? String(tune[i]) : ''; });
  /** @param {number} number */
  function press(number) {
    if (watching || signal.aborted || progress >= tune.length) return;
    stop();
    play(number);
    phase(1);
    written.hidden = !calm();
    const right = tune[progress] === number;
    if (right) progress++;
    else mistakes++;
    paintProgress();
    const part = tune.slice(0, progress).join(' · ');
    if (progress === tune.length) phase(2);
    update(progress, tune.length, right ? part : t('Try again') + (progress ? ' · ' + t('Your right notes are kept.') : ''));
    if (!right) demo.textContent = t('Show me again');
  }
  const windows = notes.map((_, i) => {
    const number = i + 1;
    const pane = key('lm-window', t('Window') + ' ' + number, () => press(number), signal);
    pane.setAttribute('aria-label', pane.dataset.tip || '');
    pane.setAttribute('aria-keyshortcuts', String(number));
    pane.textContent = String(number);
    board.append(pane);
    return pane;
  });
  // The dialog also receives the first key when its Back button still has focus.
  const scope = host.closest('dialog') || host;
  scope.addEventListener('keydown', event => {
    if (!/^[1-4]$/.test(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement && event.target.matches('input,textarea,select,[contenteditable]')) return;
    event.preventDefault();
    if (event.repeat || watching || progress === tune.length) return;
    const number = Number(event.key);
    windows[number - 1].focus({ preventScroll: true });
    press(number);
  }, { signal });
  const sequence = t('Window') + ' ' + tune.join(' · ');
  function stop() {
    window.clearTimeout(timer);
    timer = 0;
    watching = false;
    windows.forEach(pane => {
      pane.classList.remove('lit');
      pane.removeAttribute('aria-disabled');
    });
  }
  function yourTurn() {
    stop();
    phase(1);
    update(progress, tune.length, t('Your turn'));
    const hint = document.createElement('span');
    hint.className = 'sr-only'; hint.textContent = ' · ' + sequence;
    status.append(hint);
  }
  // Another demonstration keeps the correct prefix. Only an active timed demonstration locks the keys.
  function show() {
    if (signal.aborted || progress === tune.length) return;
    stop();
    phase(0);
    let index = 0;
    const still = calm();
    written.hidden = !still;
    if (still && !voice) { yourTurn(); return; }
    watching = true;
    windows.forEach(pane => pane.setAttribute('aria-disabled', 'true'));
    if (!still) board.scrollIntoView({ block: 'nearest' });
    const cue = () => {
      windows.forEach(pane => pane.classList.remove('lit'));
      if (index === tune.length) { yourTurn(); return; }
      const note = tune[index++];
      if (!still && !calm()) windows[note - 1].classList.add('lit');
      else written.hidden = false;
      play(note);
      status.textContent = t('Watch') + ' · ' + (still ? sequence : tune.slice(0, index).join(' · '));
      timer = window.setTimeout(cue, still ? 825 : 650);
    };
    cue();
  }
  phase(0);
  paintProgress();
  written.hidden = !calm();
  update(0, tune.length);
  const clear = () => {
    if (watching) yourTurn();
    else stop();
    mute();
  };
  signal.addEventListener('abort', clear, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); }, { signal });
  window.addEventListener('pagehide', clear, { signal });
}
