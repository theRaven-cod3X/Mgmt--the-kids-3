// The same course and collision coordinates on every screen. Only the flap ticks leave a finished round.
import { leave } from './screens.js';
import { t } from './speak.js';
import { createRun } from './meteor-run.js';
import { flightResult } from './flight-result.js';

const HZ = 120;

/** @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} cls @param {string} [text] */
function element(tag, cls, text = '') {
  const node = document.createElement(tag);
  node.className = 'flappy-' + cls;
  node.textContent = text;
  return node;
}

/** @param {string} cls @param {string} label */
function button(cls, label) {
  const b = element('button', cls, label);
  b.type = 'button';
  return b;
}

/** Draw the course at its simulation size. Changing the viewport only scales the illustration.
 * @param {HTMLButtonElement} sky */
function course(sky) {
  sky.innerHTML = `<svg viewBox="0 0 720 400" aria-hidden="true" focusable="false">
    <defs>
      <g id="flappy-meteor">
        <circle r="39" fill="#fa9a63" stroke="#ffe0a2" stroke-width="2"/>
        <path d="M-31-22Q-7-43 18-29T38 6Q30 38-1 39T-39 6Q-39-11-31-22" fill="#ca5f53"/>
        <path d="M-36 13Q-18 29 5 18T35-16Q47 15 19 33T-36 13" fill="#823e59"/>
        <g fill="#803651" stroke="#ffb16d" stroke-width="2.5">
          <circle cx="-11" cy="-12" r="11"/><circle cx="16" cy="3" r="7"/><circle cx="-10" cy="16" r="4"/>
        </g>
      </g>
    </defs>
    <g class="flappy-stars" fill="#fffbed"></g>
    <g transform="translate(560 98)" opacity=".8">
      <circle r="54" fill="#68cbed" opacity=".14"/>
      <circle r="47" fill="#3463b1" stroke="#89caff" stroke-width="2"/>
      <path d="M-42-17A45 45 0 0 1 36-26L27-19 9-22 5-11-9-9-15 0-19 15-32 6Z
        M43-15A46 46 0 0 1 8 45L17 26 9 10 24-1 36-1Z" fill="#65c6b7"/>
      <path d="M-36-27Q-7-61 30-34M-24-10l13-3m3 32 13-4" fill="none" stroke="#bceffb" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g class="flappy-rocks"></g>
    <g class="flappy-ship">
      <circle r="35" class="flappy-shield" stroke="#9af7ed" stroke-width="3" fill="#5febff" fill-opacity=".22"/>
      <image href="flight.svg" x="-21" y="-35" width="42" height="70"/>
    </g>
  </svg>`;
  const stars = sky.querySelector('.flappy-stars');
  for (let i = 1; i <= 105; i++) {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    star.setAttribute('cx', String(i * 181.7 % 720));
    star.setAttribute('cy', String((17 * i * i + i * 19) % 400));
    star.setAttribute('r', String(.6 + (i % 5) * .35));
    star.setAttribute('opacity', String(.32 + (i % 4) * .18));
    stars?.append(star);
  }
  const rocks = /** @type {SVGGElement} */ (sky.querySelector('.flappy-rocks'));
  const pilot = /** @type {SVGGElement} */ (sky.querySelector('.flappy-ship'));
  const shield = /** @type {SVGCircleElement} */ (sky.querySelector('.flappy-shield'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  /** @param {ReturnType<typeof createRun>['state']} state */
  return function draw(state) {
    const calm = reduced.matches || document.documentElement.matches('.calm, .slow');
    while (rocks.childElementCount > state.rocks.length) rocks.lastElementChild?.remove();
    state.rocks.forEach(({ x, y, r }, i) => {
      let rock = rocks.children[i];
      if (!rock) {
        rock = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        rock.setAttribute('href', '#flappy-meteor');
        rocks.append(rock);
      }
      rock.setAttribute('transform', `translate(${x} ${y}) scale(${r / 40}) rotate(${calm ? 0 : x * .2})`);
    });
    pilot.setAttribute('transform', `translate(${state.x} ${state.y}) rotate(${90 + (calm ? 0 : state.vy * .1)})`);
    shield.style.visibility = state.shield ? 'visible' : 'hidden';
  };
}

/** @param {(flaps: number[]) => void} onFinish @param {() => void} [onBoard] Without it, there is no leaderboard button.
 * @returns {() => void} Cancel the round and return focus to the opener. */
export function openFlappy(onFinish, onBoard) {
  const dialog = document.createElement('dialog');
  dialog.className = 'flappy';
  dialog.setAttribute('aria-label', t('Flappy Rocket'));
  const header = element('header', 'header');
  const hearts = element('span', 'hearts');
  hearts.setAttribute('role', 'img');
  const exit = button('close', '×');
  exit.setAttribute('aria-label', t('Close'));
  header.append(element('h2', 'title', t('Flappy Rocket')), hearts, exit);
  const stats = element('dl', 'stats');
  /** @param {string} key @param {string} label */
  function stat(key, label) {
    const pair = element('div', 'stat'), value = element('dd', key);
    pair.append(element('dt', 'label', label), value);
    stats.append(pair);
    return value;
  }
  const distance = stat('distance', t('Distance'));
  const level = stat('level', t('Level'));
  const score = stat('score', t('Score'));
  const progress = element('div', 'progress');
  progress.setAttribute('aria-hidden', 'true');
  const fill = element('div', 'fill');
  progress.append(fill);
  const hint = t('Tap or press Space to fly up.');
  const sky = button('sky', '');
  const draw = course(sky);
  const overlay = element('span', 'overlay');
  sky.append(overlay);
  const live = element('div', 'live');
  live.setAttribute('role', 'status');
  const controls = element('div', 'buttons');
  const action = button('action', hint), pause = button('pause', t('Pause'));
  const replay = button('replay', t('Replay')), board = button('board', t('Leaderboard'));
  action.setAttribute('aria-keyshortcuts', 'Space ArrowUp');
  pause.setAttribute('aria-keyshortcuts', 'P');
  controls.append(action, pause, replay, board);
  dialog.append(header, stats, progress, sky, live, controls);

  let run = createRun(0, 720);
  /** @type {number[]} */
  let flaps = [];
  let tick = 0, fraction = 0, last = 0, frame = 0;
  let previousLives = -1, previousLevel = 0, previousDistance = -1;
  const controller = new AbortController();
  const { signal } = controller;

  function paint() {
    const s = run.state;
    const values = flightResult(s);
    draw(s);
    fill.style.transform = `scaleX(${s.progress})`;
    if (values.distance !== previousDistance || s.lives !== previousLives) {
      distance.textContent = values.distance + ' km';
      score.textContent = String(s.progress ? values.score : 0);
      previousDistance = values.distance;
    }
    if (s.lives !== previousLives || values.level !== previousLevel) {
      hearts.textContent = '♥'.repeat(s.lives) + '♡'.repeat(3 - s.lives);
      hearts.setAttribute('aria-label', t('Hearts') + ' ' + s.lives + ' / 3');
      level.textContent = values.level + ' / ' + s.total;
      if (s.progress) live.textContent = t('Level') + ' ' + values.level + ', ' + t('Hearts') + ' ' + s.lives;
      previousLives = s.lives;
      previousLevel = values.level;
    }
  }

  /** @param {'ready' | 'running' | 'paused' | 'won' | 'crashed'} mode */
  function show(mode) {
    dialog.dataset.state = mode;
    const ended = mode === 'won' || mode === 'crashed';
    sky.disabled = ended;
    overlay.hidden = mode === 'running';
    overlay.textContent = mode === 'ready' ? '▶ ' + t('Play') : mode === 'paused' ? t('Paused')
      : mode === 'won' ? t('You won') : ended ? t('Try again') : '';
    sky.setAttribute('aria-label', mode === 'paused' ? t('Continue') : ended ? overlay.textContent : hint);
    action.textContent = mode === 'paused' ? t('Continue') : hint;
    action.hidden = ended;
    // Reserve the pause target before takeoff so the controls stay under the same fingers.
    pause.hidden = mode === 'paused' || ended;
    pause.disabled = mode !== 'running';
    replay.disabled = replay.hidden = !ended;
    board.disabled = board.hidden = !ended || !onBoard;
    if (ended) {
      live.textContent = overlay.textContent + '. ' + t('Score') + ' ' + score.textContent;
      replay.focus({ preventScroll: true });
    } else {
      live.textContent = overlay.textContent;
    }
  }

  // Every tick applies the recorded input before the engine advances. No wall-clock time
  // or paused interval is part of the replay. A dropped frame can span many whole ticks.
  /** @param {number} now */
  function advance(now) {
    fraction += Math.max(0, now - last) * HZ / 1000;
    last = Math.max(last, now);
    while (fraction >= 1 - 1e-8 && run.state.status === 'playing') {
      run.step(1 / HZ);
      tick++;
      fraction--;
    }
    paint();
    if (run.state.status !== 'playing') {
      cancelAnimationFrame(frame);
      show(run.state.status);
      onFinish(flaps);
    }
  }
  /** @param {number} now */
  function animate(now) {
    if (signal.aborted || dialog.dataset.state !== 'running') return;
    advance(now);
    if (!signal.aborted && dialog.dataset.state === 'running') frame = requestAnimationFrame(animate);
  }
  function start() {
    last = performance.now();
    show('running');
    frame = requestAnimationFrame(animate);
  }
  function fly() {
    if (signal.aborted) return;
    if (dialog.dataset.state === 'paused') return start();
    if (dialog.dataset.state === 'ready') start();
    else if (dialog.dataset.state === 'running') advance(performance.now());
    if (dialog.dataset.state !== 'running' || flaps.at(-1) === tick) return;
    flaps.push(tick);
    run.flap();
  }
  function hold() {
    if (dialog.dataset.state !== 'running') return;
    cancelAnimationFrame(frame);
    show('paused');
    action.focus({ preventScroll: true });
  }
  function close() {
    if (signal.aborted) return;
    controller.abort();
    cancelAnimationFrame(frame);
    dialog.close();
    leave(dialog);
  }
  exit.addEventListener('click', close, { signal });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, { signal });
  dialog.addEventListener('close', close, { signal });
  for (const target of [action, sky]) target.addEventListener('click', fly, { signal });
  pause.addEventListener('click', hold, { signal });
  replay.addEventListener('click', () => {
    run = createRun(0, 720);
    tick = fraction = 0;
    flaps = [];
    paint();
    show('ready');
    action.focus({ preventScroll: true });
  }, { signal });
  board.addEventListener('click', () => { close(); onBoard?.(); }, { signal });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key.toLowerCase() === 'p') {
      event.preventDefault();
      if (event.repeat) return;
      if (dialog.dataset.state === 'paused') start();
      else hold();
    } else if (event.key === 'ArrowUp' || ((event.key === ' ' || event.key === 'Enter') &&
      (event.target === sky || event.target === action || event.target === dialog))) {
      event.preventDefault();
      if (!event.repeat) fly();
    }
  }, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) hold(); }, { signal });
  window.addEventListener('blur', hold, { signal });
  window.addEventListener('pagehide', close, { signal });
  document.body.append(dialog);
  show('ready');
  paint();
  dialog.showModal();
  action.focus({ preventScroll: true });
  return close;
}
