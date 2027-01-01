// Pip's treasure hunt at home. A grown-up prints six cards and hides them around the house. Each has a square code that
// opens one small task on any phone (malign.tech/garden/#hunt-<card>-<hunt>). A task done shows a picture to draw on the
// card, and the last card asks for the five pictures in order. A phone without a camera opens a card by its number.
// Which tasks and pictures a hunt has follows from its number alone, so nothing is sent and nothing is kept.
import { qrSvg } from './qr.js';
import { ANIMALS } from './animals.js';
import { PIP, step } from './life-toy.js';

export const CARDS = 6, HUNTS = 100;
/** What a finished task shows, easy to draw. */
export const PICTURES = Object.freeze(['🌙', '⭐', '❤️', '🌻', '🍎', '🐟', '🏠', '☂️']);

/** A small repeatable random source. @param {number} seed */
function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
/** @template T @param {readonly T[]} list @param {() => number} roll @returns {T[]} */
function mixed(list, roll) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(roll() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; }
  return out;
}
/** The five pictures of a hunt, in order. @param {number} hunt */
export const picturesOf = (hunt) => mixed(PICTURES, dice(hunt * 31 + 7)).slice(0, CARDS - 1);
/** The card in an address. @param {string} hash @returns {{ card: number, hunt: number } | null} */
export function cardIn(hash) {
  const found = /^#hunt-([1-6])-(\d{1,2})$/.exec(hash);
  return found ? { card: Number(found[1]), hunt: Number(found[2]) } : null;
}
/** @param {number} card @param {number} hunt */
export const cardAddress = (card, hunt) => `https://malign.tech/garden/#hunt-${card}-${hunt}`;

/** A board of living squares. @param {number} n @param {number} many @param {() => number} roll */
const someAlive = (n, many, roll) => { const on = new Set(mixed([...Array(n * n).keys()], roll).slice(0, many)); return Array.from({ length: n * n }, (_, i) => (on.has(i) ? 1 : 0)); };
/** Three starts for the question what comes next, on five by five squares. */
const STARTS = [['.....', '.....', '.###.', '.....', '.....'], ['.....', '.##..', '.#...', '.....', '.....'], ['.....', '.....', '.##..', '.....', '.....']]
  .map((rows) => [...rows.join('')].map((c) => (c === '#' ? 1 : 0)));

/** What a card asks. @typedef {{ kind: 'wake' } | { kind: 'count', cells: number[], answer: number, choices: number[] } | { kind: 'animal', animal: number, choices: number[] }
 * | { kind: 'copy', cells: number[] } | { kind: 'next', start: number[], choices: number[][], answer: number } | { kind: 'treasure', pictures: string[], choices: string[] }} Task */
/** @param {number} card @param {number} hunt @returns {Task} */
export function taskOf(card, hunt) {
  const roll = dice(hunt * 101 + card), pick = (/** @type {number} */ n) => Math.floor(roll() * n);
  if (card === 1) return { kind: 'wake' };
  if (card === 2) { const answer = 4 + pick(5); return { kind: 'count', cells: someAlive(4, answer, roll), answer, choices: mixed([answer - 1, answer, answer + 1], roll) }; }
  if (card === 3) { const three = mixed([...ANIMALS.keys()], roll).slice(0, 3); return { kind: 'animal', animal: three[0], choices: mixed(three, roll) }; }
  if (card === 4) return { kind: 'copy', cells: someAlive(4, 5 + pick(3), roll) };
  if (card === 5) {
    const start = STARTS[pick(STARTS.length)], after = step(start, 5), empty = Array(25).fill(0), full = STARTS[1];
    const others = [start, empty, step(full, 5), step(STARTS[0], 5)].filter((one, i, all) => one.join() !== after.join() && all.findIndex((o) => o.join() === one.join()) === i).slice(0, 2);
    const choices = mixed([after, ...others], roll);
    return { kind: 'next', start, choices, answer: choices.indexOf(after) };
  }
  return { kind: 'treasure', pictures: picturesOf(hunt), choices: mixed(PICTURES, roll) };
}

const desk = globalThis.document?.getElementById('treasure-hunt');
if (desk) open(desk);

/** @param {HTMLElement} desk */
function open(desk) {
  /** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
  const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };
  /** @param {string | Node} label @param {() => void} press @param {string} [name] */
  const button = (label, press, name = '') => { const b = /** @type {HTMLButtonElement} */ (make('button', ('btn ' + name).trim(), [label])); b.type = 'button'; b.addEventListener('click', press); return b; };
  /** A picture made of squares. @param {number[]} cells @param {number} n */
  const board = (cells, n) => {
    const box = make('span', 'hunt-cells', cells.map((v) => make('i', v ? 'on' : '')));
    box.classList.add('is-' + n); box.setAttribute('aria-hidden', 'true');
    return box;
  };
  /** The same picture in words, for a screen reader: which squares are awake. Each is a piece of text of its own, so the page can say it in its language.
   * @param {number[]} cells @param {number} n */
  const told = (cells, n) => {
    const awake = cells.flatMap((v, i) => (v ? [make('span', '', [`Row ${Math.floor(i / n) + 1}, square ${(i % n) + 1}`]), '. '] : []));
    return make('span', 'sr', awake.length ? awake : ['Everything died out.']);
  };
  const picture = (/** @type {string} */ sign) => { const p = make('span', 'hunt-sign', [sign]); p.setAttribute('translate', 'no'); return p; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- one card ----------
  const screen = /** @type {HTMLDialogElement} */ (make('dialog', 'hunt-screen'));
  screen.setAttribute('aria-labelledby', 'hunt-task');
  document.body.append(screen);
  screen.addEventListener('close', () => {
    if (!cardIn(location.hash)) return;
    history.replaceState(history.state, '', location.pathname + location.search + '#games');
    dispatchEvent(new HashChangeEvent('hashchange')); // shell.js opens the games, where the hunt is
  });

  /** @param {number} card @param {number} hunt */
  function showCard(card, hunt) {
    const task = taskOf(card, hunt), title = make('h2', '', []), stage = make('div', 'hunt-stage'), said = make('p', 'verdict hunt-said');
    title.id = 'hunt-task'; title.tabIndex = -1; said.setAttribute('role', 'status');
    const head = make('div', 'hunt-head', [make('b', 'hunt-number', [String(card)]), button('Close', () => screen.close())]);
    const pip = make('div', 'hunt-pip'); pip.innerHTML = PIP;
    const notYet = () => { said.textContent = 'Not yet. Try again!'; };
    const done = () => {
      stage.replaceChildren(picture(picturesOf(hunt)[card - 1]));
      stage.classList.add('is-done');
      title.textContent = 'Well done!';
      said.textContent = 'Draw this picture on your card. Then look for the next card.';
      title.focus({ preventScroll: true });
    };
    /** @param {(string | Node)[]} labels @param {(i: number) => boolean} right */
    const choose = (labels, right) => make('div', 'hunt-choices', labels.map((label, i) => button(label, () => (right(i) ? done() : notYet()))));
    if (task.kind === 'wake') {
      title.textContent = 'Wake all nine lights!';
      const lights = Array.from({ length: 9 }, (_, i) => {
        const b = button('', () => { b.setAttribute('aria-pressed', 'true'); if (lights.every((one) => one.getAttribute('aria-pressed') === 'true')) done(); }, 'hunt-light');
        b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', `Light ${i + 1}`);
        return b;
      });
      stage.append(make('div', 'hunt-lights', lights));
    } else if (task.kind === 'count') {
      title.textContent = 'How many squares are awake?';
      stage.append(board(task.cells, 4), told(task.cells, 4), choose(task.choices.map(String), (i) => task.choices[i] === task.answer));
    } else if (task.kind === 'animal') {
      title.textContent = 'Which animal is this?';
      const { rows } = ANIMALS[task.animal], cells = Array.from({ length: 64 }, (_, i) => (rows[Math.floor(i / 8)]?.[i % 8] === '#' ? 1 : 0));
      stage.append(board(cells, 8), make('span', 'sr', [ANIMALS[task.animal].name]), choose(task.choices.map((k) => ANIMALS[k].name), (i) => task.choices[i] === task.animal));
    } else if (task.kind === 'copy') {
      title.textContent = 'Make the same picture!';
      const now = task.cells.map(() => 0);
      const mine = make('div', 'hunt-draw', now.map((_, i) => {
        const b = button('', () => {
          now[i] = now[i] ? 0 : 1; b.setAttribute('aria-pressed', String(!!now[i]));
          if (now.join() === task.cells.join()) done();
        }, 'hunt-square');
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', `Row ${Math.floor(i / 4) + 1}, square ${(i % 4) + 1}`);
        return b;
      }));
      stage.append(board(task.cells, 4), told(task.cells, 4), mine);
    } else if (task.kind === 'next') {
      title.textContent = 'What comes next?';
      const labels = task.choices.map((one, i) => { const label = make('span', '', [board(one, 5), make('span', 'sr', [`Picture ${i + 1}`]), ' ', told(one, 5)]); return label; });
      stage.append(board(task.start, 5), told(task.start, 5), make('p', 'soft', ['A square with two or three neighbours stays awake. An empty one with exactly three wakes up.']), choose(labels, (i) => i === task.answer));
    } else {
      title.textContent = 'Which five pictures did you find?';
      const row = make('p', 'hunt-found', []);
      /** @type {string[]} */
      let found = [];
      const lay = () => row.replaceChildren(...Array.from({ length: CARDS - 1 }, (_, i) => picture(found[i] || '·')));
      lay();
      const keys = make('div', 'hunt-choices is-signs', task.choices.map((sign) => button(picture(sign), () => {
        found.push(sign); said.textContent = ''; lay();
        if (found.length < CARDS - 1) return;
        if (found.join() === task.pictures.join()) { treasure(title, stage, said); return; }
        found = []; said.textContent = 'Not yet. Try again!';
        if (calm) lay(); else setTimeout(lay, 700);
      })));
      stage.append(make('p', 'soft', ['Tap them in order, from card 1 to card 5.']), row, keys);
    }
    screen.replaceChildren(head, pip, title, stage, said);
    if (!screen.open) screen.showModal();
    title.focus({ preventScroll: true });
  }
  /** The chest opens. @param {HTMLElement} title @param {HTMLElement} stage @param {HTMLElement} said */
  function treasure(title, stage, said) {
    const lid = make('div', 'hunt-chest', [make('i', 'hunt-lid'), make('i', 'hunt-box'), ...['⭐', '💛', '✨', '🌟', '💚', '⭐'].map((sign) => { const s = picture(sign); s.className = 'hunt-spark'; return s; })]);
    lid.setAttribute('aria-hidden', 'true');
    stage.replaceChildren(lid); stage.classList.add('is-done');
    title.textContent = 'You found the treasure!';
    said.textContent = 'Every light is on, and Pip is proud of you all. Look around: is there a surprise near this card?';
    title.focus({ preventScroll: true });
  }

  // ---------- the cards on paper ----------
  const sheet = make('div', 'hunt-sheet');
  sheet.setAttribute('aria-label', 'Six cards to print'); sheet.setAttribute('role', 'group');
  let hunt = Math.floor(Math.random() * HUNTS);
  function lay() {
    sheet.replaceChildren(...Array.from({ length: CARDS }, (_, i) => {
      const code = make('div', 'hunt-code');
      code.innerHTML = qrSvg(cardAddress(i + 1, hunt), { level: 'M' });
      const pip = make('div', 'hunt-card-pip'); pip.innerHTML = PIP;
      const last = i === CARDS - 1;
      return make('div', 'hunt-card', [make('div', 'hunt-card-head', [make('b', 'hunt-number', [String(i + 1)]), pip, make('span', 'hunt-of', [`Hunt number ${hunt}`])]), code,
        make('p', '', [last ? 'The treasure! You need your five pictures.' : 'Scan me with a phone.']),
        ...(last ? [] : [make('div', 'hunt-draw-here', [make('span', '', ['My picture']), make('i', '')]), make('p', 'hunt-line', ['The next card is near:'])])]);
    }));
  }
  const typed = document.createElement('input'), name = make('label', '', ['Hunt number']);
  Object.assign(typed, { type: 'number', min: '0', max: String(HUNTS - 1), id: 'hunt-number', inputMode: 'numeric' });
  name.setAttribute('for', 'hunt-number');
  const cards = make('div', 'hunt-open', Array.from({ length: CARDS }, (_, i) => {
    const b = button(String(i + 1), () => { const n = typed.valueAsNumber; if (Number.isInteger(n) && n >= 0 && n < HUNTS) showCard(i + 1, n); else typed.focus(); });
    b.setAttribute('aria-label', `Open card ${i + 1}`);
    return b;
  }));
  // The cards alone go on the paper: for as long as it prints, a copy of them is the only part of the page that shows.
  const print = button('Print the cards', () => {
    const paper = /** @type {HTMLElement} */ (sheet.cloneNode(true));
    paper.classList.add('is-paper');
    document.querySelector('.hunt-sheet.is-paper')?.remove();
    document.body.append(paper); document.body.classList.add('is-hunt-print'); window.print();
  }, 'go');
  addEventListener('afterprint', () => { document.body.classList.remove('is-hunt-print'); document.querySelector('.hunt-sheet.is-paper')?.remove(); });
  const shown = make('div', 'hunt-ready', [make('ol', 'rules', ['Print the six cards and cut them out.', 'Hide them. On each card, write where the next one is.', 'Put a small surprise beside card 6, and give your child card 1.'].map((line) => make('li', '', [line]))),
    make('div', 'controls', [print, button('Other cards', () => { hunt = (hunt + 1 + Math.floor(Math.random() * (HUNTS - 1))) % HUNTS; lay(); })]), sheet]);
  shown.hidden = true;
  const start = button('Make the six cards', () => { shown.hidden = false; start.hidden = true; lay(); print.focus({ preventScroll: true }); }, 'go');
  desk.append(start, shown, make('details', 'toy-guide', [make('summary', '', ['No camera? Open a card by its number']), make('p', 'soft', ['The hunt number is printed on every card.']), name, typed, cards]));
  /** @type {HTMLElement} */ (desk.closest('section')).hidden = false; // an older server may not know this file yet

  const arrive = () => { const found = cardIn(location.hash); if (found) showCard(found.card, found.hunt); };
  addEventListener('hashchange', arrive);
  arrive();
}
