// A puzzle for a friend: the visitor draws a small world and says how it should end. The page looks for the fewest squares
// that make it so, and gives a code of nine signs to read aloud or write down. The code is the whole puzzle: whoever
// types it here gets the same one. Nothing is sent and nothing is kept.
import { settle, living, step } from './life-toy.js';

/** The world is this wide, and like every board here it has no edges. */
export const WIDE = 6;
const SQUARES = WIDE * WIDE, CAP = 120;
/** @typedef {'empty' | 'still' | 'loop'} Goal */
/** @type {readonly Goal[]} */
export const GOALS = Object.freeze(['empty', 'still', 'loop']);
/** The most squares a friend may be asked to add. */
export const MOST = 3;
/** @typedef {{ cells: number[], goal: Goal, add: number }} Puzzle "add" is how many squares the friend may add */

/** Does this world end that way? @param {number[]} cells @param {Goal} goal */
export const ends = (cells, goal) => settle(cells, WIDE, CAP).ending === goal;

/** The fewest added squares that bring the world to its goal: 0 when it gets there by itself, or null when three are not
 * enough. @param {number[]} cells @param {Goal} goal @returns {number[] | null} the squares */
export function answerTo(cells, goal) {
  if (ends(cells, goal)) return [];
  const free = cells.flatMap((v, i) => (v ? [] : [i])), now = [...cells];
  /** @param {number} many @param {number} from @returns {number[] | null} */
  const look = (many, from) => {
    if (!many) return ends(now, goal) ? [] : null;
    for (let k = from; k < free.length; k++) {
      now[free[k]] = 1;
      const rest = look(many - 1, k + 1);
      now[free[k]] = 0;
      if (rest) return [free[k], ...rest];
    }
    return null;
  };
  for (let many = 1; many <= MOST; many++) { const found = look(many, 0); if (found) return found; }
  return null;
}

// Eight signs of five bits: 36 for the squares, two for the goal and two for the number of squares. The ninth notices a slip: every weight in it is odd, so
// changing any one sign, 0 into Z too, changes it.
const SIGNS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** @param {number[]} signs */
const check = (signs) => signs.reduce((sum, v, i) => (sum * 3 + v * (2 * i + 1) + 7) % 32, 5);
/** @param {Puzzle} puzzle @returns {string} */
export function codeFor({ cells, goal, add }) {
  const bits = cells.map((v) => (v ? 1 : 0)).join('') + GOALS.indexOf(goal).toString(2).padStart(2, '0') + add.toString(2).padStart(2, '0');
  const signs = Array.from({ length: 8 }, (_, i) => parseInt(bits.slice(i * 5, i * 5 + 5), 2));
  const all = [...signs, check(signs)].map((v) => SIGNS[v]).join('');
  return `${all.slice(0, 3)}-${all.slice(3, 6)}-${all.slice(6)}`;
}
/** Small letters, spaces and dashes do not matter, and O, I and L are read as the numbers they look like.
 * @param {string} text @returns {Puzzle | null} null when it is not the code of a puzzle that can be solved */
export function puzzleFrom(text) {
  const signs = [...text.toUpperCase().replace(/[\s\-–—_]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')].map((c) => SIGNS.indexOf(c));
  if (signs.length !== 9 || signs.includes(-1) || check(signs.slice(0, 8)) !== signs[8]) return null;
  const bits = signs.slice(0, 8).map((v) => v.toString(2).padStart(5, '0')).join('');
  const cells = [...bits.slice(0, SQUARES)].map(Number), goal = GOALS[parseInt(bits.slice(36, 38), 2)], add = parseInt(bits.slice(38), 2);
  return goal && living(cells) && answerTo(cells, goal)?.length === add && add ? { cells, goal, add } : null;
}

const place = globalThis.document?.getElementById('friend-puzzle');
if (place) show(place);

/** @param {HTMLElement} place */
function show(place) {
  /** @type {Record<Goal, string>} */
  const GOAL_WORDS = { empty: 'Everything dies out', still: 'It becomes a still picture', loop: 'It repeats for ever' };
  /** @type {Record<string, string>} */
  const ENDED = { empty: 'Everything died out.', still: 'It became a still picture.', loop: 'It repeats for ever', restless: 'It is still changing.' };
  /** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
  const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };
  /** @param {string} label @param {() => void} press @param {string} [name] */
  const button = (label, press, name = '') => { const b = /** @type {HTMLButtonElement} */ (make('button', ('btn ' + name).trim(), [label])); b.type = 'button'; b.addEventListener('click', press); return b; };

  let cells = Array(SQUARES).fill(0), goal = /** @type {Goal} */ ('still'), at = 0, timer = 0;
  /** @type {Puzzle | null} the friend's puzzle, while it is on the board */
  let puzzle = null;
  /** @type {number[] | null} the world while it runs */
  let running = null;

  const grid = make('div', 'fp-board'), said = make('p', 'verdict'), title = make('h4', 'fp-title'), left = make('p', 'fp-left'), code = make('p', 'fp-code'), under = make('div', 'fp-under');
  grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'A small world: six rows of six squares');
  said.setAttribute('role', 'status'); title.tabIndex = -1; code.dir = 'ltr'; code.setAttribute('translate', 'no');
  const added = () => cells.filter((v, i) => v && !puzzle?.cells[i]).length;
  const squares = Array.from({ length: SQUARES }, (_, i) => {
    const b = /** @type {HTMLButtonElement} */ (make('button', 'square'));
    b.type = 'button'; b.tabIndex = i ? -1 : 0;
    b.addEventListener('click', () => {
      if (running) stop();
      if (puzzle?.cells[i]) { said.textContent = 'This square belongs to the puzzle.'; return; }
      if (puzzle && !cells[i] && added() >= puzzle.add) { said.textContent = 'You have used all your squares. Tap one of yours to take it back.'; return; }
      cells[i] = cells[i] ? 0 : 1; said.textContent = ''; code.textContent = ''; paint();
    });
    b.addEventListener('focus', () => { squares[at].tabIndex = -1; at = i; b.tabIndex = 0; });
    return b;
  });
  grid.append(...squares);
  grid.addEventListener('keydown', (e) => {
    const move = /** @type {Record<string, [number, number]>} */ ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] })[e.key];
    if (!move) return;
    e.preventDefault();
    squares[((Math.floor(at / WIDE) + move[1] + WIDE) % WIDE) * WIDE + (at % WIDE + move[0] + WIDE) % WIDE].focus();
  });
  function paint() {
    const now = running || cells;
    squares.forEach((b, i) => {
      b.classList.toggle('on', !!now[i]); b.classList.toggle('is-given', !running && !!puzzle?.cells[i]);
      b.setAttribute('aria-pressed', String(!!now[i]));
      b.setAttribute('aria-label', `Row ${Math.floor(i / WIDE) + 1}, square ${(i % WIDE) + 1}: ${now[i] ? 'alive' : 'empty'}`);
    });
    left.textContent = puzzle ? `Squares you can add: ${puzzle.add - added()}` : '';
  }
  function stop() { clearInterval(timer); timer = 0; running = null; paint(); }
  /** Shows how the world goes on, and then stands still again. @param {() => void} done */
  function run(done) {
    stop();
    const end = settle(cells, WIDE, CAP), last = Math.min(24, end.generations + (end.ending === 'loop' ? 4 : 0));
    let gen = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !last) { done(); return; }
    running = [...cells];
    timer = window.setInterval(() => {
      if (gen >= last) { clearInterval(timer); timer = window.setTimeout(() => { stop(); }, 1200); done(); return; }
      running = step(/** @type {number[]} */ (running), WIDE); gen++; paint();
    }, 320);
  }

  function maker() {
    stop(); puzzle = null; code.textContent = '';
    title.textContent = 'Draw a small world';
    const goals = make('div', 'fp-goals');
    goals.setAttribute('role', 'group'); goals.setAttribute('aria-label', 'How should it end?');
    for (const one of GOALS) {
      const b = button(GOAL_WORDS[one], () => { goal = one; code.textContent = ''; said.textContent = ''; for (const other of goals.children) other.setAttribute('aria-pressed', String(other === b)); });
      b.setAttribute('aria-pressed', String(one === goal));
      goals.append(b);
    }
    under.replaceChildren(make('p', 'fp-ask', ['How should it end?']), goals,
      make('div', 'controls', [button('Give me the code', finish, 'go'), button('Clear', () => { stop(); cells.fill(0); code.textContent = ''; said.textContent = ''; paint(); }, 'cancel')]), code, said, opener());
    said.textContent = ''; paint();
  }
  function finish() {
    stop();
    if (!living(cells)) { said.textContent = 'Draw some squares first.'; return; }
    const answer = answerTo(cells, goal);
    code.textContent = '';
    if (!answer) { said.textContent = 'Three more squares are not enough for that. Change your world, or choose another end.'; return; }
    if (!answer.length) { said.textContent = 'Your world ends like that by itself. Change it, or choose another end.'; return; }
    code.textContent = codeFor({ cells, goal, add: answer.length });
    said.textContent = `Your puzzle is ready. Your friend may add this many squares: ${answer.length}`;
  }
  /** @param {Puzzle} next */
  function solver(next) {
    stop(); puzzle = next; cells = [...next.cells];
    title.textContent = 'Your friend’s puzzle';
    under.replaceChildren(make('p', 'fp-ask', ['Add squares so that it ends like this:', ' ', GOAL_WORDS[next.goal]]), left,
      make('div', 'controls', [button('Try it', attempt, 'go'), button('Start again', () => { stop(); cells = [...next.cells]; said.textContent = ''; paint(); })]), said,
      make('div', 'controls', [button('Make a puzzle of my own', () => { cells = Array(SQUARES).fill(0); maker(); title.focus({ preventScroll: true }); })]));
    said.textContent = ''; paint();
  }
  function attempt() {
    const right = !!puzzle && ends(cells, puzzle.goal), end = ENDED[settle(cells, WIDE, CAP).ending];
    said.classList.remove('is-solved'); said.textContent = '';
    run(() => { said.replaceChildren(right ? 'Solved!' : 'Not yet. Try other squares.', ' ', end); said.classList.toggle('is-solved', right); });
  }
  /** The way in for a code: typed, never read from anywhere. */
  function opener() {
    const typed = document.createElement('input'), wrong = make('p', 'fp-wrong'), name = make('label', '', ['A code from a friend']);
    typed.type = 'text'; typed.id = 'fp-code'; typed.maxLength = 14; typed.autocomplete = 'off'; typed.spellcheck = false; typed.dir = 'ltr'; typed.setAttribute('autocapitalize', 'characters');
    name.setAttribute('for', 'fp-code'); wrong.setAttribute('role', 'alert');
    const open = () => {
      const found = puzzleFrom(typed.value);
      if (!found) { wrong.textContent = 'This code is not right. Check it and try again.'; typed.focus(); return; }
      solver(found); title.focus({ preventScroll: true }); place.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    typed.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    return make('div', 'fp-open', [name, make('div', 'fp-open-row', [typed, button('Open', open)]), wrong]);
  }
  place.append(title, make('div', 'fp-pair', [grid, under]));
  /** @type {HTMLElement} */ (place.closest('section')).hidden = false; // an older server may not know this file yet
  maker();
}
