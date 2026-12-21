// One unsaved drawing. Only the preview engine knows when it has ended.
import { CAP, createPreview, population } from './life.js';
import { t } from './i18n.js';
import { handbookText } from './handbook.js';

const SIZE = 8;
const PATTERNS = {
  pip: {
    label: 'Pip the Bot',
    rows: [
      '01000010',
      '00100100',
      '01111110',
      '01011010',
      '01111110',
      '00100100',
      '01000010',
      '00000000',
    ],
  },
  still: {
    label: 'Still life',
    rows: [
      '00000000',
      '00000000',
      '00000000',
      '00011000',
      '00011000',
      '00000000',
      '00000000',
      '00000000',
    ],
  },
  glider: {
    label: 'Glider on the loose',
    rows: [
      '00000000',
      '00000000',
      '00010000',
      '00001000',
      '00111000',
      '00000000',
      '00000000',
      '00000000',
    ],
  },
};

/** @typedef {keyof typeof PATTERNS} Pattern */
/** @param {Pattern} pattern */
const patternCells = (pattern) => Uint8Array.from(PATTERNS[pattern].rows.join(''), Number);

export class PracticeRound {
  drawing = patternCells('pip');
  /** @type {Pattern | null} */
  pattern = 'pip';
  cursor = 0;
  predictAgain = false;
  showOriginal = false;
  /** @type {boolean | null} */
  guess = null;
  /** @type {ReturnType<typeof createPreview> | null} */
  run = null;

  /** @param {number | 'erase' | 'random' | Pattern} change */
  edit(change) {
    if (this.run || change === this.pattern) return;
    this.pattern = null;
    if (change === 'erase') this.drawing.fill(0);
    else if (change === 'random') this.drawing = this.drawing.map(() => Number(Math.random() < 0.3));
    else if (typeof change === 'number') this.drawing[change] ^= 1;
    else {
      this.drawing = patternCells(change);
      this.pattern = change;
    }
    this.predictAgain ||= this.guess !== null;
    this.guess = null;
  }
  /** @param {boolean} lives */
  predict(lives) {
    if (!this.run) {
      this.guess = this.guess === lives ? null : lives;
      this.predictAgain = false;
    }
  }
  play() {
    if (this.guess !== null && !this.run) this.run = createPreview(this.drawing, SIZE, CAP);
    return this.run;
  }
  finish() {
    const run = this.run;
    if (run) while (!run.done) run.tick();
  }
  /** @param {boolean} original */
  compare(original) {
    if (this.run?.done) this.showOriginal = original;
  }
  get frame() {
    const preview = this.showOriginal ? null : this.run;
    return { board: preview?.board ?? this.drawing, gen: preview?.gen ?? 0 };
  }
  retry() {
    this.run = null;
    this.guess = null;
    this.predictAgain = false;
    this.showOriginal = false;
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
 * @param {{choose: () => void, create: () => void, home: () => void} | null} exits null when the board sits
 *   inside a longer page that has its own heading and ways on (the practice page)
 * @param {PracticeRound} [round] Only reused for a redraw of this same practice page.
 */
export function mountPractice(host, exits, round = new PracticeRound()) {
  const events = new AbortController();
  const { signal } = events;
  let timer = 0;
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
  const drawing = t('Draw on the {n} by {n} square', { n: SIZE });
  const instruction = element('p', 'practice-instruction', drawing);
  instruction.id = 'practice-draw';
  const presets = element('div', 'practice-presets');
  presets.setAttribute('role', 'group');
  presets.setAttribute('aria-labelledby', instruction.id);
  const patternButtons = (/** @type {Pattern[]} */ (Object.keys(PATTERNS))).map((pattern) => {
    const preset = button('', () => { round.edit(pattern); paint(); }, 'btn practice-preset');
    preset.dataset.tip = t(handbookText('practice.' + pattern));
    const preview = element('span', 'practice-preview');
    preview.setAttribute('aria-hidden', 'true');
    patternCells(pattern).forEach((value, i) => {
      if (!value) return;
      const cell = element('span', '');
      cell.style.gridColumn = String(i % SIZE + 1);
      cell.style.gridRow = String(Math.floor(i / SIZE) + 1);
      preview.append(cell);
    });
    preset.append(preview, element('span', '', t(PATTERNS[pattern].label)));
    presets.append(preset);
    return { preset, pattern };
  });
  const board = element('div', 'practice-board');
  board.id = 'practice-board';
  board.dir = 'ltr'; // The arrow keys follow the drawing, even when the words read right to left.
  board.setAttribute('role', 'group');
  const name = t('{n} by {n} drawing board', { n: SIZE });
  const hint = element('p', 'sr-only', t('Arrow keys move, Space switches a square.'));
  hint.id = 'practice-keys';
  const cells = Array.from(round.drawing, (_, i) => {
    const square = button('', () => { move(i); round.edit(i); paint(); }, 'practice-cell');
    square.tabIndex = i === round.cursor ? 0 : -1;
    square.setAttribute('aria-label', t('Row {r}, column {c}', { r: Math.floor(i / SIZE) + 1, c: i % SIZE + 1 }));
    square.setAttribute('aria-describedby', hint.id);
    square.addEventListener('focus', () => move(i), { signal });
    board.append(square);
    return square;
  });
  /** @param {number} index */
  function move(index) {
    cells[round.cursor].tabIndex = -1;
    round.cursor = index;
    cells[index].tabIndex = 0;
  }
  board.addEventListener('keydown', (event) => {
    const { cursor } = round;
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
  const counter = element('p', 'practice-counter');
  counter.setAttribute('aria-atomic', 'true');
  tools.append(random, erase);
  const compare = element('div', 'practice-compare');
  compare.setAttribute('role', 'group');
  compare.setAttribute('aria-label', t('The board'));
  const before = button(t('Before'), () => { round.compare(true); paint(); });
  const after = button(t('After'), () => { round.compare(false); paint(); });
  before.dataset.tip = t(handbookText('practice.before'));
  after.dataset.tip = t(handbookText('practice.after'));
  for (const choice of [before, after]) choice.setAttribute('aria-controls', board.id);
  compare.append(before, after);
  picture.append(instruction, presets, hint, board, tools, compare);

  const controls = element('div', 'practice-controls');
  const prophecy = element('h2', '', t('Make your prophecy'));
  prophecy.id = 'practice-prophecy';
  const choices = element('div', 'practice-choices');
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-labelledby', prophecy.id);
  const lives = button(t('Life continues'), () => { round.predict(true); paint(); });
  const dies = button(t('Life dies out'), () => { round.predict(false); paint(); });
  choices.append(lives, dies);
  const result = element('div', 'practice-result');
  result.setAttribute('role', 'status');
  result.setAttribute('aria-atomic', 'true');
  const outcome = element('p', 'practice-outcome');
  const prediction = element('p', '');
  result.append(outcome, prediction);
  const runControls = element('div', 'practice-run');
  const play = button(t('Play'), () => {
    if (round.run) {
      window.clearTimeout(timer);
      round.retry();
      paint();
      cells[round.cursor].focus();
      return;
    }
    const run = round.play();
    if (!run) return;
    advance();
  }, 'btn practice-play');
  const skip = button(t('Skip to the end'), () => {
    window.clearTimeout(timer);
    round.finish();
    paint();
  });
  skip.dataset.tip = t(handbookText('bar.skip'));
  runControls.append(play, skip);
  const feedback = element('div', 'practice-feedback');
  feedback.append(result, counter);
  controls.append(prophecy, choices, runControls, feedback);
  const actions = element('div', 'practice-actions');
  if (exits) actions.append(button(t('Choose player'), exits.choose), button(t('New player'), exits.create), button(t('Home'), exits.home));

  function advance() {
    const run = round.run;
    if (run && (document.documentElement.matches('.calm, .slow') || matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      round.finish();
    }
    paint();
    if (run && !run.done) timer = window.setTimeout(() => { run.tick(); advance(); }, 180);
  }

  function paint() {
    const { run, guess, showOriginal } = round;
    const { board: shown, gen } = round.frame;
    const finished = !!run?.done;
    const label = showOriginal ? before.textContent : after.textContent;
    const phase = !run ? 'draw' : finished ? 'compare' : 'watch';
    if (section.dataset.phase !== phase) section.dataset.phase = phase;
    // The picture can only be edited before Play. Give the same board a new
    // caption while it runs, without announcing each generation.
    const caption = finished ? t('The board') + ' · ' + label : run ? t('The board') : drawing;
    if (instruction.textContent !== caption) instruction.textContent = caption;
    board.setAttribute('aria-label', finished ? name + ' · ' + label : name);
    cells.forEach((cell, i) => {
      cell.disabled = !!run;
      cell.setAttribute('aria-pressed', String(!!shown[i]));
    });
    for (const { preset, pattern } of patternButtons) {
      preset.disabled = !!run;
      preset.setAttribute('aria-pressed', String(round.pattern === pattern));
    }
    random.disabled = erase.disabled = lives.disabled = dies.disabled = !!run;
    tools.hidden = finished;
    compare.hidden = !finished;
    prophecy.hidden = choices.hidden = finished;
    before.setAttribute('aria-pressed', String(showOriginal));
    after.setAttribute('aria-pressed', String(finished && !showOriginal));
    lives.setAttribute('aria-pressed', String(guess === true));
    dies.setAttribute('aria-pressed', String(guess === false));
    play.disabled = guess === null;
    play.textContent = run ? (run.done ? t('Back to drawing') : t('Stop')) : t('Play');
    const skipping = !!run && !run.done;
    if (!skipping && document.activeElement === skip) play.focus({ preventScroll: true });
    skip.hidden = !skipping;
    counter.setAttribute('aria-live', finished ? 'polite' : 'off');
    const count = t('Generation {g}: {n} cells alive.', { g: gen, n: population(shown) });
    if (counter.textContent !== count) counter.textContent = count;
    const message = !run ? '' : !run.done ? t('Watching it play out')
      : run.alive ? t('Life continues') : t('Life dies out');
    const detail = run ? (run.done && run.alive === guess ? t('Yes, you’re right.') + ' ' : '') +
      (guess ? t('Your prophecy: life on the board goes on.') : t('Your prophecy: every cell will be gone.'))
      : round.predictAgain ? t('Make your prophecy first.') : '';
    if (outcome.textContent !== message) outcome.textContent = message;
    if (prediction.textContent !== detail) prediction.textContent = detail;
  }

  advance();
  if (exits) section.append(header, picture, controls, actions);
  else { section.classList.add('practice-embedded'); section.append(picture, controls); }
  host.replaceChildren(section);
  return () => {
    window.clearTimeout(timer);
    events.abort();
    section.remove();
  };
}
