// The player chooses when to read the summary, then whether to read individual
// games. Only the authenticated account response can group games into a world.
import { api } from './api.js';
import { el } from './elements.js';
import { handbookText } from './handbook.js';
import { plain, t } from './speak.js';
import { REPLAY_WORDS, verifyReplay } from './world-replay.js';
import { MAX_LEVEL, sizes } from './life.js';
import { stationWords } from './stations.js';
import { BADGES } from './traits.js';

/** @typedef {import('./api.js').SharedWorld} SharedWorld */
/** @typedef {import('./traits.js').Badge} Badge */
/** @typedef {(facts: import('./traits.js').Facts) => HTMLElement} FactsView */
/** @typedef {{ current: () => boolean, showWallet: boolean, games: readonly import('./store.js').GameRecord[],
 * mosaicCanvas: (levels: string, right: boolean, label: string, cls: string) => HTMLCanvasElement }} CollectionView */
/** @typedef {Awaited<ReturnType<typeof verifyReplay>>} Replay */

/** Root IDs and a strictly increasing generation count are enough to order
 * the server's unbranched previews. Never infer a root from similar boards,
 * a typed address, time or the order in which the games were returned.
 * @param {readonly SharedWorld[]} worlds */
export function revisionPaths(worlds) {
  /** @type {Map<string, number[]>} */
  const groups = new Map();
  /** @type {Map<string, number>} */
  const occurrences = new Map();
  worlds.forEach(({ id, root }, index) => {
    occurrences.set(id, (occurrences.get(id) || 0) + 1);
    if (!root) return;
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)?.push(index);
  });
  for (const [root, path] of groups) {
    path.sort((a, b) => worlds[a].facts.generations - worlds[b].facts.generations);
    if (path.length > MAX_LEVEL + 1 || worlds[path[0]].id !== root || path.some((index, i) => {
      const { id, facts: { generations } } = worlds[index];
      return occurrences.get(id) !== 1 || !Number.isInteger(generations) || generations < 0 ||
        generations > sizes(i).cap || (i > 0 && generations <= worlds[path[i - 1]].facts.generations);
    })) groups.delete(root);
  }
  return groups;
}

// Tiny stamp drawings in the same seven-cell grid. Each symbol also has a
// translated text label and a count, including in monochrome.
const emblems = {
  'empty-sky': ['...#...', '.#.....', '.....#.', '..#....', '......#', '....#..', '.#.....'],
  'still-life': ['.......', '.##.##.', '.##.##.', '.......', '.##.##.', '.##.##.', '.......'],
  heartbeat: ['.......', '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  'still-going': ['....#..', '.....#.', '......#', '#######', '......#', '.....#.', '....#..'],
  methuselah: ['#######', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#####.', '#######'],
  glider: ['..##...', '..##...', '....##.', '....##.', '######.', '######.', '.......'],
  boom: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  wide: ['##...##', '#.#.#.#', '.#...#.', '...#...', '.#...#.', '#.#.#.#', '##...##'],
  mirror: ['#..#..#', '##.#.##', '.#.#.#.', '..#.#..', '.#.#.#.', '##.#.##', '#..#..#'],
  zoo: ['..#.#..', '#.#.#.#', '#.....#', '...#...', '..###..', '.#####.', '.##.##.'],
};

/** @type {Record<Badge, string>} */
const stations = { 'empty-sky': '01', 'still-life': '02', glider: '03', mirror: '04', boom: '05',
  'still-going': '06', heartbeat: '07', zoo: '08', methuselah: '09', wide: '10' };

/** @param {Badge} key */
function stamp(key) {
  const d = emblems[key].map((row, y) => [...row].map((cell, x) => cell === '#' ? 'M'+x+' '+y+'h1v1h-1z' : '').join('')).join('');
  return el('span', { class: 'collection-stamp', 'aria-hidden': 'true',
    html: '<svg viewBox="0 0 7 7" width="21" height="21"><path fill="currentColor" d="'+d+'"/></svg>' });
}

/** @param {import('./api.js').CollectionTotals} profile @param {boolean} wallet */
function summary(profile, wallet) {
  /** @param {string} name @param {number} count */
  const stat = (name, count) => el('div', {}, [el('dt', { text: name }), el('dd', { text: String(count) })]);
  const keys = /** @type {Badge[]} */ (Object.keys(BADGES));
  return el('div', { class: 'collection-summary' }, [
    el('dl', { class: 'collection-totals' }, [
      stat(t('Games shared'), profile.sharedGames), stat(t('Correct predictions'), profile.correctPredictions),
      stat(t('Generations'), profile.generations),
      wallet && profile.crypto.linked ? stat(t('Games linked to a wallet'), profile.crypto.linkedGames) : null,
    ]),
    el('p', { class: 'small soft', text: t(handbookText('world.collection')) }),
    el('h3', {}, [t('Your badges'), ' ', el('bdi', { dir: 'ltr', text: Object.keys(profile.badges).length+' / '+keys.length })]),
    el('ul', { class: 'collection-stamps' }, keys.map(key => {
      const count = profile.badges[key] || 0;
      const { challenge } = stationWords(stations[key]);
      return el('li', { class: count ? 'collected' : '' }, el('details', {}, [
        el('summary', { 'data-tip': t(handbookText('world.stations')) }, [
          stamp(key), el('span', { text: t(BADGES[key]) }), el('bdi', { dir: 'ltr', text: '×'+count }),
        ]),
        el('p', { class: 'small soft', text: challenge }),
      ]));
    })),
    el('a', { class: 'collection-stations', href: '#stations', 'data-tip': t(handbookText('world.stations')),
      text: t('Pip’s twelve stations') }),
  ]);
}

/** @param {SharedWorld[]} worlds @param {CollectionView} context @param {FactsView} factsView @param {AbortSignal} signal */
function browse(worlds, context, factsView, signal) {
  if (!worlds.length) return el('p', { role: 'status', text: t('No saved world details yet.') });
  const paths = context.showWallet ? revisionPaths(worlds) : null;
  /** @type {{path: number[], result: Replay} | null} */
  let last = null;
  let at = 0;
  const card = el('div', { class: 'collection-game', 'aria-live': 'polite', 'aria-atomic': 'true' });
  /** @param {string} text @param {number} direction */
  const move = (text, direction) => el('button', { type: 'button', class: 'btn', text, 'data-tip': t('Shared world details'),
    onclick: () => show(at + direction) });
  const back = move(t('Back'), -1), next = move(t('Next'), 1);
  /** Only the current open card can display its local replay.
   * @param {number[]} path @param {HTMLElement} revisions */
  function replayControl(path, revisions) {
    const tip = plain(handbookText('world.replay'));
    const feedback = el('p', { class: 'small', text: tip });
    const action = el('button', { type: 'button', class: 'btn', text: plain(REPLAY_WORDS.action),
      'data-tip': tip, onclick: check });
    const visible = () => action.isConnected && !action.closest('details:not([open])') &&
      !signal.aborted && context.current();
    async function check() {
      if (!visible() || action.hasAttribute('aria-busy')) return;
      action.setAttribute('aria-busy', 'true');
      try {
        const result = await verifyReplay(path.map(i => worlds[i]), context.games);
        if (!visible()) return;
        last = { path, result };
        draw(result);
      } catch {
        if (visible()) feedback.textContent = plain(REPLAY_WORDS.mismatch);
      } finally {
        action.removeAttribute('aria-busy');
        if (visible() && document.activeElement === action) feedback.scrollIntoView({ block: 'nearest' });
      }
    }
    /** @param {Replay} result */
    function draw(result) {
      if (result.status !== 'matched') {
        feedback.textContent = plain(REPLAY_WORDS[result.status]);
        return;
      }
      const buttons = revisions.querySelectorAll('button');
      const pictures = result.frames.map(({ levels }, i) => {
        const right = context.games.find(g => g?.id === worlds[path[i]].id)?.right === true;
        return context.mosaicCanvas(levels, right, plain('Your mosaic'), 'collection-picture');
      });
      buttons.forEach((button, i) => {
        button.querySelector('canvas')?.remove();
        button.prepend(pictures[i]);
      });
      revisions.classList.add('with-pictures');
      feedback.textContent = plain(result.confirmed ? REPLAY_WORDS.confirmed : REPLAY_WORDS.limited);
    }
    if (last?.path === path) draw(last.result);
    return el('div', { class: 'collection-replay' }, [action, feedback]);
  }
  /** @param {number} index */
  function show(index) {
    if (index < 0 || index >= worlds.length) return;
    at = index;
    const { id, facts, root } = worlds[index];
    const path = root && paths?.get(root);
    if (last?.path !== path) last = null;
    card.replaceChildren(el('bdi', { class: 'progress', dir: 'ltr', text: id+' · '+(index+1)+' / '+worlds.length }),
      factsView(facts));
    if (path) {
      const label = t('Revision {n} of {total}', { n: path.indexOf(index) + 1, total: path.length });
      const revisions = el('ol', { class: 'collection-path', 'aria-label': label });
      for (const i of path) {
        const { id, facts } = worlds[i];
        const control = el('button', { type: 'button', 'aria-current': i === at ? 'step' : null,
          'data-tip': t(handbookText('world.revision')), onclick: () => {
            show(i);
            const selected = card.querySelector('button[aria-current]');
            if (selected instanceof HTMLElement) {
              selected.focus({ preventScroll: true });
              card.scrollIntoView({ block: 'start' });
              selected.scrollIntoView({ block: 'nearest' });
            }
          } }, [el('bdi', { dir: 'ltr', text: id }), el('span', { text: t('Generations')+' · '+facts.generations })]);
        revisions.append(el('li', {}, control));
      }
      card.append(el('div', { class: 'collection-path-box' }, [
        el('strong', { text: plain('World NFT preview') }), el('span', { text: label }), revisions,
        replayControl(path, revisions),
        el('p', { class: 'small', text: plain('Wallet preview only. Nothing was minted.') }),
      ]));
    }
    // Keep focus on the last paging button for keyboard and switch users.
    back.setAttribute('aria-disabled', String(at === 0));
    next.setAttribute('aria-disabled', String(at + 1 === worlds.length));
  }
  show(0);
  return el('div', {}, [card, worlds.length > 1 ? el('div', { class: 'actions' }, [back, next]) : null]);
}

/** A read belongs to one open disclosure and one unlocked session.
 * @param {string} session @param {() => CollectionView} snapshot @param {FactsView} factsView
 * @param {AbortSignal} life */
export function collection(session, snapshot, factsView, life) {
  const panel = el('details', { class: 'shared-worlds collection' }, el('summary', {
    text: t('World collection'), 'data-tip': t(handbookText('world.collection')) }));
  const counts = el('div', {}), games = el('div', {});
  const details = el('details', { class: 'collection-details' }, [el('summary', {
    text: t('Shared world details'), 'data-tip': t(handbookText('world.revision')) }), games]);
  panel.append(counts, details);
  let context = snapshot();
  panel.addEventListener('toggle', () => {
    if (panel.hasAttribute('open')) context = snapshot();
    else clear();
  }, { signal: life });
  /** @param {HTMLElement} trigger @param {HTMLElement} body @param {(signal: AbortSignal) => Promise<HTMLElement>} read */
  function section(trigger, body, read) {
    /** @type {AbortController | null} */
    let pending = null;
    const visible = () => panel.isConnected && panel.hasAttribute('open') && trigger.hasAttribute('open') &&
      !panel.closest('details:not([open])') && context.current() && !life.aborted;
    function clear() {
      pending?.abort();
      pending = null;
      body.replaceChildren();
    }
    async function load() {
      clear();
      if (!visible()) return;
      pending = new AbortController();
      const { signal } = pending;
      body.append(el('p', { role: 'status', text: t('Loading the gallery…') }));
      try {
        const result = await read(signal);
        if (!signal.aborted && visible()) body.replaceChildren(result);
      } catch {
        if (!signal.aborted && visible()) body.replaceChildren(el('button', { class: 'btn', type: 'button',
          text: t('Try again'), 'data-tip': t('Try again'), onclick: load }));
      }
    }
    trigger.addEventListener('toggle', load, { signal: life });
    return clear;
  }
  const hideTotals = section(panel, counts, async signal => summary(await api.gamingProfile(session, signal), context.showWallet));
  const hideGames = section(details, games, async signal => {
    const view = context;
    const { worlds } = await api.accountWorlds(session, signal, view.showWallet);
    return browse(worlds, view, factsView, signal);
  });
  function clear() {
    panel.removeAttribute('open');
    details.removeAttribute('open');
    hideTotals();
    hideGames();
  }
  // The account accordion, storage events and leaving the page also hide this view.
  queueMicrotask(() => {
    const parent = panel.parentElement?.closest('details');
    parent?.addEventListener('toggle', () => { if (!parent.hasAttribute('open')) clear(); }, { signal: life });
  });
  const invalidate = () => { if (!context.current()) clear(); };
  window.addEventListener('storage', invalidate, { signal: life });
  window.addEventListener('daochange', invalidate, { signal: life });
  life.addEventListener('abort', clear, { once: true });
  return panel;
}
