// Pip's three questions from the Mars flight, and a one-heart round of Balanced Family.
// All choices belong to this round. They have no bearing on the player, age gates or Beep.
import { t } from './speak.js';
import { pipFace, sketch } from './scenes.js';
import { newRound, giveHeart, familyStatus } from './family-round.js';

/** @param {string} tag @param {string} cls @param {string} [words] */
function part(tag, cls, words) {
  const node = document.createElement(tag);
  node.className = cls;
  if (words) node.textContent = words;
  return node;
}

// The two guardians wear blue and plum. The child has a yellow cap.
const childFace = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#d2e7fa"/>
  <path d="M14 64a18 16 0 0 1 36 0" fill="#258767"/><circle cx="32" cy="35" r="15" fill="#f3bf90"/>
  <path d="M15 31a17 17 0 0 1 34 0Z" fill="#ffbf43"/><path d="M16 30h37" stroke="#9e5420" stroke-width="4" stroke-linecap="round"/>
  <g fill="#242343"><circle cx="26" cy="36" r="2"/><circle cx="38" cy="36" r="2"/></g>
  <path d="M28 42q4 4 8 0" fill="none" stroke="#242343" stroke-width="2" stroke-linecap="round"/></svg>`;
const pulse = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#d0f0ec"/>
  <path fill="#c93b66" d="M32 54C-12 26 19 2 32 19 45 2 76 26 32 54"/>
  <path d="M15 31h9l5-8 6 16 4-8h10" stroke="#fff9ee" fill="none" stroke-width="3" stroke-linejoin="round"/></svg>`;
const home = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#ffe9c9"/>
  <path fill="#7658a0" d="M14 28 32 13 50 28V53H14Z"/><path d="M9 29 32 10 55 29" stroke="#37365e" stroke-linecap="round" stroke-width="5" fill="none"/>
  <path fill="#ffddda" d="M32 47C12 34 26 22 32 32 38 22 52 34 32 47"/></svg>`;

/** @param {string} art */
function picture(art) {
  const icon = part('span', 'sq-picture');
  icon.dataset.figure = art;
  icon.setAttribute('aria-hidden', 'true');
  if (art === 'child') icon.innerHTML = childFace;
  else if (art === 'pulse') icon.innerHTML = pulse;
  else if (art === 'family') icon.innerHTML = home;
  else icon.innerHTML = art === 'pip' ? pipFace('', '#fff') : sketch(art);
  return icon;
}

/** @param {string} cls @param {string} label @param {string} art */
function choice(cls, label, art) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = cls;
  button.dataset.tip = label;
  button.append(picture(art), part('span', 'sq-label', label));
  return button;
}

/** @param {number} step @param {string} words */
function prompt(step, words) {
  const heading = part('h3', 'sq-question');
  const progress = part('span', 'sq-progress', (step + 1) + ' / 3');
  progress.dir = 'ltr';
  heading.tabIndex = -1;
  heading.append(progress, part('span', 'sq-words', words));
  return heading;
}

/** @typedef {'grown' | 'kids'} Audience */
// Grown-ups are asked about work and AI; kids about games and playing fair. A grown-up can open the kids' questions
// too. The answers are never kept: each reply is Pip's, and every choice is a fair one.
/** @param {number} variant @param {Audience} [audience] */
export function questions(variant, audience = 'grown') {
  const roles = {
    question: t('How should I help a child who loves rockets?'),
    replies: [
      [t('Choose their job'), 'human', t('Dreams change. Let the child choose.')],
      [t('Offer roles to try'), 'versus', t('Pilot or artist? Let’s try both!')],
      [t('Some of both'), 'family', t('I share one idea, then we try a few roles. The person playing gets to choose.')],
    ],
  };
  const work = {
    question: t('Will an AI like me take your job?'),
    replies: [
      [t('It will replace me'), 'beep', t('Some tasks will change. People still choose what matters, and new jobs grow too.')],
      [t('It can make my job better'), 'versus', t('That’s the plan: I do the dull parts, you do the human parts.')],
      [t('Some of both'), 'human', t('That may well happen. Some tasks go, others get better, and people still choose.')],
    ],
  };
  const fair = {
    question: t('What may Beep see before you guess?'),
    replies: [
      [t('The rules'), 'beep', t('We can both see the rules. That’s fair.')],
      [t('My drawing'), 'draw', t('A peek would give Beep a head start.')],
      [t('Some of both'), 'versus', t('The rules now, and your drawing after your guess. That’s fair.')],
    ],
  };
  const friend = {
    question: t('Your friend lost a game and feels sad. What do you do?'),
    replies: [
      [t('Play again together'), 'versus', t('Kind! Playing together matters more than winning.')],
      [t('Let them win next time'), 'cake', t('Sweet! Even better: play fair and cheer for them.')],
      [t('Some of both'), 'family', t('Lovely! Play again, play fair, and cheer for each other.')],
    ],
  };
  const dream = {
    question: t('And you? What do you dream of?'),
    replies: [[t('Peace'), 'earth'], [t('Family'), 'family'], [t('Health'), 'pulse']],
  };
  const [first, second] = audience === 'kids' ? [fair, friend] : [work, roles];
  // The middle answer stays last: it only makes sense after the other two.
  if (variant % 2) for (const { replies } of [first, second]) replies.unshift(...replies.splice(1, 1));
  return variant % 2 ? [second, first, dream] : [first, second, dream];
}

/** @param {HTMLElement} panel @param {number} variant @param {() => void} done @param {AbortSignal} signal */
function askPip(panel, variant, done, signal, audience = /** @type {Audience} */ ('grown')) {
  const steps = questions(variant, audience);
  // Who the questions are for. Switching starts the three questions again; nothing is kept.
  const forWhom = part('div', 'sq-audience');
  forWhom.setAttribute('role', 'group');
  forWhom.setAttribute('aria-label', t('Questions for'));
  for (const [value, label] of /** @type {[Audience, string][]} */ ([['grown', t('Grown-ups')], ['kids', t('Kids')]])) {
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'sq-for';
    pick.textContent = label;
    pick.dataset.tip = value === 'kids' ? t('The questions kids get: about games and playing fair.') : t('The questions grown-ups get: about work and AI.');
    pick.setAttribute('aria-pressed', String(value === audience));
    pick.addEventListener('click', () => { if (value !== audience) askPip(panel, variant, done, signal, value); }, { signal });
    forWhom.append(pick);
  }
  /** @param {number} index */
  function show(index) {
    const { question, replies } = steps[index];
    const last = index === steps.length - 1;
    const heading = prompt(index, question);
    const answers = part('div', 'sq-choices');
    const words = part('p', 'sq-message');
    const chat = part('div', 'sq-chat');
    chat.append(picture('pip'), words);
    chat.tabIndex = -1;
    words.textContent = last ? t('Pip shares his dream first: a world at peace, families together, and a healthy life for everyone.') : question;
    // The last question has its own introduction. The other questions sit beside Pip.
    if (!last) { heading.querySelector('.sq-words')?.classList.add('sr-only'); words.setAttribute('aria-hidden', 'true'); }
    for (const [label, art, answer] of replies) {
      const pick = choice('sq-answer', label, art);
      pick.addEventListener('click', () => {
        if (answers.hidden) return;
        answers.hidden = true;
        const chosen = part('p', 'sq-picked');
        chosen.append(picture(art), part('span', 'sq-label', label));
        words.removeAttribute('aria-hidden');
        words.replaceChildren(part('strong', 'sq-speaker', t('Pip says')), answer || t('Thank you'));
        if (!last) {
          const next = document.createElement('button');
          next.type = 'button';
          next.className = 'sq-next';
          next.textContent = next.dataset.tip = t('Next');
          next.addEventListener('click', () => show(index + 1), { signal, once: true });
          panel.append(next);
        }
        chat.before(chosen);
        chat.focus({ preventScroll: true });
        if (last) done();
      }, { signal });
      answers.append(pick);
    }
    panel.replaceChildren(...(index ? [] : [forWhom]), heading, chat, answers);
    if (index) heading.focus({ preventScroll: true });
  }
  show(0);
}

/** @param {HTMLElement} panel @param {number} variant @param {() => void} done @param {AbortSignal} signal */
function balanceHearts(panel, variant, done, signal) {
  const goal = part('p', 'sq-goal', t('Give and receive one heart each.'));
  const choose = part('div', 'sq-choices');
  const guardians = [t('Guardian') + ' 1', t('Guardian') + ' 2'];
  const pair = part('div', 'sq-guardians');
  guardians.forEach((name, i) => {
    const guardian = part('div', 'sq-guardian');
    guardian.append(picture('human'), part('span', '', name));
    pair.append(guardian, part('span', 'sq-plus', i ? '+ ?' : '+'));
  });
  const child = choice('sq-companion', t('Child'), 'child');
  const pet = choice('sq-companion', t('Pet'), 'dog');
  choose.append(child, pet);
  panel.append(goal, pair, choose);
  child.addEventListener('click', () => begin('child'), { signal });
  pet.addEventListener('click', () => begin('pet'), { signal });

  /** @param {'child'|'pet'} companion */
  function begin(companion) {
    let round = newRound(companion);
    const labels = [...guardians, companion === 'child' ? t('Child') : t('Pet')];
    const log = part('ol', 'sq-gifts');
    const notice = part('p', 'sq-notice');
    notice.setAttribute('role', 'status');
    /** @param {number} from */
    function turn(from) {
      const heading = prompt(round.hearts.length, t('Who gets a heart from {name}?', { name: labels[from] }));
      const seats = part('div', 'sq-choices sq-seats');
      const { received } = familyStatus(round);
      labels.forEach((name, to) => {
        const art = to === 2 ? (companion === 'child' ? 'child' : 'dog') : 'human';
        const seat = choice('sq-seat', name, art);
        if (received[to]) seat.classList.add('received');
        seat.dataset.seat = String(to);
        seat.disabled = from === to;
        if (seat.disabled) seat.setAttribute('aria-disabled', 'true');
        seat.addEventListener('click', () => {
          if (received[to]) {
            notice.textContent = t('Already received a heart. Try another friend.');
            return;
          }
          round = giveHeart(round, from, to);
          const gift = part('li', 'sq-gift');
          const arrow = document.dir === 'rtl' ? '♥ ←' : '♥ →';
          gift.append(part('span', '', labels[from]), part('span', 'sq-heart', arrow), part('span', '', name));
          log.append(gift);
          if (familyStatus(round).balanced) {
            const ending = part('h3', 'sq-goal sq-balanced', t('Everyone gave and received a heart.'));
            ending.tabIndex = -1;
            panel.replaceChildren(ending, log);
            ending.focus({ preventScroll: true });
            done();
            return;
          }
          // The third seat gives next, leaving a path to equality after either first choice.
          turn(round.hearts.length === 1 ? 3 - from - to : round.hearts[0].to);
        }, { signal });
        seats.append(seat);
      });
      notice.textContent = goal.textContent;
      panel.replaceChildren(heading, seats, notice, log);
      heading.focus({ preventScroll: true });
    }
    turn(variant % 2);
  }
}

/**
 * @param {HTMLElement} host @param {'ai'|'family'} id @param {number} variant
 * @param {(mistakes: number) => void} done @param {AbortSignal} signal
 */
export function mountQuiz(host, id, variant, done, signal) {
  if (signal.aborted) return;
  const panel = part('div', 'scene-quiz');
  host.replaceChildren(panel);
  signal.addEventListener('abort', () => panel.remove(), { once: true });
  // Both quizzes award full credit for finishing, whatever the choices or retries.
  const complete = () => done(0);
  if (id === 'ai') askPip(panel, variant, complete, signal);
  else balanceHearts(panel, variant, complete, signal);
}
