import { newRound, familyStatus, giveHeart, undoHeart } from './family-round.js';

const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const button = (/** @type {string} */ id) => /** @type {HTMLButtonElement} */ (byId(id));
const board = byId('family-board'), members = [...board.querySelectorAll('.member')];
const path = /** @type {SVGPathElement} */ (board.querySelector('#heart-path'));
const arrow = /** @type {SVGPathElement} */ (board.querySelector('#heart-arrow'));
const log = /** @type {HTMLDetailsElement} */ (byId('heart-log'));
// The fixed music and navigation bar leaves little room for an expanded guide on phones.
for (const panel of document.querySelectorAll('.family-log details')) {
  panel.addEventListener('toggle', () => {
    if (panel.hasAttribute('open')) panel.scrollIntoView({ block: 'nearest' });
  });
}
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const seats = [[74, 208], [326, 208], [200, 49]];
// Each arc is identified by the seat opposite it, so it is the same in either direction.
const bends = [[359, 55], [41, 55], [200, 151]];
let round = newRound();
let pair = familyStatus(round).next;
const roles = () => ['Guardian 1', 'Guardian 2', round.companion === 'pet' ? 'Pet' : 'Child'];

/** Both ends are editable. Choosing the other seat reverses the direction without ever making a self-gift.
 * @param {string} id @param {'from' | 'to'} end */
function choices(id, end) {
  return seats.map((_, i) => {
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.dataset.seat = String(i);
    pick.addEventListener('click', () => {
      const other = end === 'from' ? 'to' : 'from';
      if (pair[other] === i) pair[other] = pair[end];
      pair[end] = i;
      showPair();
    });
    pick.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const row = end === 'from' ? giving : getting;
      let target;
      switch (event.key) {
        case 'ArrowLeft': target = (i + row.length - 1) % row.length; break;
        case 'ArrowRight': target = (i + 1) % row.length; break;
        case 'Home': target = 0; break;
        case 'End': target = row.length - 1; break;
        default: return;
      }
      event.preventDefault();
      row[target].focus();
    });
    byId(id).append(pick);
    return pick;
  });
}
const giving = choices('giver', 'from'), getting = choices('receiver', 'to');

function showPair() {
  const { from, to } = pair, names = roles();
  names.forEach((label, i) => {
    giving[i].textContent = getting[i].textContent = label;
    giving[i].setAttribute('aria-pressed', String(i === from));
    getting[i].setAttribute('aria-pressed', String(i === to));
  });
  const control = bends[3 - from - to];
  path.setAttribute('d', `M${seats[from]} Q${control} ${seats[to]}`);
  const halfway = path.getTotalLength() / 2;
  const a = path.getPointAtLength(halfway), b = path.getPointAtLength(halfway + 1);
  arrow.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI})`);
  button('give-heart').setAttribute('aria-label', `Give a heart from ${names[from]} to ${names[to]}`);
}

/** @type {Animation | null} */
let flying = null;
const stop = () => { flying?.cancel(); flying = null; };
reduce.addEventListener('change', stop);
addEventListener('hashchange', stop);
function passHeart() {
  stop();
  if (reduce.matches || document.body.classList.contains('vn-larger') || !board.animate) return;
  const heart = /** @type {SVGSVGElement} */ (button('give-heart').querySelector('svg')?.cloneNode(true));
  heart.classList.add('passing');
  board.append(heart);
  const sx = board.clientWidth / 400, sy = board.clientHeight / 320;
  const distance = path.getTotalLength();
  const frames = Array.from({ length: 21 }, (_, i) => {
    const progress = i / 20, p = path.getPointAtLength(distance * progress);
    return { transform: `translate(${p.x * sx}px, ${p.y * sy}px) translate(-50%, -50%) scale(${.55 + .7 * Math.sin(Math.PI * progress)})`,
      opacity: Math.min(1, i / 3, (20 - i) / 3) };
  });
  flying = heart.animate(frames, { duration: 600, easing: 'ease-in-out' });
  flying.onfinish = flying.oncancel = () => heart.remove();
}

/** @param {(typeof round.hearts)[number]} heart */
function giftLine({ from, to }) {
  const names = roles();
  return `${names[from]} → ${names[to]}`;
}

function showRound() {
  const { given, received, balanced, next } = familyStatus(round);
  pair = next;
  const names = roles(), pet = round.companion === 'pet';
  board.classList.toggle('has-pet', pet);
  board.classList.toggle('balanced', balanced);
  byId('companion').textContent = pet ? 'a pet' : 'a child';
  button('switch-group').textContent = pet ? 'New child group' : 'New pet group';
  members.forEach((seat, i) => {
    const counts = seat.querySelectorAll('b');
    counts[0].textContent = String(given[i]);
    counts[1].textContent = String(received[i]);
    /** @type {HTMLElement} */ (seat.querySelector('h2')).textContent = names[i];
  });
  const last = round.hearts.at(-1), total = round.hearts.length;
  button('undo-heart').disabled = button('clear-round').disabled = !last;
  byId('heart-count').textContent = String(total);
  byId('last-gift').textContent = last ? giftLine(last) : '';
  const lines = [...round.hearts].reverse().map(heart => {
    const li = document.createElement('li');
    li.textContent = giftLine(heart);
    return li;
  });
  byId('entries').replaceChildren(...lines);
  byId('entries').tabIndex = total > 5 ? 0 : -1;
  if (!last) log.open = false;

  byId('turn-title').textContent = balanced ? 'A circle of hearts!' : 'Share a heart';
  const hints = ['A song counts.', 'A wave counts.', 'A smile counts.'];
  const little = pet ? 'pet' : 'child';
  const hint = pet && next.from === 2 ? 'A tail wag counts!' : hints[total % hints.length];
  byId('turn-note').textContent = balanced
    ? `Everyone gave and received ${given[0] === 1 ? 'one heart' : given[0] + ' hearts'}. Thank you!`
    : last ? `${last.from === 2 ? 'The ' + little : names[last.from]} gave ${last.to === 2 ? 'the ' + little : names[last.to]} a heart. ${hint}`
    : 'Who was kind? Pick a pair or try mine.';
  showPair();
}

button('give-heart').addEventListener('click', () => {
  passHeart();
  round = giveHeart(round, pair.from, pair.to);
  showRound();
});
button('undo-heart').addEventListener('click', () => {
  stop();
  round = undoHeart(round);
  showRound();
  if (!round.hearts.length) button('give-heart').focus({ preventScroll: true });
});

function clear(companion = round.companion) {
  stop();
  round = newRound(companion);
  showRound();
}
// A small hand can hit New group instead of the board. Only a deliberate
// second choice clears a nonempty log. Leaving always clears it immediately.
const reset = /** @type {HTMLDialogElement} */ (byId('new-circle'));
const other = () => round.companion === 'pet' ? 'child' : 'pet';
function askForNewRound(changeGroup = false) {
  if (!round.hearts.length) { if (changeGroup) clear(other()); return; }
  byId('fresh-question').textContent = changeGroup ? 'Start a new group?' : 'Clear the heart log?';
  byId('fresh-note').textContent = changeGroup ? 'Changing groups clears this heart log.' :
    'This round will go away. You can keep playing instead.';
  button('fresh-round').textContent = changeGroup ? button('switch-group').textContent : 'Clear log';
  button('fresh-round').onclick = () => {
    reset.close();
    clear(changeGroup ? other() : round.companion);
    button(changeGroup ? 'switch-group' : 'give-heart').focus();
  };
  reset.showModal();
}
button('keep-round').addEventListener('click', () => reset.close());
button('clear-round').addEventListener('click', () => askForNewRound());
button('switch-group').addEventListener('click', () => askForNewRound(true));
addEventListener('pagehide', () => {
  if (reset.open) reset.close();
  clear('child');
});
button('switch-group').hidden = false;
byId('family-play').hidden = false;
showRound();
