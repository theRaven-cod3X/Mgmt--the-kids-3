// One toy for each screen of the landing tour. A toy fills its box, speaks through Pip and may return a function that
// moves it on while its screen is in view. Everything is pretend: nothing is kept or sent.
import { puppyHead, sitter, pip } from './film-art.js';
import { allQuestions } from './alignment.js';
import { familyStatus, giveHeart, newRound, undoHeart } from './family-round.js';
import { GAME_PICTURES } from './navigation.js';
import { ANIMAL_ART } from './passport-badges.js';
import { GAMES, startGame } from './tour-games.js';
import { burst, cheer, heart, HEART, hull, isLoud, make, middle, nextLife, SCALE, squares, tone, tools } from './tour-kit.js';

/** @typedef {{ age: string, young: boolean, gentle: boolean, still: boolean, scores: string, say: (text: string) => void, play: (key: string) => void }} Around */
/** @typedef {(box: HTMLElement, around: Around) => void | ((seconds: number) => void)} Toy */

export const picture = (/** @type {string} */ name) => `<svg class="tour-icon" viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${GAME_PICTURES[name]}</g></svg>`;
/** @param {string} selector @param {Element} box */
const find = (selector, box) => /** @type {HTMLElement} */ (box.querySelector(selector));
/** @param {string} selector @param {Element} box */
const all = (selector, box) => /** @type {HTMLElement[]} */ ([...box.querySelectorAll(selector)]);
const pressed = (/** @type {Element} */ el, /** @type {boolean} */ on) => el.setAttribute('aria-pressed', String(on));

/** @param {HTMLElement} box @param {number} width @param {number} height @param {string} label */
export function canvasIn(box, width, height, label) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height, tabIndex: 0 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  box.replaceChildren(canvas);
  return canvas;
}
/** Taps and the space bar both reach the game. @param {HTMLCanvasElement} canvas @param {() => import('./tour-games.js').Play | null} now */
export function controls(canvas, now) {
  const { width, height } = canvas;
  canvas.addEventListener('pointerdown', (event) => {
    const at = canvas.getBoundingClientRect();
    now()?.tap((event.clientX - at.x) / at.width * width, (event.clientY - at.y) / at.height * height);
  });
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    const game = now();
    if (game) game.tap(...(game.aim?.() ?? /** @type {[number, number]} */ ([width / 2, height / 2])));
  });
}

/** @type {Toy} */
function life(box, { say, still, young, scores }) {
  const size = 10, width = box.clientWidth > 480 ? 48 : 30;
  const height = Math.max(14, Math.round(width * box.clientHeight / box.clientWidth));
  const canvas = canvasIn(box, width * size, height * size, 'Draw squares and watch them live, move and grow.');
  const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  let cells = new Uint8Array(width * height), ages = new Uint8Array(width * height);
  let steps = 0, running = !still, settled = false, wait = 0, drawing = false;
  /** @type {string[]} */
  let seen = [];
  /** @type {[number, number] | null} */
  let last = null;
  const index = (/** @type {number} */ x, /** @type {number} */ y) => (y + height) % height * width + (x + width) % width;
  const wake = () => { settled = false; seen = []; };
  function put(/** @type {number} */ x, /** @type {number} */ y, /** @type {string[]} */ rows) {
    rows.forEach((row, j) => [...row].forEach((letter, i) => { if (letter === '#') cells[index(x + i, y + j)] = 1; }));
  }
  function paint() {
    cells.forEach((alive, i) => {
      pen.fillStyle = '#0B1433';
      pen.fillRect(i % width * size, Math.floor(i / width) * size, size, size);
      pen.fillStyle = !alive ? '#16255A' : ages[i] < 3 ? '#FFCC73' : ages[i] < 20 ? '#79E8BE' : '#5FA8FF';
      pen.fillRect(i % width * size + 1, Math.floor(i / width) * size + 1, size - 2, size - 2);
    });
  }
  function fresh() {
    cells.fill(0);
    steps = 0;
    wake();
    put(width / 2 - 2 | 0, height / 2 - 1 | 0, ['.##', '##.', '.#.']);
    put(3, 3, ['.#.', '..#', '###']);
    put(width - 8, height - 7, ['.#.', '#..', '###']);
    paint();
    rank();
  }
  function step() {
    const next = nextLife(cells, width);
    ages = ages.map((age, i) => next[i] && cells[i] ? Math.min(99, age + 1) : 0);
    cells = next;
    paint();
    if (settled) return;
    steps++;
    const key = cells.join('');
    if (seen.includes(key)) { settled = true; say('Your world settled. Draw to wake it up.'); }
    seen = [...seen.slice(-7), key];
    rank();
  }
  function mark(/** @type {PointerEvent} */ event) {
    const at = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - at.x) / at.width * width), y = Math.floor((event.clientY - at.y) / at.height * height);
    const [a, b] = last || [x, y], far = Math.max(Math.abs(x - a), Math.abs(y - b), 1);
    for (let i = 0; i <= far; i++) {
      const cell = index(Math.round(a + (x - a) * i / far), Math.round(b + (y - b) * i / far));
      cells[cell] = 1;
      ages[cell] = 0;
    }
    last = [x, y];
    wake();
    paint();
  }
  function glider() {
    put(Math.floor(Math.random() * width), Math.floor(Math.random() * height), Math.random() < .5 ? ['.#.', '..#', '###'] : ['.#.', '#..', '###']);
    wake();
    paint();
    tone(523);
    say('A glider! It walks across the board until it meets somebody.');
  }
  canvas.addEventListener('pointerdown', (event) => { drawing = true; last = null; canvas.setPointerCapture(event.pointerId); mark(event); tone(SCALE[event.clientX % 9 | 0], .12); });
  canvas.addEventListener('pointermove', (event) => { if (drawing) mark(event); });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { drawing = false; });
  canvas.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); glider(); } });
  const row = tools([['Drop a glider', glider], [running ? 'Pause' : 'Play', (button) => { running = !running; button.textContent = running ? 'Pause' : 'Play'; }], ['Start again', fresh]]);
  // The banner under the game: this world beside two famous patterns, whose long lives on an endless board are known.
  // The bars grow by powers of ten, so a young world is seen too. Grown-ups can go on to the real leaderboard.
  const banner = make(young ? 'div' : 'a', 'tour-banner');
  if (banner instanceof HTMLAnchorElement) banner.href = scores;
  const head = make('header');
  head.append(make('b', '', young ? 'Your world' : 'Leaderboard'), make('small', '', 'Famous patterns, steps alive'));
  banner.append(head);
  const race = (/** @type {string} */ name, /** @type {string} */ colour) => {
    const line = make('div', 'tour-race'), bar = make('i'), count = make('b');
    line.append(make('b', '', name), bar, count);
    bar.style.setProperty('--c', colour);
    banner.append(line);
    return (/** @type {number} */ value) => { count.textContent = String(value); bar.style.setProperty('--w', Math.min(100, Math.log10(value + 1) * 26) + '%'); };
  };
  race('Acorn', '#79E8BE')(5206);
  race('R-pentomino', '#5FA8FF')(1103);
  const mine = race('You', '#FFCC73');
  function rank() { mine(steps); }
  box.after(row, banner);
  fresh();
  return (seconds) => { wait += seconds; if (running && !drawing && wait > .11) { wait = 0; step(); } };
}

/** @type {Toy} */
function games(box, { say, still, gentle, play }) {
  const canvas = canvasIn(box, 160, Math.round(160 * box.clientHeight / box.clientWidth), 'The game. Tap or press Space to play.');
  /** @type {import('./tour-games.js').Play | null} */
  let game = null;
  let chosen = 'flappy', awake = !still;
  controls(canvas, () => { awake = true; return game; });
  const shelf = make('div', 'tour-shelf'), full = make('button', 'tour-btn go wide', 'Play full game');
  function pick(/** @type {string} */ key) {
    chosen = key;
    awake = !still;
    game = startGame(canvas, key, { gentle });
    game.step(0);
    for (const button of all('button', shelf)) pressed(button, button.dataset.game === key);
  }
  for (const [key, { name, hint }] of Object.entries(GAMES)) {
    if (key === 'beat') continue;
    const button = make('button');
    button.dataset.game = key;
    button.innerHTML = picture(key);
    button.append(make('span', '', name));
    button.addEventListener('click', () => { pick(key); tone(440, .12); say(hint); });
    shelf.append(button);
  }
  full.addEventListener('click', () => play(chosen));
  box.after(shelf, full);
  pick(chosen);
  return (seconds) => { if (awake) game?.step(seconds); };
}

/** @type {Toy} */
function beat(box, { say }) {
  // Three songs of twelve notes. Somebody joins the dance after each one.
  const songs = [[0, 1, 2, 1, 3, 3, 2, 0, 1, 2, 3, 0], [0, 0, 2, 2, 3, 3, 2, 1, 1, 2, 1, 0], [3, 2, 1, 0, 1, 2, 3, 3, 2, 1, 2, 0]];
  let song = 0, tune = songs[0];
  const notes = [262, 330, 392, 523], colours = ['#FFCC73', '#FF9DB4', '#7FE9D8', '#C9B8FF'];
  let at = 0;
  box.innerHTML = `<div class="tour-dancer"><svg viewBox="-66 -52 150 104" aria-hidden="true">${puppyHead}</svg><span class="tour-guest" hidden>${PIP}</span><span class="tour-guest" hidden>${muse(292)}</span></div><div><div class="tour-steps" aria-hidden="true">${'<i></i>'.repeat(tune.length)}</div><div class="tour-paws"></div></div>`;
  const dog = find('.tour-dancer', box), row = find('.tour-paws', box), lamps = all('.tour-steps i', box), guests = all('.tour-guest', box);
  const paws = notes.map((note, i) => {
    const paw = make('button');
    paw.style.setProperty('--c', colours[i]);
    paw.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="11" r="2.6"/><circle cx="9.3" cy="6" r="2.7"/><circle cx="14.7" cy="6" r="2.7"/><circle cx="19" cy="11" r="2.6"/><path d="M12 10.5c3.5 0 6.5 4 6.5 7 0 2.500-2 3.300-3.700 2.900-1.900-.5-3.700-.5-5.600 0-1.700.4-3.700-.4-3.700-2.900 0-3 3-7 6.500-7z"/></svg>';
    paw.addEventListener('click', () => {
      tone(note, .35);
      dog.className = 'tour-dancer';
      void dog.offsetWidth;
      dog.classList.add(i % 2 ? 'right' : 'left');
      if (i !== tune[at]) { say('That is a nice note too. The glowing paw goes on with the song.'); return; }
      const [x, y] = middle(paw, box);
      burst(box, x, y - 40, 4);
      if (++at === tune.length) {
        song = (song + 1) % songs.length;
        tune = songs[song];
        guests.forEach((guest, k) => { guest.hidden = k >= song; });
        say(['Bonnie danced the whole song! Here it comes again.', 'Pip dances too! Here comes the next song.', 'Everybody is dancing! One more song.'][song]);
        cheer();
        at = 0;
      } else if (at === 1) say('Woof! Bonnie heard that.');
      show();
    });
    row.append(paw);
    return paw;
  });
  function show() {
    paws.forEach((paw, i) => {
      paw.classList.toggle('glow', i === tune[at]);
      paw.setAttribute('aria-label', i === tune[at] ? 'Tap the glowing paw' : 'Paw');
    });
    lamps.forEach((lamp, i) => lamp.classList.toggle('on', i < at));
  }
  show();
}

const FACES = [
  `<svg viewBox="672 180 136 128" aria-hidden="true">${sitter(true)}</svg>`,
  `<svg viewBox="536 180 136 128" aria-hidden="true">${sitter(false)}</svg>`,
  `<svg viewBox="-64 -50 136 128" aria-hidden="true"><g transform="translate(0 16)">${puppyHead}</g></svg>`,
];
/** The Raven's biggest muse: the film's toy figure in other colours, with really long brown hair (owner, 30 Dec 2026) and
 * a star above. A drawing of nobody's real face, and never a name (ai/RULES.md). */
const HAIR = [[-60, -20, 20, 136], [40, -20, 20, 136], [-56, 116, 16, 12], [40, 116, 16, 12]].map(([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#7b4a2b"/>`).join('')
  + [[-52, 8, 4, 100], [48, 8, 4, 100]].map(([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#9a6238"/>`).join('');
const muse = (/** @type {number} */ height) => `<svg viewBox="664 150 152 ${height}" aria-hidden="true">${sitter(true).replaceAll('#ff6b6b', '#8f7be0').replaceAll('#c9446a', '#6a55b8').replaceAll('#7a3340', '#7b4a2b')}<g transform="translate(740 249)">${HAIR}</g><path fill="#FFCC73" d="M737 156h6v6h6v6h-6v6h-6v-6h-6v-6h6z"/></svg>`;
/** Their dog is brown. Bonnie keeps her own colours. */
const THEIRS = `<svg viewBox="-60 -50 135 100" aria-hidden="true">${puppyHead.replaceAll('#ffbe72', '#a5683c').replaceAll('#904338', '#6a3b22').replaceAll('#fff1dc', '#ecd0a8')}</svg>`;
const DOG = `<svg viewBox="-60 -50 135 100" aria-hidden="true">${puppyHead}</svg>`;
const PIP = `<svg viewBox="-38 -60 76 100" aria-hidden="true">${pip(2.5)}</svg>`;
/** A drawing placed inside another one. @param {string} art @param {number} x @param {number} y @param {number} width @param {number} height */
const inside = (art, x, y, width, height) => art.replace('<svg ', `<svg x="${x}" y="${y}" width="${width}" height="${height}" `);

/** The simple circle of hearts (family-round.js). The full page adds wishes and the seesaw (family-balance.js). @type {Toy} */
function family(box, { say, still }) {
  const spots = [[24, 74], [76, 74], [50, 25]];
  let round = newRound('pet'), giver = -1;
  box.innerHTML = '<svg class="tour-ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M50 28 24 74H76Z"/></svg>';
  const seats = ['Mom', 'Dad', 'Bonnie'].map((name, i) => {
    const seat = make('button', 'tour-seat');
    seat.style.cssText = `left:${spots[i][0]}%;top:${spots[i][1]}%`;
    seat.innerHTML = FACES[i];
    seat.append(make('span', '', name), make('small'));
    seat.addEventListener('click', () => choose(i));
    box.append(seat);
    return seat;
  });
  function show() {
    const { given, received, balanced, next } = familyStatus(round);
    const hint = giver < 0 ? next.from : next.from === giver ? next.to : -1;
    box.classList.toggle('balanced', balanced);
    seats.forEach((seat, i) => {
      pressed(seat, i === giver);
      seat.classList.toggle('hint', i === hint);
      find('small', seat).textContent = 'gave ' + given[i] + ', got ' + received[i];
    });
    return balanced;
  }
  function choose(/** @type {number} */ i) {
    if (giver < 0) { giver = i; tone(330, .15); say('Who receives the heart?'); show(); return; }
    const from = giver;
    giver = -1;
    if (from !== i) {
      round = giveHeart(round, from, i);
      tone(523, .3);
      if (!still) {
        const gift = make('i', 'tour-gift');
        gift.innerHTML = heart;
        box.append(gift);
        gift.animate([{ left: spots[from][0] + '%', top: spots[from][1] + '%', scale: .5 }, { scale: 1.5, offset: .5 }, { left: spots[i][0] + '%', top: spots[i][1] + '%', scale: .8 }],
          { duration: 750, easing: 'ease-in-out' }).onfinish = () => gift.remove();
      }
    }
    if (show() && from !== i) {
      cheer();
      burst(box, box.clientWidth / 2, box.clientHeight * .55, 14);
      say('Balanced! Everyone gave and received the same.');
    } else say('Who gives the heart?');
  }
  box.after(tools([['Undo', () => { round = undoHeart(round); giver = -1; show(); }], ['Start again', () => { round = newRound('pet'); giver = -1; show(); say('Who gives the heart?'); }]]));
  show();
}

/** @type {Toy} */
const quiz = (box, { say }) => allQuestions(box, say);

const STATIONS = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
/** @type {Toy} */
function journey(box, { say, still }) {
  const points = STATIONS.map((_, i) => { const row = Math.floor(i / 4), column = i % 4; return [48 + (row % 2 ? 3 - column : column) * 101, 62 + row * 88]; });
  const path = (/** @type {number[][]} */ list) => list.map((point) => point.join()).join(' ');
  box.innerHTML = `<svg class="tour-path" viewBox="0 0 400 290" aria-hidden="true"><g transform="translate(24 24)">${squares(['.oo.', 'orro', 'oroo', '.oo.'], { o: '#e8703f', r: '#a63f48' }, 7)}</g>
    <polyline class="line" points="${path(points)}"/><polyline class="done"/>${points.map(([x, y], i) => `<g class="stop" data-stop="${i}" transform="translate(${x} ${y})"><rect x="-44" y="-30" width="88" height="72" fill="transparent"/><rect class="dot" x="-8" y="-8" width="16" height="16"/><text class="beast" y="7">${ANIMAL_ART[i]}</text><text y="28">${STATIONS[i]}</text></g>`).join('')}
    <g transform="translate(364 256)">${squares(['.bb.', 'bggb', 'bbgb', '.bb.'], { b: '#5fa8ff', g: '#79e8be' }, 7)}</g><g class="ship"><g transform="translate(-26 -44)">${hull}</g></g></svg>`;
  const ship = find('.ship', box), done = find('.done', box), stops = all('.stop', box), row = make('div', 'tour-slide');
  const slide = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '11', step: '0.01', value: '5' });
  slide.setAttribute('aria-label', 'Mars to Earth');
  row.append(make('span', '', 'Mars'), slide, make('span', '', 'Earth'));
  box.after(row);
  let to = 5, at = still ? 5 : 0, last = 5;
  function draw() {
    const i = Math.min(10, Math.floor(at)), part = at - i;
    const x = points[i][0] + (points[i + 1][0] - points[i][0]) * part, y = points[i][1] + (points[i + 1][1] - points[i][1]) * part;
    ship.setAttribute('transform', `translate(${x} ${y})`);
    done.setAttribute('points', path([...points.slice(0, i + 1), [x, y]]));
    stops.forEach((stop, k) => stop.classList.toggle('on', k <= at + .02));
  }
  function tell(/** @type {number} */ i) {
    slide.setAttribute('aria-valuetext', STATIONS[i]);
    if (i === last) return;
    last = i;
    tone(SCALE[i % 9], .2);
    if (i < 11) { say('Station ' + (i + 1) + ' of 12.'); return; }
    say('The last station! Earth is right ahead.');
    cheer();
    burst(box, box.clientWidth * .88, box.clientHeight * .8, 8);
  }
  slide.addEventListener('input', () => { to = at = Number(slide.value); draw(); tell(Math.round(at)); });
  box.addEventListener('click', (event) => {
    const stop = event.target instanceof Element && event.target.closest('.stop');
    if (!stop) return;
    to = Number(stop.getAttribute('data-stop'));
    slide.value = String(to);
    tell(to);
    if (still) { at = to; draw(); }
  });
  tell(5);
  draw();
  return (seconds) => { if (Math.abs(to - at) > .001) { at += Math.sign(to - at) * Math.min(Math.abs(to - at), 4 * seconds); draw(); } };
}

/** @type {Toy} */
function shop(box, { say }) {
  const inks = [['Red', '#E84A5F'], ['Green', '#2F9C79'], ['Blue', '#3F7FD8'], ['Eraser', '#F1E4CF']];
  const start = ['............', '..##...##...', '.####.####..', '.#########..', '.#########..', '..#######...', '...#####....', '....###.....', '.....#......'].join('');
  let ink = inks[0][1], drawing = false;
  const pad = make('div', 'tour-pad'), pens = make('div', 'tour-pens');
  pad.setAttribute('role', 'img');
  pad.setAttribute('aria-label', 'Draw an idea for Pip');
  const cells = [...start].map((letter) => { const cell = make('i'); if (letter === '#') cell.style.background = ink; pad.append(cell); return cell; });
  const clean = () => { for (const cell of cells) cell.style.background = ''; };
  function mark(/** @type {PointerEvent} */ event) {
    const cell = document.elementFromPoint(event.clientX, event.clientY);
    if (cell instanceof HTMLElement && cell.parentElement === pad) cell.style.background = ink;
  }
  pad.addEventListener('pointerdown', (event) => {
    drawing = true;
    if (event.target instanceof Element && event.target.hasPointerCapture(event.pointerId)) event.target.releasePointerCapture(event.pointerId);
    mark(event);
    tone(440, .08);
  });
  pad.addEventListener('pointermove', (event) => { if (drawing && event.buttons) mark(event); });
  for (const end of ['pointerup', 'pointerleave', 'pointercancel']) pad.addEventListener(end, () => { drawing = false; });
  for (const [name, colour] of inks) {
    const pen = make('button');
    pen.style.setProperty('--c', colour);
    pen.setAttribute('aria-label', name);
    pressed(pen, colour === ink);
    pen.addEventListener('click', () => { ink = colour; for (const other of pens.children) pressed(other, other === pen); });
    pens.append(pen);
  }
  box.replaceChildren(pad);
  box.after(pens, tools([['Post it to Pip', () => {
    pad.classList.add('sent');
    cheer();
    say('Whoosh! That was practice. In the idea box you can make a real postcard.');
    setTimeout(() => { clean(); pad.classList.remove('sent'); }, 1150);
  }], ['Clear', clean]]));
}

const CAT = ['.o.......o.', '.oo.....oo.', '.ooooooooo.', 'ooooooooooo', 'ookkoookkoo', 'ookkoookkoo', 'ooooopooooo', 'ooowwwwwooo', '.ooowwwooo.', '..ooooooo..'];
/** Pages with something to do in them, from the real books. @type {Toy} */
function books(box, { say, young, still }) {
  const starry = (/** @type {number} */ count) => `<svg viewBox="0 0 96 100" aria-hidden="true">${[[30, 22], [66, 22], [30, 50], [66, 50], [30, 78], [66, 78], [48, 36]].slice(0, count).map(([x, y]) => `<path fill="#F2A33A" d="M${x} ${y - 9}l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z"/>`).join('')}</svg><b>${count}</b>`;
  const face = (/** @type {string} */ art, /** @type {string} */ name) => `<button class="tour-face">${art}<b>${name}</b></button>`;
  /** @type {{ title: string, colour: string, left: string, right: string, ask: string, ready: () => void }[]} */
  const list = [
    { title: 'Pip’s little books', colour: '#3F7FD8', left: starry(6), right: '<div class="tour-count-page">' + starry(7) + '</div><div class="tour-signs"><button>&gt;</button><button>&lt;</button><button>=</button></div>', ask: 'Open the wide end towards the bigger number.',
      ready() {
        // Four pages of stars. The next one opens by itself after a right answer.
        const pairs = [[6, 7], [5, 3], [4, 4], [2, 6]], [left, right] = [find('.page', box), find('.tour-count-page', box)];
        let at = 0, turning = false;
        all('.tour-signs button', box).forEach((sign, i) => sign.addEventListener('click', () => {
          const [a, b] = pairs[at];
          if (turning) return;
          if (i !== (a > b ? 0 : a < b ? 1 : 2)) { tone(200, .15); say('Open the wide end towards the bigger number.'); return; }
          turning = true;
          cheer();
          say('Yes, you’re right.');
          setTimeout(() => { at = (at + 1) % pairs.length; left.innerHTML = starry(pairs[at][0]); right.innerHTML = starry(pairs[at][1]); turning = false; }, 1200);
        }));
      } },
    { title: 'Pip for Cats and Dogs', colour: '#B94A1E', left: face(`<svg viewBox="-60 -50 135 100" aria-hidden="true">${puppyHead}</svg>`, 'Bonnie'), right: face(`<svg viewBox="0 0 88 80" aria-hidden="true">${squares(CAT, { o: '#8d7bd8', k: '#241433', p: '#ff8f87', w: '#fff' }, 8)}</svg>`, 'Cat'), ask: 'A joke book to read aloud to your pet. Tap a page.',
      ready() { all('.tour-face', box).forEach((page, i) => page.addEventListener('click', () => { tone(i ? 660 : 180, .25); say(i ? 'Meow. The cat pretends not to laugh.' : 'Woof! Bonnie got the joke.'); burst(box, ...middle(page, box), 6); })); } },
  ];
  if (!young) list.push({ title: 'Pip and the Not-So-Scary AI', colour: '#7B52B0', left: '<button class="tour-btn tour-lamp" aria-pressed="false">Turn on the lamp</button>', right: '<svg class="tour-dark" viewBox="-60 -70 120 120" aria-hidden="true"></svg>', ask: 'Something has two shining eyes. Turn on the lamp.',
    ready() {
      const lamp = find('.tour-lamp', box), room = find('.tour-dark', box);
      const eyes = '<path fill="#ffffff90" d="M-22-8h10v10h-10zM12-8h10v10H12z"/>';
      room.innerHTML = eyes;
      lamp.addEventListener('click', () => {
        const on = room.classList.toggle('lit');
        room.innerHTML = on ? pip(2.5) : eyes;
        pressed(lamp, on);
        tone(on ? 523 : 262);
        say(on ? 'It was only Pip. Not so scary after all.' : 'Something has two shining eyes. Turn on the lamp.');
      });
    } });
  const shelf = make('div', 'tour-spines');
  function open(/** @type {number} */ i, turning = true) {
    const { colour, left, right, ask, ready } = list[i];
    box.innerHTML = `<div class="tour-book" style="--c:${colour}"><div class="page">${left}</div><div class="page">${right}</div></div>`;
    all('button', shelf).forEach((spine, k) => pressed(spine, k === i));
    ready();
    if (!turning) return;
    tone(300, .1);
    say(ask);
    if (still) return;
    const leaf = make('i', 'tour-leaf');
    leaf.addEventListener('animationend', () => leaf.remove());
    box.firstElementChild?.append(leaf);
  }
  list.forEach(({ title, colour }, i) => {
    const spine = make('button', '', title);
    spine.style.setProperty('--c', colour);
    spine.addEventListener('click', () => open(i));
    shelf.append(spine);
  });
  box.after(shelf);
  open(0, false);
}

/** Three pictures of seven stars, each with somebody waiting inside. Every picture starts at its lowest star; `corners`
 * only close the shape. @type {{ stars: number[][], corners: number[][], art: string, say: string }[]} */
export const SKIES = [
  { stars: [[200, 232], [96, 150], [74, 74], [138, 38], [200, 86], [262, 38], [326, 74]], corners: [[304, 150]],
    art: inside(muse(236), 108, 60, 104, 161) + inside(THEIRS, 194, 92, 108, 80), say: 'In the middle of the heart: the Raven’s biggest muse, and their dog.' },
  { stars: [[110, 236], [156, 172], [156, 84], [200, 26], [244, 84], [244, 172], [290, 226]], corners: [],
    art: inside(PIP, 163, 84, 74, 98), say: 'A rocket, and Pip is on board!' },
  { stars: [[112, 236], [112, 136], [66, 132], [200, 30], [334, 132], [288, 136], [288, 226]], corners: [],
    art: inside(DOG, 130, 112, 140, 104), say: 'A little house, and Bonnie is at home.' },
];
/** @type {Toy} */
function heroes(box, { say }) {
  let lit = 0, sky = 0;
  const line = (/** @type {number[]} */ a, /** @type {number[]} */ b) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  function draw() {
    const { stars, corners, art } = SKIES[sky], full = lit === stars.length, next = full ? 0 : lit;
    const shape = [...stars.slice(0, lit), ...(full ? [...corners, stars[0]] : [])];
    const edge = [...stars, ...corners].map((point) => point.join()).join(' ');
    const found = full ? `<clipPath id="tour-shape"><polygon points="${edge}"/></clipPath><polygon class="fill" points="${edge}"/><g clip-path="url(#tour-shape)"><g class="found">${art}</g></g>` : '';
    box.innerHTML = `<svg class="tour-sky${full ? ' full' : ''}" viewBox="40 6 320 250">${found}${shape.slice(1).map((point, i) => line(shape[i], point)).join('')}${stars.map(([x, y], i) => `<g class="star${i < lit ? ' on' : ''}" data-star="${i}"${i === next ? ' tabindex="0" role="button" aria-label="Next star"' : ''}><circle cx="${x}" cy="${y}" r="26" fill="transparent"/><path style="animation-delay:-${i * .4}s" d="M${x - 4} ${y - 12}h8v8h8v8h-8v8h-8v-8h-8v-8h8z"/></g>`).join('')}</svg>`;
  }
  function touch(/** @type {Event} */ event) {
    const star = event.target instanceof Element && event.target.closest('.star'), { stars, say: found } = SKIES[sky];
    if (!star) return;
    if (lit === stars.length) lit = 0;
    if (Number(star.getAttribute('data-star')) !== lit) { say(lit ? 'The next star is close by. Follow the shape.' : 'Start with the lowest star.'); draw(); return; }
    const byKey = event instanceof KeyboardEvent;
    tone(SCALE[++lit], .5);
    draw();
    if (lit === stars.length) {
      cheer();
      say(found);
      burst(box, box.clientWidth / 2, box.clientHeight / 2, 14);
      // The heart is the heroes' thank you as well, a little later.
      if (!sky) setTimeout(() => { if (!sky && lit === stars.length) say('Seven stars make a heart. A thank you to seven heroes.'); }, 6000);
    }
    if (byKey) find('[tabindex]', box).focus({ preventScroll: true });
  }
  box.addEventListener('click', touch);
  box.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); touch(event); } });
  box.after(tools([['Next picture', () => { sky = (sky + 1) % SKIES.length; lit = 0; draw(); say('Start with the lowest star.'); }]]));
  draw();
}

/** @type {Toy} */
function dao(box, { say, still }) {
  const seats = [[7, 62], [9, 88], [11, 114]].flatMap(([count, far]) => Array.from({ length: count }, (_, i) => {
    const turn = Math.PI * (1 - i / (count - 1));
    return [160 + Math.cos(turn) * far * 1.15, 128 - Math.sin(turn) * far];
  })).sort((a, b) => a[0] - b[0]);
  const mine = 13, order = [mine, ...seats.keys()].filter((seat, i) => !i || seat !== mine);
  box.innerHTML = `<svg viewBox="16 4 288 142" aria-hidden="true">${seats.map(([x, y], i) => `<rect class="seat${i === mine ? ' me' : ''}" x="${x - 7}" y="${y - 7}" width="14" height="14"/>`).join('')}<g transform="translate(160 122) scale(.34)">${pip(2.5)}</g></svg><div class="tour-tally"><b>0</b><i></i><b>0</b></div>`;
  const chairs = all('.seat', box), [yes, no] = all('.tour-tally b', box), bar = find('.tour-tally i', box);
  let timer = 0;
  function vote(/** @type {boolean} */ choice) {
    clearInterval(timer);
    for (const chair of chairs) chair.classList.remove('yes', 'no');
    let at = 0, agree = 0;
    const next = () => {
      const up = at ? Math.random() < .58 : choice;
      chairs[order[at++]].classList.add(up ? 'yes' : 'no');
      agree += Number(up);
      yes.textContent = String(agree);
      no.textContent = String(at - agree);
      bar.style.setProperty('--w', agree / at * 100 + '%');
      bar.classList.add('open');
      tone(up ? 440 : 294, .07, .05);
      if (at < seats.length) return;
      clearInterval(timer);
      say(agree * 2 > at ? 'Pip’s garden gets a pond! Only pretend, of course.' : 'No pond this time. It was only pretend.');
    };
    next();
    if (still) while (at < seats.length) next();
    else timer = window.setInterval(next, 90);
  }
  box.after(tools([['Yes', () => vote(true)], ['No', () => vote(false)]]));
}

/** @type {Toy} */
function music(box, { say }) {
  const width = 16, height = 9;
  let cells = new Uint8Array(width * height), playing = false, wait = 0, beatNow = -1;
  const PLUS = ['.#.', '###', '.#.'];
  /** Four pictures that are tunes as well: squares and where they stand. @type {[string[], number, number][][]} */
  const pictures = [[[HEART, 2, 2], [PLUS, 11, 3]],
    [[['.#.#.', '#...#', '.###.', '#####', '.###.'], 1, 2], [['.#.#.', '#...#', '.###.', '#####', '.###.'], 9, 3]],
    [[['#...........', '##...#####..', '.###########', '##...#####..', '#...........'], 2, 2]],
    [[['.#.', '##.', '.#.', '.#.', '###'], 1, 2], [PLUS, 6, 1], [PLUS, 9, 5], [PLUS, 12, 2]]];
  let shown = 0;
  function put() {
    cells = new Uint8Array(width * height);
    for (const [rows, left, top] of pictures[shown]) rows.forEach((row, y) => [...row].forEach((letter, x) => { if (letter === '#') cells[(y + top) * width + x + left] = 1; }));
  }
  put();
  const notes = Array.from(cells, (_, i) => {
    const note = make('button');
    note.setAttribute('aria-label', 'Note ' + (height - Math.floor(i / width)) + ', beat ' + (i % width + 1));
    note.tabIndex = i ? -1 : 0;
    return note;
  });
  box.style.gridTemplateRows = `repeat(${height}, 1fr)`;
  box.replaceChildren(...notes);
  const show = () => notes.forEach((note, i) => { note.classList.toggle('on', Boolean(cells[i])); pressed(note, Boolean(cells[i])); });
  box.addEventListener('click', (event) => {
    const i = notes.indexOf(/** @type {HTMLElement} */ (event.target));
    if (i < 0) return;
    cells[i] ^= 1;
    if (cells[i]) tone(SCALE[height - 1 - Math.floor(i / width)], .3);
    show();
  });
  box.addEventListener('keydown', (event) => {
    const step = /** @type {Record<string, number>} */ ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: width, ArrowUp: -width })[event.key];
    const from = notes.indexOf(/** @type {HTMLElement} */ (event.target)), next = notes[from + step];
    if (!step || !next) return;
    event.preventDefault();
    notes[from].tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
  const row = tools([
    ['Play', (button) => { playing = !playing; button.textContent = playing ? 'Stop' : 'Play'; if (playing) say(isLoud() ? 'Add a square while it plays.' : 'Sound off'); }],
    ['Let it live', () => { cells = nextLife(cells, width); show(); say('One step of the Game of Life, and the tune is new.'); }],
    ['Next picture', () => { shown = (shown + 1) % pictures.length; put(); show(); tone(440, .12); say('Every living square is a note. Press play, then paint your own tune.'); }],
    ['Clear', () => { cells.fill(0); show(); }],
  ]);
  row.firstElementChild?.classList.add('go');
  box.after(row);
  show();
  return (seconds) => {
    if (!playing || (wait += seconds) < .19) return;
    wait = 0;
    beatNow = (beatNow + 1) % width;
    notes.forEach((note, i) => note.classList.toggle('now', i % width === beatNow));
    // At most three voices at once: the top of each block of squares.
    let voices = 0;
    for (let y = 0; y < height && voices < 3; y++) {
      const i = y * width + beatNow;
      if (cells[i] && !cells[i - width]) { tone(SCALE[height - 1 - y], .35, .06); voices++; }
    }
  };
}

/** @type {Record<string, Toy>} */
export const TOYS = { life, games, beat, family, quiz, journey, shop, books, heroes, dao, music };
