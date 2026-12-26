// The lantern game with its own page around it, for the wallet's game page and for the desktop app. The game is the
// website's (rules/shared-world.js). The colours, letters and keys are those of the page it was made on, whatever this
// one looks like: a shadow root keeps the two apart.
import { keptWorld } from './kept-world.js';
import { MINT } from './palette.js';
import { freshWorld, placeAsText, placeFrom, sharedWorld } from './rules/shared-world.js';
import { codeOf, gameAsText } from './rules/world-seed.js';

/**
 * @typedef {import('./rules/shared-world.js').SharedState} State
 * @typedef {NonNullable<ReturnType<typeof gameAsText>>} Game what the chain needs to play a finished game again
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
 * "look" gives the root its styles. The game that is being played is kept under "place" in this browser. "finish" is the
 * main key at the end of a whole game: its label, and what it does with the game. When that says true, the game is over.
 *
 * With "chain", the chain chooses the world, and how Beep plays in it: "begin" signs for a new game and gives both, or
 * nothing if nobody signed. "begun" is the game that is open there now. In any other world one can only practise.
 * @typedef {{ number: number, beep?: import('./rules/world-rules.js').BeepsWay }} Begun
 * @typedef {{ sign: string, begin: string, practise: string, chosen: string, practice: string, plans: readonly string[], fewer: string, more: string }} Words "plans" says what each of Beep's plans is
 * @param {{ look: (root: ShadowRoot) => void, place: string, you?: string, t?: import('./rules/board-tools.js').Say, onState?: (state: State) => void, finish?: { label: string, press: (game: Game, event: Event) => Promise<boolean> },
 *   chain?: { begun?: Begun, begin: (event: Event) => Promise<Begun | undefined>, words: Words } }} options
 */
export function lanternPage({ look, place, you = MINT, t = plain, onState = () => {}, finish, chain }) {
  const { el, page } = night(look);
  /** @type {ReturnType<typeof sharedWorld> | undefined} */
  let game;
  /** @type {State | null} */
  let now = null;
  let begun = chain?.begun, waiting = false; // on the first page, before a game
  const bar = make('div', 'lantern-from'), field = make('div', '');
  page.append(bar, field);
  function keep() {
    if (!now || now.mode === 'think' || now.mode === 'watch') return;
    try { localStorage.setItem(place, placeAsText(now)); } catch { /* no room: the game lasts until the window is closed */ }
  }
  const kept = () => { try { return placeFrom(localStorage.getItem(place)); } catch { return null; } };
  /** @param {string} label @param {(event: Event) => unknown} press @param {string} [cls] */
  function key(label, press, cls = '') {
    const b = /** @type {HTMLButtonElement} */ (make('button', ('btn ' + cls).trim(), [label]));
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  }
  /** Signs for a new game, unless one is open already. @param {Event} event */
  async function ask(event) {
    const open = begun ?? await chain?.begin(event);
    if (!open) return;
    begun = open;
    if (now?.world !== open.number) begin(freshWorld(open.number, [], open.beep)); // the page may have heard of it already
  }
  const ours = () => !chain || (!!begun && now?.world === begun.number);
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
  /** Before a game: the board of this week's world lies there in the dark, and the chain has not chosen yet. */
  function first() {
    if (!chain) { begin(null); return; }
    game?.stop(); game = undefined; now = null; waiting = true;
    try { localStorage.removeItem(place); } catch { /* it was not kept either */ }
    const behind = sharedWorld({ view: 'teens', you, state: null, t, calm: true });
    behind.stop();
    behind.el.inert = true;
    const card = make('div', 'lantern-first', [make('h2', '', [t('A new world')]), make('p', '', [t('You and Pip against Beep')]), make('p', '', [chain.words.sign]),
      make('div', 'lantern-keys', [key(chain.words.begin, ask, 'primary'), key(chain.words.practise, () => begin(null))])]);
    field.replaceChildren(make('div', 'lantern-wait', [behind.el, card]));
    from();
  }
  /** @param {State | null} state without one, the game begins with the world of this week */
  function begin(state) {
    waiting = false;
    game?.stop();
    game = sharedWorld({ view: 'teens', you, state, t, calm: calm(),
      onState: (next) => { now = next; onState(next); keep(); from(); },
      finish: (done) => {
        if (chain && done.world !== begun?.number) return { label: chain.words.begin, press: (/** @type {Event} */ event = new Event('click')) => { void ask(event); } };
        const played = finish && gameAsText(done);
        return played ? { label: finish.label, press: async (/** @type {Event} */ event = new Event('click')) => {
          if (!await finish.press(played, event)) return;
          begun = undefined;
          first();
        } } : null;
      } });
    field.replaceChildren(game.el);
  }
  const before = kept();
  if (before) begin(before); else if (begun) begin(freshWorld(begun.number, [], begun.beep)); else first();
  addEventListener('pagehide', keep); // with the squares drawn so far
  return {
    el,
    /** What the chain says now: the open game, if there is one. @param {Begun} [open] */
    tell(open) {
      if (!chain || open?.number === begun?.number) return;
      begun = open;
      if (waiting && begun) begin(freshWorld(begun.number, [], begun.beep)); else from();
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
