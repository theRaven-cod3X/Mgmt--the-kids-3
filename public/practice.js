// One unsaved drawing. Only the preview engine knows when it has ended.
import { generationLimit, createPreview, population } from './life.js';
import { t } from './i18n.js';

const SIZE = 8;
export class PracticeRound {
  drawing = Uint8Array.from([
    '01000010',
    '00100100',
    '01111110',
    '01011010',
    '01111110',
    '00100100',
    '01000010',
    '00000000',
  ].join(''), Number);
  /** @type {boolean | null} */
  guess = null;
  /** @type {ReturnType<typeof createPreview> | null} */
  run = null;

  /** @param {number | 'erase' | 'random'} change */
  edit(change) {
    if (this.run) return;
    if (change === 'erase') this.drawing.fill(0);
    else if (change === 'random') this.drawing = this.drawing.map(() => Number(Math.random() < 0.3));
    else this.drawing[change] ^= 1;
    this.guess = null;
  }
  /** @param {boolean} lives */
  predict(lives) {
    if (!this.run) this.guess = this.guess === lives ? null : lives;
  }
  play() {
    if (this.guess !== null && !this.run) this.run = createPreview(this.drawing, SIZE);
    return this.run;
  }
  retry() {
    this.run = null;
    this.guess = null;
  }
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} style @param {string} [text]
 */
function element(tag, style, text = '') {
  const node = document.createElement(tag);
  node.className = style;
  node.textContent = text;
  return node;
}

/**
 * @param {HTMLElement} host
 * @param {{choose: () => void, create: () => void, home: () => void}} exits
 */
export function mountPractice(host, { choose, create, home }) {
  const round = new PracticeRound();
  const events = new AbortController();
  const { signal } = events;
  let cursor = 0, timer = 0;
  /** @param {string} label @param {() => void} action @param {string} [style] */
  function button(label, action, style = 'btn') {
    const node = element('button', style, label);
    node.type = 'button';
    node.addEventListener('click', action, { signal });
    return node;
  }

  const section = element('section', 'practice');
  const header = element('header', 'practice-heading');
  header.append(element('h1', '', t('Practice')), element('p', 'soft', t('Nothing is saved.')));
  const picture = element('div', 'practice-picture');
  const board = element('div', 'practice-board');
  board.dir = 'ltr'; // The arrow keys follow the drawing, even when the words read right to left.
  board.setAttribute('role', 'group');
  const name = t('{n} by {n} drawing board', { n: SIZE });
  const hint = t('Arrow keys move, Space switches a square.');
  const cells = Array.from(round.drawing, (_, i) => {
    const square = button('', () => { move(i); round.edit(i); paint(); }, 'practice-cell');
    square.tabIndex = i === cursor ? 0 : -1;
    square.setAttribute('aria-label', t('Row {r}, column {c}', { r: Math.floor(i / SIZE) + 1, c: i % SIZE + 1 }));
    square.addEventListener('focus', () => move(i), { signal });
    board.append(square);
    return square;
  });
  /** @param {number} index */
  function move(index) {
    cells[cursor].tabIndex = -1;
    cursor = index;
    cells[cursor].tabIndex = 0;
  }
  board.addEventListener('keydown', (event) => {
    const col = cursor % SIZE, last = cells.length - 1;
    const positions = /** @type {Record<string, number>} */ ({
      ArrowLeft: col ? cursor - 1 : cursor, ArrowRight: col < SIZE - 1 ? cursor + 1 : cursor,
      ArrowUp: cursor >= SIZE ? cursor - SIZE : cursor, ArrowDown: cursor + SIZE <= last ? cursor + SIZE : cursor,
      Home: event.ctrlKey ? 0 : cursor - col, End: event.ctrlKey ? last : cursor - col + SIZE - 1,
    });
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    cells[positions[event.key]].focus();
  }, { signal });
  const tools = element('div', 'practice-tools');
  const random = button(t('Random'), () => { round.edit('random'); paint(); });
  const erase = button(t('Erase'), () => { round.edit('erase'); paint(); });
  random.dataset.tip = t('Fill the square with random cells.');
  erase.dataset.tip = t('Clear every cell in this square.');
  const counter = element('p', 'practice-counter');
  counter.id = 'practice-counter';
  board.setAttribute('aria-describedby', counter.id);
  const drawingHint = element('p', 'practice-instruction', t('Draw on the {n} by {n} square', { n: SIZE }));
  tools.append(random, erase);
  picture.append(drawingHint, board, tools);

  const controls = element('div', 'practice-controls');
  const choices = element('div', 'practice-choices');
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', t('Your prophecy'));
  const lives = button(t('Life continues'), () => { round.predict(true); paint(); });
  const dies = button(t('Life dies out'), () => { round.predict(false); paint(); });
  choices.append(lives, dies);
  const result = element('div', 'practice-result');
  result.setAttribute('role', 'status');
  result.setAttribute('aria-atomic', 'true');
  const outcome = element('h2', '');
  const prediction = element('p', '');
  result.append(outcome, prediction);
  const play = button(t('Play'), () => {
    if (round.run) {
      window.clearTimeout(timer);
      round.retry();
      paint();
      cells[cursor].focus({ preventScroll: true });
      board.scrollIntoView({ block: 'nearest' });
      return;
    }
    const run = round.play();
    if (!run) return;
    const advance = () => {
      if (document.documentElement.matches('.calm, .slow') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        while (!run.done) run.tick();
      }
      paint();
      if (!run.done) timer = window.setTimeout(() => { run.tick(); advance(); }, 180);
    };
    advance();
    // When the controls collapse, bring the drawing back without jumping past it.
    board.scrollIntoView({ block: 'nearest' });
  }, 'btn practice-play');
  const instruction = element('p', 'practice-instruction', t('Up to {n} generations', { n: generationLimit(SIZE) }));
  controls.append(instruction, counter, result, choices, play);
  const actions = element('div', 'practice-actions');
  actions.append(button(t('Choose player'), choose), button(t('New player'), create), button(t('Home'), home));

  function paint() {
    const { run, guess, drawing } = round;
    const shown = run?.board ?? drawing;
    board.setAttribute('aria-label', run ? name : name + '. ' + hint);
    cells.forEach((cell, i) => {
      cell.disabled = !!run;
      cell.setAttribute('aria-pressed', String(!!shown[i]));
    });
    drawingHint.hidden = instruction.hidden = choices.hidden = tools.hidden = !!run;
    lives.setAttribute('aria-pressed', String(guess === true));
    dies.setAttribute('aria-pressed', String(guess === false));
    play.disabled = guess === null;
    play.classList.toggle('is-playing', !!run && !run.done);
    play.textContent = run ? (run.done ? t('Back to drawing') : t('Stop')) : t('Play');
    counter.textContent = t('Generation {g}: {n} cells alive.', { g: run?.gen ?? 0, n: population(shown) });
    const message = !run ? t('Make your prophecy') : !run.done ? t('Watching it play out')
      : run.alive ? t('Life continues') : t('Life dies out');
    if (outcome.textContent !== message) {
      outcome.textContent = message;
      result.classList.toggle('is-right', !!run?.done && run.alive === guess);
      prediction.textContent = run ? (run.alive === guess ? t('Yes, you’re right.') + ' ' : '') +
        (guess ? t('Your prophecy: life on the board goes on.') : t('Your prophecy: every cell will be gone.')) : '';
    }
  }

  paint();
  section.append(header, picture, controls, actions);
  host.replaceChildren(section);
  return () => {
    window.clearTimeout(timer);
    events.abort();
    section.remove();
  };
}
