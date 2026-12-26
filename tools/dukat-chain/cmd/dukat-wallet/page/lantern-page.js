// The lantern game with its own page around it, for the wallet's game page and for the desktop app. The game is the
// website's (rules/shared-world.js). The colours, letters and keys are those of the page it was made on, whatever this
// one looks like: a shadow root keeps the two apart.
import { keptWorld } from './kept-world.js';
import { playedAgain } from './lantern-again.js';
import { MINT } from './palette.js';
import { freshWorld, placeAsText, placeFrom, sharedWorld } from './rules/shared-world.js';
import { codeOf, squaresAsText, squaresFrom } from './rules/world-seed.js';

/**
 * @typedef {import('./rules/shared-world.js').SharedState} State
 * @typedef {import('./lantern-again.js').Begun} Begun
 * @typedef {{ do?: 'draw' | 'grow', board?: number, half?: 0 | 1, squares?: string }} Move what the player does, with the squares as text. Without "do", only the open game is asked for
 */
/** The night around the game, in a shadow root. @param {(root: ShadowRoot) => void} look gives the root its styles */
function night(look) {
  const el = document.createElement('div'), root = el.attachShadow({ mode: 'open' }), page = document.createElement('div');
  page.className = 'lantern-page';
  page.dir = document.documentElement.dir || 'ltr';
  look(root);
  root.append(page);
  return { el, page };
}
/** @type {import('./rules/board-tools.js').Say} */
const plain = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
/** @param {string} tag @param {string} name @param {(Node | string)[]} [kids] */
const make = (tag, name, kids = []) => { const n = document.createElement(tag); if (name) n.className = name; n.append(...kids); return n; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * "look" gives the root its styles. The game that is being played is kept under "place" in this browser.
 *
 * With "chain", a game is played there move by move, and every move is a transaction. "begin" has the wallet sign for a new
 * game and says whether it did. "play" makes a move with the game's own key, waits for what follows from it, and gives the
 * game as it stands then. "leave" has the wallet sign to end the game early. "done" is called with a game whose world is
 * finished. "begun" is the game that is open there now. In any other world one can only practise.
 * @typedef {{ sign: string, cost: string, begin: string, practise: string, chosen: string, practice: string, choosing: string, waits: string, elsewhere: string, leave: string, again: string, keep: string,
 *   price: (dukaty: string) => string, plans: readonly string[], fewer: string, more: string }} Words "plans" says what each of Beep's plans is
 * @typedef {{ begun?: Begun, begin: () => Promise<boolean>, play: (move: Move) => Promise<Begun>, leave: () => Promise<boolean>, done: (game: Begun) => unknown, words: Words }} Chain
 * @param {{ look: (root: ShadowRoot) => void, place: string, you?: string, t?: import('./rules/board-tools.js').Say, onState?: (state: State) => void, chain?: Chain }} options
 */
export function lanternPage({ look, place, you = MINT, t = plain, onState = () => {}, chain }) {
  const { el, page } = night(look);
  /** @type {ReturnType<typeof sharedWorld> | undefined} */
  let game;
  /** @type {State | null} */
  let now = null;
  let begun = chain?.begun, heard = 0, moving = false; // when the chain last answered a move, and whether one is on its way
  let waiting = false; // on the first page, before a game
  const bar = make('div', 'lantern-from'), field = make('div', '');
  page.append(bar, field);
  function keep() {
    if (!now || now.mode === 'think' || now.mode === 'watch') return;
    try { localStorage.setItem(place, placeAsText(now)); } catch { /* no room: the game lasts until the window is closed */ }
  }
  const kept = () => { try { return placeFrom(localStorage.getItem(place)); } catch { return null; } };
  /** @param {string} label @param {() => unknown} press @param {string} [cls] */
  function key(label, press, cls = '') {
    const b = /** @type {HTMLButtonElement} */ (make('button', ('btn ' + cls).trim(), [label]));
    b.type = 'button';
    b.addEventListener('click', () => press());
    return b;
  }
  /** Makes a move and remembers what the chain says. @param {Move} move */
  async function play(move) {
    moving = true;
    try {
      begun = await /** @type {Chain} */ (chain).play(move);
      return begun;
    } finally { moving = false; heard = Date.now(); }
  }
  /** Signs for a new game, unless one is open already, and waits for the block that chooses its world. */
  async function ask() {
    if (!chain || (!begun && !await chain.begin())) return;
    await onward();
  }
  /** Goes on with the open game where the chain has it. */
  async function onward() {
    if (!chain) return;
    if (begun && !begun.here) { first(); return; }
    if (!begun || !['draw', 'grow'].includes(begun.next)) { // the chain is in the middle of a move
      first(chain.words.choosing);
      try { await play({}); } catch (e) { first(e instanceof Error ? e.message : String(e), true); return; }
    }
    const open = /** @type {Begun} */ (begun), last = kept();
    // What this browser kept has the squares drawn since the last move too. If the chain is further, it counts.
    begin(last && last.world === open.number && last.step === open.board && last.rounds.length === last.past.length ? last : playedAgain(open, last?.units));
  }
  async function leave() {
    if (!await chain?.leave()) return;
    begun = undefined; heard = Date.now();
    first();
  }
  const ours = () => !chain || (!!begun?.here && now?.world === begun.number);
  /** What Beep is up to in this world. @param {Words} words */
  const beepSays = ({ plans, fewer, more }) => { const { plan = 0, squares = 8 } = begun?.beep ?? {}; return [plans[plan], ...(squares < 8 ? [fewer] : squares > 8 ? [more] : [])].join(' '); };
  /** Says over the board where its world comes from, and leads from a practice game to one that counts. */
  function from() {
    bar.hidden = !chain || waiting;
    if (!chain || waiting) return;
    const says = make('span', '', [ours() ? `${chain.words.chosen} ` : chain.words.practice, ...(ours() ? [make('b', '', [codeOf(now?.world ?? 0)]), ` ${beepSays(chain.words)}`] : [])]);
    if (bar.dataset.says === String(ours()) + now?.world) return;
    bar.dataset.says = String(ours()) + now?.world;
    bar.replaceChildren(make('i', ours() ? 'is-ours' : ''), says, ...(ours() ? [] : [key(chain.words.begin, ask)]));
  }
  /** Before a game: the board of this week's world lies there in the dark, and the chain has not chosen yet. @param {string} [says] what it waits for, or what went wrong @param {boolean} [wrong] */
  function first(says = '', wrong = false) {
    if (!chain) { begin(null); return; }
    const { words } = chain, away = !!begun && !begun.here;
    game?.stop(); game = undefined; now = null; waiting = true;
    const behind = sharedWorld({ view: 'teens', you, state: null, t, calm: true });
    behind.stop();
    behind.el.inert = true;
    const line = make('p', '', [says || (away ? words.elsewhere : words.sign)]);
    line.setAttribute('role', wrong ? 'alert' : 'status');
    const practise = key(words.practise, () => begin(null));
    const keys = wrong ? [key(words.again, onward, 'primary')] : says ? [] : away ? [key(words.leave, leave, 'primary'), practise] : [key(words.begin, ask, 'primary'), practise];
    const card = make('div', 'lantern-first', [make('h2', '', [t('A new world')]), make('p', '', [t('You and Pip against Beep')]), line,
      ...(says || away ? [] : [make('p', '', [words.cost])]), make('div', 'lantern-keys', keys)]);
    field.replaceChildren(make('div', 'lantern-wait', [behind.el, card]));
    from();
  }
  /** The chain's side of the game on the board. @param {Chain} chain @returns {import('./rules/shared-world.js').Moves} */
  const moves = ({ words }) => ({
    draw: async (step, half, squares) => {
      const { drawings } = await play({ do: 'draw', board: step, half, squares: squaresAsText(squares) }), drawing = drawings[step];
      return half ? { choice: drawing.halfSeed, squares: squaresFrom(drawing.added) } : { choice: drawing.seed, squares: squaresFrom(drawing.drawn) };
    },
    grow: async (step) => { await play({ do: 'grow', board: step }); },
    price: () => words.price(begun?.price ?? ''), waits: words.waits,
  });
  /** @param {State | null} state without one, the game begins with the world of this week */
  function begin(state) {
    waiting = false;
    game?.stop();
    const real = chain && begun?.here && state?.world === begun.number;
    game = sharedWorld({ view: 'teens', you, state, t, calm: calm(), ...(real ? { moves: moves(chain) } : {}),
      onState: (next) => { now = next; onState(next); keep(); from(); },
      menu: () => (real ? [key(chain.words.leave, leave)] : []),
      finish: (state) => {
        if (!chain) return null;
        if (!real) return { label: chain.words.begin, press: ask };
        return { label: chain.words.keep, press: async () => {
          const done = await play({ do: 'grow', board: state.step });
          begun = undefined;
          try { localStorage.removeItem(place); } catch { /* it was not kept either */ }
          first();
          await chain.done(done);
        } };
      } });
    field.replaceChildren(game.el);
  }
  const before = kept();
  if (begun && (!before || before.world === begun.number || !before.past.length)) void onward(); else if (before) begin(before); else first();
  addEventListener('pagehide', keep); // with the squares drawn so far
  return {
    el,
    /** What the chain says now: the open game, if there is one. @param {Begun} [open] */
    tell(open) {
      if (!chain || moving || Date.now() - heard < 15000) return; // an older answer may come in after a move
      const other = open?.number !== begun?.number || open?.here !== begun?.here, played = ours() && !waiting;
      if (!other) return;
      begun = open;
      if (played || waiting) { if (begun) void onward(); else first(); } else from();
    },
    /** @param {string} colour */
    recolour(colour) { you = colour; game?.recolour(colour); },
    stop() { removeEventListener('pagehide', keep); keep(); game?.stop(); },
  };
}

/**
 * A world that is on the chain, on the same page (kept-world.js). "fresh" begins a new game.
 * @param {{ look: (root: ShadowRoot) => void, you?: string, t?: import('./rules/board-tools.js').Say, fresh: () => void }} options
 */
export function keptPage({ look, you = MINT, t = plain, fresh }) {
  const { el, page } = night(look), world = keptWorld({ you, t, calm: calm(), fresh });
  page.append(world.el);
  return { ...world, el };
}
