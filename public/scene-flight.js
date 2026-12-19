// The same Nikolai Tesla flies on Mars and in the film. Here one choice advances
// one turn, so a pause to read or use a keyboard never costs a heart.
import { t } from './i18n.js';
import { CLASSIC_COURSE as COURSE } from './arcade-classics.js';

const PARTS = ['engine', 'cabin', 'nose'];
const VIEWS = ['0 100 120 74', '18 37 84 120', '25 0 70 53'];
const ORDERS = [[1, 2, 0], [2, 0, 1], [1, 0, 2], [2, 1, 0]];

/** @param {string} part */
const piece = part => '<use href="flight.svg#' + part + '"/>';
/** @param {string} box @param {string} art */
const picture = (box, art) => '<svg viewBox="' + box + '" fill="none" aria-hidden="true">' + art + '</svg>';

/** @param {string} cls @param {string} [art] */
function block(cls, art = '') {
  const box = document.createElement('div');
  box.className = cls;
  if (art) box.innerHTML = art; // Only the fixed SVG drawings below.
  return box;
}

/** @param {string} art @param {() => void} choose @param {AbortSignal} signal */
function button(art, choose, signal) {
  const key = document.createElement('button');
  key.type = 'button';
  key.innerHTML = art;
  key.addEventListener('click', choose, { signal });
  return key;
}

const hills = picture('0 0 520 80', `
  <path fill="#d47a76" d="M0 14 29 9 77 35 108 20 141 21 194 51 310 47 363 13 399 34 485 5 520 8V80H0Z"/>
  <path fill="#9d5066" d="M0 30 55 38 86 54 130 40 170 52 276 60 345 45 379 51 447 18 486 35 520 27V80H0Z"/>
  <path fill="#512f56" d="M0 40 70 56 91 47 172 65 295 57 381 64 469 42 503 53 520 52V80H0Z"/>
  <path stroke="#b65c67" stroke-linecap="round" stroke-width="4" d="M32 63h24m54 7h30m287-8h36m-60 8h13"/>
  <path fill="#171c3e" d="M177 80 192 63H328L343 80Z"/>
  <path stroke="#dda7a0" stroke-linecap="round" stroke-width="5" d="M188 63H332"/>
  <path stroke="#ffd060" stroke-width="4" d="M205 73h12m86 0h12"/>`);

const horizon = picture('0 0 320 60', `
  <ellipse cx="160" cy="-67" rx="188" ry="118" fill="#4981cc" stroke="#88dcee" stroke-width="6"/>
  <path fill="#73cbb1" d="M43 0 67 5 91 2 103 11 124 11 131 28 116 38 91 39 74 28 61 28ZM184 0 206 13 218 9 247 22 266 17 277 2 259 0Z"/>
  <path d="M51 11q12 4 25 6m5 1q43 10 101 7m18-6q38-2 66-12" stroke="#e1fbff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`);

const rock = picture('0 0 64 72', `
  <path fill="#d26875" d="M6 38 26 6 27 23 43 0 42 27 59 10 54 53 25 65Z"/>
  <path fill="#ffb356" d="M13 44 31 16 31 34 47 22 44 44Z"/>
  <path fill="#af5964" stroke="#ffce91" stroke-width="3" d="M7 39 20 28 43 29 55 47 47 63 26 69 11 61Z"/>
  <path fill="#793c59" d="M11 59 17 57 22 61 39 57 49 45 51 37 55 47 47 63 26 69Z"/>
  <g fill="#703959"><circle cx="23" cy="42" r="7"/><circle cx="39" cy="48" r="5"/><circle cx="26" cy="55" r="3"/></g>
  <path stroke="#ffbd80" stroke-linecap="round" stroke-width="2" d="M17 46q5 7 11 2m7 4q6 4 9-1"/>`);

const gap = picture('0 0 64 72', `
  <path fill="#6ef2dc" opacity=".15" d="M32 6 57 29V65L32 44 7 65V29Z"/>
  <path stroke="#9cfbea" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" d="M14 54 32 39 50 54 M14 33 32 18 50 33"/>`);

/**
 * @param {HTMLElement} host @param {'rocket'|'flight'} id @param {number} variant
 * @param {(actions: number[]) => void} done @param {AbortSignal} signal
 */
export function mountFlightGame(host, id, variant, done, signal) {
  if (signal.aborted) return;
  /** @type {number[]} */
  const moves = [];
  const build = id === 'rocket';
  const panel = block('sf-panel'), scene = block('sf-scene ' + (build ? 'sf-mars' : 'sf-orbit'));
  const prompt = block('sf-prompt'), controls = block('sf-controls'), count = block('sf-count');
  const message = block('sf-result');
  prompt.textContent = build ? t('Build the rocket from the bottom up.') : t('Choose a clear path to Earth.');
  count.dir = 'ltr';
  message.setAttribute('role', 'status');
  message.setAttribute('aria-atomic', 'true');
  panel.append(prompt, scene, message);
  scene.append(count);
  host.replaceChildren(panel);

  if (build) {
    const labels = [t('Engine'), t('Cabin'), t('Nose cone')];
    const rocket = block('sf-craft', picture('0 0 120 200', PARTS.map(piece).join('') + piece('pilot')));
    const parts = rocket.querySelectorAll('use');
    const order = ORDERS[variant % ORDERS.length];
    let stage = 0, retry = false;
    count.textContent = '0 / 3';
    scene.append(block('sf-hills', hills), rocket);
    panel.insertBefore(controls, message);
    const buttons = order.map(part => {
      const key = button(picture(VIEWS[part], piece(PARTS[part])), () => {
        if (part < stage) return;
        if (!retry || part === stage) moves.push(part);
        retry = part !== stage;
        if (part !== stage) {
          message.textContent = t('Try again') + ' · ' + labels[stage];
          buttons[order.indexOf(stage)].classList.add('sf-hint');
          return;
        }
        key.setAttribute('aria-disabled', 'true');
        key.classList.remove('sf-hint');
        parts[stage++].classList.add('sf-built');
        count.textContent = stage + ' / 3';
        message.textContent = stage === 3 ? t('Done') : t('Next') + ' · ' + labels[stage];
        if (stage === 3) {
          parts[3].classList.add('sf-built');
          done(moves);
        }
      }, signal);
      key.dataset.part = PARTS[part];
      key.dataset.tip = labels[part];
      key.append(labels[part]);
      return key;
    });
    controls.append(...buttons);
    return;
  }

  const hearts = block('sf-hearts');
  hearts.setAttribute('role', 'img');
  controls.dir = 'ltr';
  const craft = block('sf-craft', picture('0 0 120 200', ['jet', ...PARTS, 'pilot'].map(piece).join('')));
  const earth = block('sf-earth', horizon);
  scene.append(earth, hearts, controls, craft);
  let turn = 0, lives = 3;
  const landed = () => !lives || turn === COURSE.length;
  const clearLane = () => (COURSE[turn] + variant) % 3;
  const lanes = [0, 1, 2].map(lane => {
    const key = button('', () => {
      if (landed()) return;
      moves.push(lane);
      const hit = lane !== clearLane();
      if (hit) lives--;
      turn++;
      draw();
      if (landed()) {
        message.textContent = lives ? t('Pip lands safely!') : t('Pip takes over and lands safely!');
        if (controls.contains(document.activeElement)) {
          message.tabIndex = -1;
          message.focus({ preventScroll: true });
        }
        scene.classList.add('sf-landed');
        craft.style.left = '50%';
        done(moves);
      } else {
        scene.classList.toggle('sf-hit', hit);
        craft.style.left = ((lane + .5) * 100 / 3) + '%';
        message.textContent = (hit ? t('Meteor') : t('Clear path')) + ' · ' + t('Hearts') + ' ' + lives;
      }
    }, signal);
    key.dataset.lane = String(lane + 1);
    return key;
  });
  controls.append(...lanes);

  function draw() {
    count.textContent = turn + ' / ' + COURSE.length;
    hearts.textContent = '♥'.repeat(lives) + '♡'.repeat(3 - lives);
    hearts.setAttribute('aria-label', t('Hearts') + ' ' + lives);
    if (landed()) return;
    const safe = clearLane();
    lanes.forEach((lane, i) => {
      lane.dataset.route = i === safe ? 'clear' : 'meteor';
      lane.dataset.tip = i === safe ? t('Clear path') : t('Meteor');
      lane.setAttribute('aria-label', (i + 1) + ' · ' + lane.dataset.tip);
      lane.innerHTML = i === safe ? gap : rock;
      lane.append(String(i + 1));
    });
  }
  draw();
}
