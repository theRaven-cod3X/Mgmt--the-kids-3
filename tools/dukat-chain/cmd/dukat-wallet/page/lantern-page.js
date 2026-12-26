// The lantern game with its own page around it, for the wallet's game page and for the desktop app. The game is the
// website's (rules/shared-world.js). The colours, letters and keys are those of the page it was made on, whatever this
// one looks like: a shadow root keeps the two apart.
import { MINT } from './palette.js';
import { freshWorld, placeAsText, placeFrom, sharedWorld } from './rules/shared-world.js';
import { gameAsText, WORLDS } from './rules/world-seed.js';

/**
 * @typedef {import('./rules/shared-world.js').SharedState} State
 * @typedef {NonNullable<ReturnType<typeof gameAsText>>} Game what the chain needs to play a finished game again
 */
/**
 * "look" gives the root its styles. The game that is being played is kept under "place" in this browser. "finish" is the
 * main key at the end of a whole game: its label, and what it does with the game. When that says true, a new world begins.
 * @param {{ look: (root: ShadowRoot) => void, place: string, you?: string, t?: import('./rules/board-tools.js').Say, onState?: (state: State) => void, finish?: { label: string, press: (game: Game, event: Event) => Promise<boolean> } }} options
 */
export function lanternPage({ look, place, you = MINT, t, onState = () => {}, finish }) {
  const el = document.createElement('div'), root = el.attachShadow({ mode: 'open' }), page = document.createElement('div');
  page.className = 'lantern-page';
  page.dir = document.documentElement.dir || 'ltr';
  look(root);
  root.append(page);
  /** @type {ReturnType<typeof sharedWorld> | undefined} */
  let game;
  /** @type {State | null} */
  let now = null;
  function keep() {
    if (!now || now.mode === 'think' || now.mode === 'watch') return;
    try { localStorage.setItem(place, placeAsText(now)); } catch { /* no room: the game lasts until the window is closed */ }
  }
  const kept = () => { try { return placeFrom(localStorage.getItem(place)); } catch { return null; } };
  /** @param {State | null} state without one, the game begins with the world of this week */
  function begin(state) {
    game?.stop();
    game = sharedWorld({ view: 'teens', you, state, ...(t && { t }), calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onState: (next) => { now = next; onState(next); keep(); },
      finish: (done) => {
        const played = finish && gameAsText(done);
        return played ? { label: finish.label, press: async (/** @type {Event} */ event = new Event('click')) => {
          if (await finish.press(played, event)) begin(freshWorld(Math.floor(Math.random() * WORLDS)));
        } } : null;
      } });
    page.replaceChildren(game.el);
  }
  begin(kept());
  addEventListener('pagehide', keep); // with the squares drawn so far
  return {
    el,
    /** @param {string} colour */
    recolour(colour) { you = colour; game?.recolour(colour); },
    stop() { removeEventListener('pagehide', keep); keep(); game?.stop(); },
  };
}
