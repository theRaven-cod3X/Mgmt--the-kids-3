import { CHAPTERS, chapterQuestions, sixFor } from './questions.js';
import { cheer, make, rocket, SCALE, tone } from './tour-kit.js';
import { passportSteps } from './passport-steps.js';

/** @typedef {import('./questions.js').Question} Question */

/** Ask questions one after another inside a box. A lamp goes out and the rocket moves on with every answer: the
 * countdown counts questions, never seconds. No score, no judgement, no saved answer.
 * @param {HTMLElement} box @param {Question[]} questions @param {{ last: string, done: () => void }} options what the last button says and does */
export function askAll(box, questions, { last, done }) {
  let index = 0;
  const track = make('div', 'quiz-track'), number = make('b', 'quiz-left'), ship = make('span', 'quiz-ship');
  const lamps = questions.map(() => make('i')), left = make('p', 'quiz-said');
  number.setAttribute('aria-hidden', 'true');
  ship.setAttribute('aria-hidden', 'true');
  ship.innerHTML = rocket;
  track.append(number, ship, ...lamps);
  const title = make('h3', 'quiz-question'), choices = make('div', 'quiz-options'), reply = make('p', 'quiz-reply');
  const next = make('button', 'tour-btn go quiz-next');
  title.tabIndex = reply.tabIndex = -1;
  box.replaceChildren(track, left, title, reply, choices, next);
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
    choices.replaceChildren(...answers.map((answer, i) => {
      const option = make('button', 'tour-btn', answer);
      option.addEventListener('click', () => {
        tone(SCALE[index % 6 + 2], .3);
        reply.replaceChildren('Pip says “', Array.isArray(say) ? say[i] : say, '”'); // three texts: the shell translates each
        choices.hidden = true;
        reply.hidden = next.hidden = false;
        count(index + 1);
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
/** Six questions for the pilot's age, just before the countdown. A second flight brings six others.
 * @param {string} age @param {{ signal: AbortSignal, back: () => void, done: () => void }} options */
export function beforeFlight(age, { signal, back, done }) {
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
  // After the six questions Pip offers the passport (passport-steps.js), once per device. Skip flies past both.
  askAll(box, sixFor(age, flights++), { last: 'Go on', done: () => passportSteps(box, age, { done: fly, again: () => { back(); location.hash = 'crew'; location.reload(); } }) });
  /** @type {HTMLElement | null} */ (box.querySelector('.quiz-question'))?.focus();
}

/** All 42 questions, one chapter of seven at a time. A finished chapter stays lit until the page closes. @type {Set<number>} */
const finished = new Set();
/** @param {HTMLElement} box @param {(text: string) => void} say */
export function allQuestions(box, say) {
  function chapters(focus = -1) {
    const list = make('div', 'quiz-chapters');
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
    box.replaceChildren(list);
    if (focus >= 0) /** @type {HTMLElement} */ (list.children[focus]).focus({ preventScroll: true });
  }
  chapters();
}
