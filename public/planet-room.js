// The planet of a finished shared world, and the ones this player has named before. From far away it is a cube with the
// sea all around (planet-cube.js), and on the map one can look closer (planet-map.js). A planet gets a name and is kept
// where the page says (`shelf`): on this device, or on the game account of an adult who has signed in. On the blockchain a
// planet is named in the wallet's own pages (docs/JOINED-MAP.md). This file sends nothing itself.
import { PLANET, VIEW, look, painted, planetOf, planetView } from './planet-map.js';
import { planetName, readyName } from './planet-atlas.js';
import { planetCube } from './planet-cube.js';
import { rudeText } from './nickname.js';
import { MOST_PLANETS, readPlanets } from './saved-planets.js';

/** @typedef {import('./saved-planets.js').PlanetShelf} PlanetShelf */
/**
 * @param {object} options
 * @param {(text: string, values?: Record<string, string | number>) => string} options.t
 * @param {PlanetShelf | null} options.shelf without one a planet can only be looked at
 * @param {boolean} options.calm
 * @param {(label: string, press: () => void, cls?: string) => HTMLButtonElement} options.button
 * @param {{ board: Uint8Array, cover: CanvasImageSource, ink: (cell: number) => string, intro: Node[] } | null} options.own the finished world, or null to look at the planets kept so far
 * @returns {{ el: HTMLElement, side: Node[], stop: () => void }}
 */
export function planetRoom({ t, shelf, calm, button, own }) {
  const seed = own ? planetOf(own.board) : '';
  let shown = seed, flat = false, over = false, listed = false;
  /** @type {import('./saved-planets.js').SavedPlanet[]} */
  let list = [];
  /** @type {ReturnType<typeof planetView> | null} */
  let map = null;
  let clock = 0;
  const p = (/** @type {string} */ text, cls = 'sw-small') => { const n = document.createElement('p'); n.className = cls; n.textContent = text; return n; };

  // ---------- the picture ----------
  const el = document.createElement('div'), desk = document.createElement('div'), frame = document.createElement('div'), globe = document.createElement('div'), canvas = document.createElement('canvas');
  el.className = 'sw-room'; desk.className = 'sw-desk'; frame.className = 'sw-frame'; globe.className = 'sw-globe sw-space';
  canvas.className = 'sw-cube'; canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('Your planet from far away. The arrow keys turn it.'));
  globe.append(canvas); frame.append(globe); desk.append(frame);
  const cube = planetCube(canvas, { calm: () => calm, onTap: () => {} });
  /** @type {Map<string, { n: number, data: Uint8ClampedArray }>} */
  const pictures = new Map();
  const none = [null, null, null, null];
  /** Draws the planet a little at a time, so that the page never stands still. */
  function turnTo() {
    clearTimeout(clock);
    const wanted = shown, known = pictures.get(wanted);
    cube.show(known || null, none);
    if (known || !wanted) return;
    const work = look(wanted, 0, 0, VIEW, PLANET / VIEW);
    const on = () => {
      const now = work.next();
      if (!now.done) { clock = window.setTimeout(on, 0); return; }
      const dots = painted(now.value), picture = { n: dots.width, data: dots.data };
      pictures.set(wanted, picture);
      if (!over && wanted === shown) cube.show(picture, none);
    };
    on();
  }
  function show() {
    map?.stop(); map = null;
    if (flat && shown) {
      map = planetView({ t, calm, label: nameOf(shown) || t('Your planet'), button: (label, press) => button(label, press), ...(own && shown === seed ? { board: own.board, cover: own.cover, ink: own.ink } : { seed: shown }) });
      el.replaceChildren(map.el);
    } else { el.replaceChildren(desk); turnTo(); }
    /** @type {HTMLElement} */ (turn.firstElementChild || turn).textContent = flat ? t('See it from far away') : t('See the map');
    hint.textContent = flat ? t('Tap the map to look closer.') : t('Drag to turn it.');
    for (const n of own?.intro || []) if (n instanceof HTMLElement) n.hidden = !flat || shown !== seed;
    hello.hidden = !own || flat || shown !== seed;
    turn.hidden = hint.hidden = !shown;
  }
  const turn = button('', () => { flat = !flat; show(); }), hint = p(''), hello = p(t('Your world is a planet now, with the sea all around.'));

  // ---------- its name ----------
  const nameOf = (/** @type {string} */ of) => list.find((one) => one.seed === of)?.name;
  const title = document.createElement('h3'), form = document.createElement('form'), label = document.createElement('label'), field = document.createElement('input'), keys = document.createElement('div');
  const wrong = p('', 'sw-wrong'), said = p('', 'sw-kept'), kept = document.createElement('div');
  let tries = 0;
  form.className = 'sw-name'; keys.className = 'sw-row'; kept.className = 'sw-planets';
  label.htmlFor = field.id = 'planet-name';
  label.textContent = t('Name your planet');
  Object.assign(field, { maxLength: 24, autocomplete: 'off', spellcheck: false, value: seed ? readyName(seed) : '' });
  wrong.id = 'planet-wrong'; wrong.setAttribute('role', 'alert'); wrong.hidden = true;
  said.setAttribute('role', 'status');
  const save = button(t('Save'), () => {}, 'primary');
  save.type = 'submit';
  keys.append(button(t('Another name'), () => { field.value = readyName(`${seed} ${++tries}`); refuse(''); }), save);
  form.append(label, field, wrong, keys);
  function refuse(/** @type {string} */ why) {
    wrong.textContent = why; wrong.hidden = !why;
    if (why) { field.setAttribute('aria-invalid', 'true'); field.setAttribute('aria-describedby', wrong.id); field.focus(); } else { field.removeAttribute('aria-invalid'); field.removeAttribute('aria-describedby'); }
  }
  /** Asks the shelf for a change and shows what it holds then. @param {() => ReturnType<PlanetShelf['list']>} change @param {string} [done] */
  async function ask(change, done = '') {
    save.disabled = true;
    try {
      list = readPlanets(await change());
      listed = true;
      if (over) return;
      said.textContent = done;
      write();
    } catch {
      if (!over) said.textContent = t('That did not work. Try again.');
    } finally { save.disabled = false; }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!shelf || save.disabled) return;
    const name = planetName(field.value);
    if (!name) { refuse(t('A name has 2 to 24 letters or numbers.')); return; }
    if (rudeText(name)) { refuse(t('This name could hurt somebody. Please choose another one.')); return; }
    if (list.length >= MOST_PLANETS && !nameOf(seed)) { refuse(t('There is room for {n} planets. Remove one first.', { n: MOST_PLANETS })); return; }
    refuse('');
    ask(() => shelf.save({ seed, name }), shelf.said ? shelf.said(name) : t('{name} is saved on this device.', { name }));
  });
  function write() {
    if (!own && !list.some((one) => one.seed === shown)) shown = list[0]?.seed || '';
    title.textContent = nameOf(shown) || (own || !listed ? t('Your planet') : t('Your planets'));
    form.hidden = !own || !shelf || shown !== seed;
    kept.replaceChildren();
    if (list.length) {
      const head = document.createElement('h4');
      head.textContent = t('Your planets');
      kept.append(head, ...list.map((one) => {
        const row = document.createElement('div'), open = button(one.name, () => { shown = one.seed; said.textContent = ''; write(); show(); }, 'sw-open'), away = button('✕', () => { if (shelf) { const next = shown; ask(() => shelf.remove(one.seed)).then(() => { if (!over && next === one.seed && !own) show(); title.focus({ preventScroll: true }); }); } }, 'sw-away');
        row.className = 'sw-row';
        if (one.seed === shown) open.setAttribute('aria-current', 'true');
        away.setAttribute('aria-label', t('Remove {name}', { name: one.name }));
        row.append(open, away);
        return row;
      }));
    }
    if (own && shown !== seed) kept.append(button(t('Your planet'), () => { shown = seed; write(); show(); }));
  }
  title.tabIndex = -1;
  write(); show();
  if (shelf) ask(() => shelf.list()).then(() => { if (over) return; const name = nameOf(seed); if (name) field.value = name; if (!own) show(); });
  return { el, side: [title, hello, ...(own?.intro || []), hint, turn, form, said, kept], stop: () => { over = true; clearTimeout(clock); map?.stop(); } };
}
