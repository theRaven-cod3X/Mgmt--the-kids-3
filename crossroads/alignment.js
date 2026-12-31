import { earn } from './passport-badges.js';
import { CHAPTERS, chapterQuestions, moodOf, sixFor, STANDS } from './questions.js';
import { cheer, make, rocket, SCALE, squares, tone } from './tour-kit.js';

/** @typedef {import('./questions.js').Question} Question */

// ---------- the smiley and its line: misaligned, aligned, maligned ----------
const ROUND = ['....yyyyy....', '..yyyyyyyyy..', '.yyyyyyyyyyy.', '.yyyyyyyyyyy.', 'yyyyyyyyyyyyy', 'yyyyyyyyyyyyy', 'yyyyyyyyyyyyy', 'yyyyyyyyyyyyy', 'yyyyyyyyyyyyy', '.yyyyyyyyyyy.', '.yyyyyyyyyyy.', '..yyyyyyyyy..', '....yyyyy....'];
/** What each mood draws over the round face, from no fear at all (sunglasses) to a lot of it (a drop of sweat). @type {Record<string, [row: number, cells: string][]>} */
const MOODS = {
  '-2': [[4, 'yddddddddddd'], [5, 'yydwddyddwd'], [6, 'yydddyydddy'], [8, 'yyyddddddd'], [9, '.yyydrrrd'], [10, '.yyyyddd']],
  '-1': [[4, 'yyyddyyydd'], [5, 'yyyddyyydd'], [8, 'yyyddddddd'], [9, '.yyyddddd'], [10, '.yyyyrrr']],
  0: [[4, 'yyyddyyydd'], [5, 'yyyddyyydd'], [8, 'yyydyyyyyd'], [9, '.yyyddddd']],
  1: [[2, '.yyddyyydd'], [4, 'yyyddyyydd'], [5, 'yyyddyyydd'], [9, '.yyyddddd']],
  2: [[2, '.yddyyyyydd'], [4, 'yywwwyywwwy'], [5, 'yywdwyywdwyb'], [6, 'yywwwyywwwyb'], [8, 'yyyyddddd'], [9, '.yydyyyyyd']],
};
/** @param {number} mood */
export function smiley(mood) {
  const rows = [...ROUND];
  for (const [y, cells] of MOODS[mood]) rows[y] = cells + rows[y].slice(cells.length);
  return `<svg viewBox="0 0 52 52" aria-hidden="true">${squares(rows, { y: '#FFCE63', d: '#242343', w: '#FFF9EE', r: '#FF5F7E', b: '#5ED5ED' })}</svg>`;
}
// The three names are Pip's own words and stay as they are in every language. The line under each says what it means.
const ZONES = [['Misaligned', 'No fear of AI'], ['Aligned', 'A good balance'], ['Maligned', 'Fear of AI']];
const ENDINGS = ['You are not afraid of AI. I like your courage! Check me now and then, because I can be wrong.',
  'You use AI and you check it too. That is where I feel at home.',
  'AI feels a little scary to you. That is all right. Ask questions, and look at it together with someone you trust.'];
/** The line with the player's smiley on it. Left and right stay where they are in every language.
 * @param {number} count how many questions move it */
function smileyLine(count) {
  const line = make('div', 'quiz-line'), face = make('span', 'quiz-face'), zones = make('div', 'quiz-zones');
  line.dir = 'ltr';
  face.setAttribute('aria-hidden', 'true');
  const names = ZONES.map(([name, meaning]) => {
    const zone = make('p');
    zone.append(make('b', '', name), make('small', '', meaning));
    return zone;
  });
  zones.append(...names);
  line.append(face, make('div', 'quiz-rail'), zones);
  let sum = 0, mood = NaN;
  /** @param {number} lean */
  function move(lean) {
    sum += lean;
    line.style.setProperty('--stand', String(sum / count));
    const now = moodOf(sum, count);
    if (now !== mood) face.innerHTML = smiley(mood = now);
    names.forEach((zone, i) => { if (i === Math.sign(now) + 1) zone.setAttribute('aria-current', 'true'); else zone.removeAttribute('aria-current'); });
  }
  move(0);
  return { line, move, zone: () => Math.sign(mood) + 1 };
}

/** Ask the questions that move the smiley, then show where it stands. Nothing is kept: a new round starts in the middle.
 * @param {HTMLElement} box @param {readonly Question[]} questions @param {{ last: string, done: () => void, finished?: () => void }} options
 * what the last button says and does, and what happens as soon as every question is answered */
export function askStands(box, questions, { last, done, finished }) {
  const stand = smileyLine(questions.length);
  askAll(box, questions, { stand, last: 'Show my smiley', done: () => {
    const zone = stand.zone(), title = make('h3', 'quiz-question', ZONES[zone][0]), words = make('p', 'quiz-reply');
    const again = make('button', 'tour-btn', 'Play again'), go = make('button', 'tour-btn go', last), ways = make('div', 'quiz-ways');
    title.tabIndex = -1;
    words.append('Pip says “', ENDINGS[zone], '”');
    again.addEventListener('click', () => {
      askStands(box, questions, { last, done, finished });
      /** @type {HTMLElement | null} */ (box.querySelector('.quiz-question'))?.focus({ preventScroll: true });
    });
    go.addEventListener('click', done);
    ways.append(again, go);
    stand.line.classList.add('at-end');
    box.replaceChildren(stand.line, title, words, make('p', 'quiz-said', 'This is only about today’s answers. Nothing is kept.'), ways);
    title.focus({ preventScroll: true });
    stand.line.scrollIntoView({ block: 'nearest' }); // on a phone the last question may have scrolled past it
    finished?.();
  } });
}

/** Ask questions one after another inside a box. A lamp goes out and the rocket moves on with every answer: the
 * countdown counts questions, never seconds. No score, no judgement, no saved answer. With a stand, the smiley and its
 * line take the rocket's place, and the three answers lean left, not at all and right.
 * @param {HTMLElement} box @param {readonly Question[]} questions
 * @param {{ last: string, done: () => void, stand?: ReturnType<typeof smileyLine> }} options what the last button says and does */
export function askAll(box, questions, { last, done, stand }) {
  let index = 0;
  const track = make('div', 'quiz-track'), number = make('b', 'quiz-left'), ship = make('span', 'quiz-ship');
  const lamps = questions.map(() => make('i')), left = make('p', 'quiz-said');
  number.setAttribute('aria-hidden', 'true');
  ship.setAttribute('aria-hidden', 'true');
  ship.innerHTML = rocket;
  track.style.setProperty('--n', String(questions.length));
  track.append(...(stand ? [] : [number, ship]), ...lamps);
  const title = make('h3', 'quiz-question'), choices = make('div', 'quiz-options'), reply = make('p', 'quiz-reply');
  const next = make('button', 'tour-btn go quiz-next');
  title.tabIndex = reply.tabIndex = -1;
  box.replaceChildren(...(stand ? [stand.line] : []), track, left, title, reply, choices, next);
  function count(/** @type {number} */ answered) {
    const more = questions.length - answered;
    track.style.setProperty('--at', String(answered / questions.length));
    number.textContent = String(more);
    left.textContent = 'Questions to go: ' + more;
    lamps.forEach((lamp, i) => lamp.classList.toggle('out', i < answered));
  }
  function ask(focus = true) {
    const { ask: question, answers, say } = questions[index];
    count(index);
    title.textContent = question;
    reply.hidden = next.hidden = true;
    choices.hidden = false;
    // The answer in the middle of the line is not always the middle button.
    const order = stand ? answers.map((_, i) => (i + index) % answers.length) : answers.map((_, i) => i);
    choices.replaceChildren(...order.map((i) => {
      const answer = answers[i];
      const option = make('button', 'tour-btn', answer);
      option.addEventListener('click', () => {
        tone(SCALE[index % 6 + 2], .3);
        reply.replaceChildren('Pip says “', Array.isArray(say) ? say[i] : say, '”'); // three texts: the shell translates each
        choices.hidden = true;
        reply.hidden = next.hidden = false;
        count(index + 1);
        stand?.move(i - 1);
        next.textContent = index + 1 < questions.length ? 'Next question' : last;
        reply.focus({ preventScroll: true });
      });
      return option;
    }));
    if (focus) title.focus({ preventScroll: true });
  }
  next.addEventListener('click', () => { if (++index < questions.length) ask(); else { cheer(); done(); } });
  ask(false);
}

let flights = 0;
/** Six questions that move the smiley, just before the countdown. A second flight brings six others.
 * @param {{ signal: AbortSignal, back: () => void, done: () => void }} options */
export function beforeFlight({ signal, back, done }) {
  const arcade = /** @type {HTMLDialogElement} */ (document.getElementById('arcade'));
  const panel = /** @type {HTMLElement} */ (document.getElementById('alignment'));
  const box = /** @type {HTMLElement} */ (document.getElementById('check'));
  const scope = new AbortController();
  function clear() {
    scope.abort();
    signal.removeEventListener('abort', clear);
    box.replaceChildren();
    panel.hidden = true;
    arcade.classList.remove('checking');
    arcade.close();
  }
  function fly() { clear(); done(); }
  signal.addEventListener('abort', clear, { once: true });
  document.getElementById('skip-check')?.addEventListener('click', fly, { signal: scope.signal });
  arcade.addEventListener('cancel', (event) => { event.preventDefault(); back(); }, { signal: scope.signal });
  arcade.classList.add('checking');
  arcade.classList.remove('landed', 'homing');
  panel.hidden = false;
  arcade.showModal();
  askStands(box, sixFor(flights++), { last: 'Start the countdown', done: fly, finished: () => earn('thinker') });
  /** @type {HTMLElement | null} */ (box.querySelector('.quiz-question'))?.focus();
}

/** The whole quiz with the smiley, and all 42 questions, one chapter of seven at a time. A finished chapter stays lit until the page closes. @type {Set<number>} */
const finished = new Set();
/** @param {HTMLElement} box @param {(text: string) => void} say */
export function allQuestions(box, say) {
  function chapters(focus = -1) {
    const list = make('div', 'quiz-chapters'), whole = make('button', 'tour-btn go quiz-whole'), face = make('span', 'quiz-face');
    face.innerHTML = smiley(0);
    whole.append(face, make('b', '', 'Play the whole quiz'));
    whole.addEventListener('click', () => {
      say('Every answer moves your smiley.');
      askStands(box, STANDS, { last: 'Back to the chapters', done: () => { say('Thank you! Another chapter?'); chapters(); /** @type {HTMLElement | null} */ (box.querySelector('.quiz-whole'))?.focus({ preventScroll: true }); } });
      /** @type {HTMLElement | null} */ (box.querySelector('.quiz-question'))?.focus({ preventScroll: true });
    });
    CHAPTERS.forEach((chapter, i) => {
      const button = make('button', 'tour-btn');
      const sign = make('span', 'quiz-sign', chapter.sign);
      sign.setAttribute('aria-hidden', 'true');
      button.append(sign, make('b', '', chapter.name));
      if (finished.has(i)) button.append(make('small', '', 'Done'));
      button.addEventListener('click', () => {
        askAll(box, chapterQuestions(i), { last: 'Back to the chapters', done: () => {
          finished.add(i);
          say(finished.size === CHAPTERS.length ? 'All 42 questions! Thank you for thinking with me.' : 'Thank you! Another chapter?');
          chapters(i);
        } });
        /** @type {HTMLElement | null} */ (box.querySelector('.quiz-question'))?.focus({ preventScroll: true });
      });
      list.append(button);
    });
    box.replaceChildren(whole, list);
    if (focus >= 0) /** @type {HTMLElement} */ (list.children[focus]).focus({ preventScroll: true });
  }
  chapters();
}
