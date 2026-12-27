import { COMPANIONS, ROUNDS, answers, balance, doWish, giveHeart, newRound, wishesFor } from './family-balance.js';

const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const button = (/** @type {string} */ id) => /** @type {HTMLButtonElement} */ (byId(id));
const board = byId('family-board'), swing = /** @type {HTMLElement} */ (board.querySelector('.swing'));
const member = (/** @type {number} */ seat) => /** @type {HTMLElement} */ (board.querySelector(['.member.sun', '.member.moon', '.member.little'][seat]));
const tag = (/** @type {number} */ seat) => /** @type {HTMLElement} */ (board.querySelector(['.tag.sun', '.tag.moon', '.tag.little'][seat]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
/** @type {Record<import('./family-balance.js').Kind, [string, string]>} */
const WISHES = {
  car: ['🚗', 'Help me fix the car'], dinner: ['🍲', 'Help me cook dinner'],
  walk: ['🌳', 'Take a walk with me'], tidy: ['🧹', 'Help me tidy up'],
  story: ['📖', 'Read me a story'], play: ['🎲', 'Play with me'],
  ball: ['🎾', 'Bring me the ball'], paw: ['🐾', 'Give me your paw'],
  throw: ['🎾', 'Throw the ball for me'], ears: ['🐶', 'Scratch my ears'],
  charge: ['🔋', 'Charge my battery'], teach: ['🧩', 'Show me how'],
  carry: ['📦', 'Carry this for me'], check: ['🔍', 'Check my sums'],
  ask: ['✋', 'Ask me before you decide'], explain: ['💡', 'Explain your answer'],
  back: ['❤️', 'A heart back'],
};
const heart = '<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#red-heart"/></svg>';

let round = newRound();
/** Every round before this one, so that Undo also takes back a new start or another group. @type {{ round: typeof round, note: string }[]} */
let before = [];
let note = '';
/** What the player has picked. @type {{ from: number, to: number, wish: number }} */
const pick = { from: 0, to: 2, wish: 0 };
const names = () => round.companion === 'machine' ? ['Person', 'AI', 'Robot'] : ['Dad', 'Mom', round.companion === 'pet' ? 'Pet' : 'Child'];
/** The group after this one: child, pet, machine, and round again. */
const nextGroup = () => COMPANIONS[(COMPANIONS.indexOf(round.companion) + 1) % COMPANIONS.length];
const GROUPS = { child: 'New child group', pet: 'New pet group', machine: 'New machine group' };

/** A row of buttons that the arrow keys walk through. @param {string} id @param {(place: number) => void} choose */
function choices(id, choose) {
  const row = [0, 1, 2].map((place) => {
    const one = document.createElement('button');
    one.type = 'button';
    one.addEventListener('click', () => { choose(place); showPick(); });
    byId(id).append(one);
    return one;
  });
  byId(id).addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const open = row.filter((one) => !one.disabled), at = open.indexOf(/** @type {HTMLButtonElement} */ (event.target));
    const target = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: open.length - 1 }[event.key];
    if (at < 0 || target === undefined) return;
    event.preventDefault();
    open[(target + open.length) % open.length].focus();
  });
  return row;
}
/** Choosing the other seat turns the gift around, so nobody ever gives to themselves. @param {'from' | 'to'} end @param {number} seat */
function choose(end, seat) {
  const other = end === 'from' ? 'to' : 'from';
  if (pick[other] === seat) pick[other] = pick[end];
  pick[end] = seat;
  // A seat with no heart cannot give: another one that has a heart gives instead.
  if (!round.hearts[pick.from]) pick.from = [0, 1, 2].find((one) => one !== pick.to && round.hearts[one]) ?? pick.from;
  pick.wish = 0;
}
const giving = choices('giver', (seat) => choose('from', seat)), getting = choices('receiver', (seat) => choose('to', seat));
const wishing = choices('wish', (place) => { pick.wish = place; });
[giving, getting].forEach((row) => row.forEach((one, seat) => { one.dataset.seat = String(seat); }));

function showPick() {
  const label = names(), over = balance(round).balanced;
  giving.forEach((one, seat) => {
    one.textContent = getting[seat].textContent = label[seat];
    // The only heart in the family can only come from the seat that holds it.
    one.disabled = over || !round.hearts[seat];
    getting[seat].disabled = over || !round.hearts.some((count, other) => count && other !== seat);
    one.setAttribute('aria-pressed', String(!over && seat === pick.from));
    getting[seat].setAttribute('aria-pressed', String(!over && seat === pick.to));
  });
  // A heart that was asked back is the answer to a wish, so it carries no new one.
  const back = answers(round, pick.from, pick.to) >= 0;
  wishesFor(round.companion, pick.from, pick.to).forEach((kind, place) => {
    const icon = document.createElement('i'), words = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    [icon.textContent, words.textContent] = WISHES[kind];
    wishing[place].replaceChildren(icon, words);
    wishing[place].disabled = over || back;
    wishing[place].setAttribute('aria-pressed', String(!over && !back && place === pick.wish));
  });
}

/** @type {Animation | null} */
let flying = null;
const stop = () => { flying?.cancel(); flying = null; };
reduce.addEventListener('change', stop);
/** A heart flies in an arc from one seat to the other. @param {number} from @param {number} to */
function passHeart(from, to) {
  stop();
  if (reduce.matches || document.body.classList.contains('vn-larger') || !swing.animate) return;
  const box = swing.getBoundingClientRect();
  const [a, b] = [from, to].map((seat) => {
    const at = member(seat).getBoundingClientRect();
    return { x: at.x - box.x + at.width / 2, y: at.y - box.y + at.height / 2 };
  });
  const gift = document.createElement('div');
  gift.className = 'passing';
  gift.innerHTML = heart;
  swing.append(gift);
  const frames = Array.from({ length: 21 }, (_, i) => {
    const way = i / 20, lift = Math.sin(Math.PI * way);
    return { transform: `translate(${a.x + (b.x - a.x) * way}px, ${a.y + (b.y - a.y) * way - 45 * lift}px) translate(-50%, -50%) scale(${.7 + .6 * lift})`,
      opacity: Math.min(1, i / 3, (20 - i) / 3) };
  });
  flying = gift.animate(frames, { duration: 700, easing: 'ease-in-out' });
  flying.onfinish = flying.oncancel = () => gift.remove();
}

function showRound() {
  const label = names(), { lean, balanced, next } = balance(round), pet = round.companion === 'pet';
  board.classList.toggle('has-pet', pet);
  board.classList.toggle('has-machine', round.companion === 'machine');
  board.classList.toggle('balanced', balanced);
  // More hearts are heavier: that end goes down, and the little one slides towards it.
  swing.style.setProperty('--tilt', Math.max(-9, Math.min(9, lean * -3)) + 'deg');
  swing.style.setProperty('--slide', 50 - Math.max(-22, Math.min(22, lean * 7.5)) + '%');
  byId('lean').textContent = lean ? `The seesaw leans to ${label[lean > 0 ? 0 : 1]}.` : 'The seesaw is level.';
  label.forEach((name, seat) => {
    const count = round.hearts[seat], wishes = round.wishes.filter((wish) => wish.to === seat);
    /** @type {HTMLElement} */ (tag(seat).querySelector('h2')).textContent = name;
    const held = /** @type {HTMLElement} */ (tag(seat).querySelector('p'));
    held.innerHTML = heart.repeat(count);
    held.setAttribute('aria-label', `Hearts: ${count}`);
    const bubble = /** @type {HTMLButtonElement} */ (member(seat).querySelector('.bubble'));
    bubble.disabled = !count;
    bubble.hidden = !wishes.length;
    bubble.textContent = wishes.length ? WISHES[wishes[0].kind][0] + (wishes.length > 1 ? ' +' + (wishes.length - 1) : '') : '';
  });

  byId('wishes').replaceChildren(...round.wishes.map((wish, place) => {
    const line = document.createElement('li'), icon = document.createElement('i'), words = document.createElement('span');
    const who = document.createElement('small'), done = document.createElement('button');
    icon.textContent = WISHES[wish.kind][0];
    icon.setAttribute('aria-hidden', 'true');
    words.id = 'wish-' + place;
    who.dir = 'ltr';
    who.append(...[label[wish.from], '→', label[wish.to]].map((part) => Object.assign(document.createElement('b'), { textContent: part })));
    words.append(who, WISHES[wish.kind][1]);
    done.type = 'button';
    done.id = 'done-' + place;
    done.disabled = !round.hearts[wish.to];
    done.textContent = done.disabled ? 'Needs a heart first' : 'Done';
    done.setAttribute('aria-labelledby', `${done.id} ${words.id}`);
    done.addEventListener('click', () => finish(place));
    line.append(icon, words, done);
    return line;
  }));
  if (!round.wishes.length) byId('wishes').innerHTML = '<li><span>No wishes are waiting.</span></li>';

  const stuck = round.wishes.find((wish) => !round.hearts[wish.to]);
  byId('turn-title').textContent = balanced ? 'In perfect balance!' : `Round ${round.level + 1}`;
  byId('turn-note').textContent = balanced ? 'The seesaw is level, everyone has a heart and every wish is done.'
    : note || (stuck ? `${label[stuck.to]} has a wish to do but no heart. Who can give one?` : 'Make the seesaw level. Everyone needs a heart.');
  button('give-heart').hidden = balanced;
  button('next-round').hidden = !balanced;
  button('undo-heart').disabled = !before.length;
  button('switch-group').textContent = GROUPS[nextGroup()];

  // Pip picks a pair to begin with. The player can always choose another.
  if (next && 'from' in next) Object.assign(pick, next);
  else if (!round.hearts[pick.from]) pick.from = [0, 1, 2].find((seat) => seat !== pick.to && round.hearts[seat]) ?? pick.to;
  if (pick.from === pick.to) pick.to = pick.from === 2 ? 0 : 2;
  pick.wish = round.moves % 2;
  showPick();
}

/** @param {typeof round} after @param {string} [words] */
function turn(after, words = '') {
  before.push({ round, note });
  round = after;
  note = words;
  showRound();
  // Balanced by a heart or, mostly, by the last wish: a stamp for the passport, if there is one (passport-menu.js).
  if (balance(round).balanced) document.dispatchEvent(new CustomEvent('pip-played', { detail: 'family' }));
}
/** When a child was left with a wish and no heart, that comes before anything else Pip says. @param {typeof round} after @param {string} words */
const orStuck = (after, words) => after.wishes.some((wish) => wish.to === 2 && !after.hearts[2]) ? '' : words;

button('give-heart').addEventListener('click', () => {
  const { from, to } = pick, label = names(), back = answers(round, from, to) >= 0;
  const kind = wishesFor(round.companion, from, to)[pick.wish], after = giveHeart(round, from, to, kind);
  passHeart(from, to);
  turn(after, orStuck(after, back ? `${label[from]} gave ${label[to]} a heart back.` : `${label[from]} gave ${label[to]} a heart. ${WISHES[kind].join(' ')}`));
  if (balance(round).balanced) button('next-round').focus({ preventScroll: true });
});
/** @param {number} place */
function finish(place) {
  const wish = round.wishes[place], label = names(), after = doWish(round, place);
  if (wish.kind === 'back') passHeart(wish.to, wish.from);
  turn(after, orStuck(after, wish.kind === 'back' ? `${label[wish.to]} gave ${label[wish.from]} a heart back.` : `Thank you, ${label[wish.to]}!`));
  // The button that was pressed is gone: go to the next wish that can be done, or on.
  const next = byId('wishes').querySelector('button:enabled') || button(balance(round).balanced ? 'next-round' : 'give-heart');
  /** @type {HTMLElement} */ (next).focus({ preventScroll: true });
}
// The thought beside a seat is a shortcut for eyes and fingers. The list below says the same to everyone.
[0, 1, 2].forEach((seat) => member(seat).querySelector('.bubble')?.addEventListener('click', () => {
  finish(round.wishes.findIndex((wish) => wish.to === seat));
}));
button('next-round').addEventListener('click', () => {
  stop();
  turn(newRound(round.companion, (round.level + 1) % ROUNDS));
  button('give-heart').focus({ preventScroll: true });
});
button('undo-heart').addEventListener('click', () => {
  stop();
  const last = before.pop();
  if (last) ({ round, note } = last);
  showRound();
  if (!before.length) button('give-heart').focus({ preventScroll: true });
});
button('start-again').addEventListener('click', () => { stop(); turn(newRound(round.companion, round.level)); });
button('switch-group').addEventListener('click', () => { stop(); turn(newRound(nextGroup(), round.level)); });
// Nothing stays for the next family on this device.
addEventListener('pagehide', () => {
  stop();
  before = [];
  note = '';
  round = newRound();
  showRound();
});
byId('family-play').hidden = false;
showRound();
