import { el } from './elements.js';
import { t, plain } from './speak.js';
import { store } from './store.js';
import { api } from './api.js';
import { gameGroups, publicNumber, savedFriends } from './gallery-order.js';
import { reusableSession } from './gate.js';

/** @typedef {import('./store.js').Player} Player */
/** @typedef {import('./app.js').Mosaic} Mosaic */
/** @typedef {import('./gallery-order.js').Scope} Scope */

const signs = {
  games: 'M4 5h6v6H4z M14 5h6v6h-6z M4 15h6v5H4z M14 15h6v5h-6z',
  gallery: 'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8h.1',
  players: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
  new: 'M5 12h14M12 5v14',
  login: 'M14 4h6v16h-6 M4 12h12 M11 7l5 5-5 5',
  forum: 'M4 4h16v13h-9l-6 4v-4H3V4z M8 9h8 M8 13h4',
  invite: 'M3 11l18-8-7 18-3-7z M11 14L21 3',
  scores: 'M4 20v-9h5v9 M9 20V4h6v16 M15 20v-6h5v6 M2 20h20',
};
/** @param {keyof typeof signs} id */
function icon(id) {
  return el('span', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${signs[id]}"/></svg>` });
}

/** @param {Player|null} me @param {'games'|'gallery'|'profile'} page @param {()=>void} choose @param {()=>void} register */
export function gameLinks(me, page, choose, register) {
  /** @param {keyof typeof signs} id @param {string} label @param {string} href @param {()=>void} [onclick] */
  const item = (id, label, href, onclick) => el(href ? 'a' : 'button', { type: href ? null : 'button', href: href || null, onclick: onclick || null },
    [icon(id), el('span', { text: label })]);
  const links = el('nav', { class: 'game-links tw:grid tw:grid-cols-2 tw:gap-2 tw:items-stretch tw:min-w-0', 'aria-label': t('The community') }, [
    page === 'gallery' ? item('games', t('Pip’s games'), '#games') : item('gallery', t('Gallery'), '#gallery'),
    page === 'profile' ? null : me ? item('players', t('Your player'), '#players') : item('players', t('Choose player'), '', choose),
    !me ? item('new', t('New player'), '#new') : !reusableSession(me) ? item('login', t('Sign in or register'), '#wallet', register) : null,
    me ? item('forum', t('Forum'), 'forum.html' + (store.slow() ? '?slow=1' : '') + '#room-games') : null,
    me ? item('invite', t('Invite'), '#invite') : null,
    item('scores', t('Leaderboard'), '#leaderboard'),
  ]);
  const count = links.childElementCount;
  links.classList.add(count === 6 ? 'tw:md:grid-cols-6' : count === 5 ? 'tw:md:grid-cols-5' : 'tw:sm:grid-cols-4');
  return links;
}

const friendNotice = () => plain('Friends are public player numbers you save on this device. Nobody is notified.');
/** A friend can be removed even when their last public game is gone.
 * @param {Player} me @param {()=>void} choose @param {()=>void} register */
export function friendsPanel(me, choose, register) {
  const panel = el('div', { class: 'friend-panel' });
  const status = el('p', { class: 'soft', role: 'status' });
  function draw() {
    const ids = [...savedFriends(me.friendNumbers)];
    const list = ids.map(id => el('li', {}, [
      el('bdi', { dir: 'ltr', text: id }),
      el('button', {
        type: 'button', class: 'btn', text: t('Remove friend'), 'aria-label': t('Remove friend') + ' ' + id, onclick: () => {
          if (!panel.isConnected || !store.setFriend(me, id, false)) { status.textContent = t('Could not save your changes on this device.'); return; }
          status.textContent = '';
          draw();
        /** @type {HTMLElement|null} */ (panel.querySelector('button, a'))?.focus();
        }
      })
    ]));
    panel.replaceChildren(el('p', { class: 'soft', text: friendNotice() }),
      list.length ? el('ul', {}, list) : el('p', { text: t('Open a public mosaic and choose Add a friend to see their games here.') }),
      status, gameLinks(me, 'profile', choose, register));
  }
  draw();
  return panel;
}

/** @param {Player|null} me @param {Mosaic} game @param {()=>void} updated */
export function friendControl(me, game, updated) {
  const id = publicNumber(game);
  if (!me || !id || id === me.userId) return null;
  let saved = savedFriends(me.friendNumbers).has(id);
  const label = () => saved ? t('Remove friend') : t('Add a friend');
  const status = el('span', { role: 'status' });
  const toggle = el('button', {
    type: 'button', class: 'btn', text: label(), onclick: () => {
      if (!toggle.isConnected || !store.setFriend(me, id, !saved)) {
        status.textContent = t('Could not save your changes on this device.'); return;
      }
      saved = !saved;
      status.textContent = '';
      toggle.textContent = label();
      updated();
    }
  });
  return el('div', { class: 'friend-control' }, [
    el('div', {}, [el('b', {}, [t('Player number') + ' ', el('bdi', { dir: 'ltr', text: id })]), el('p', { class: 'soft', text: friendNotice() }), status]), toggle,
  ]);
}

/** @param {{me:Player|null, invite:string|null, links:HTMLElement, detail:HTMLElement, reset:()=>void, stopTile:()=>void,
 * tile:(game:Mosaic)=>HTMLElement, open:(game:Mosaic|string)=>void, play:()=>void, choose:()=>void}} opts */
export function gameGallery({ me, invite, links, detail, reset, stopTile, tile, open, play, choose }) {
  const grid = el('div', { class: 'gallery' });
  const note = el('p', { class: 'gallery-status', role: 'status', tabindex: '-1' });
  const empty = el('div', { class: 'gallery-hint' });
  const options = { all: t('All games'), mine: t('Played by me'), friends: t('Friends'), others: t('Other players') };
  /** @type {Scope} */
  let scope = 'all';
  const kinds = new Set(/** @type {string[]} */([]));
  /** @type {Mosaic[]} */
  let online = [];
  let loading = false, failed = false, epoch = 0;
  /** @type {string|null} */
  let cursor = null;
  const deviceOnly = () => kinds.has('device') && kinds.size === 1;
  const sort = /** @type {HTMLSelectElement} */ (el('select', { class: 'gallery-sort', 'aria-label': t('Sort loaded games'), onchange: () => { reset(); draw(); } }, [
    el('option', { value: 'newest', text: t('Newest first') }), el('option', { value: 'oldest', text: t('Oldest first') }),
    el('option', { value: 'generations', text: t('Most generations') }),
  ]));
  const more = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'btn gallery-more', onclick: () => read(false) }));
  const tabs = el('div', { class: 'gallery-tabs tw:grid tw:grid-cols-2 tw:md:grid-cols-4 tw:gap-1.5', role: 'group', 'aria-label': t('Show games from') });
  for (const key of /** @type {Scope[]} */ (Object.keys(options))) {
    tabs.append(el('button', {
      type: 'button', 'data-scope': key, onclick: () => {
        scope = key; reset(); draw();
      }
    }));
  }
  /** @param {string} key @param {string} label */
  function source(key, label) {
    const btn = el('button', {
      type: 'button', 'aria-pressed': 'false', text: label, onclick: () => {
        if (kinds.has(key)) kinds.delete(key); else kinds.add(key);
        btn.setAttribute('aria-pressed', String(kinds.has(key)));
        reset(); read(true);
      }
    });
    return btn;
  }
  const filters = el('div', { class: 'filters gallery-tools' }, [
    tabs, el('div', { class: 'gallery-sources tw:grid tw:grid-cols-3 tw:gap-2 tw:items-stretch', role: 'group', 'aria-label': t('Filters') }, [
      source('device', t('This device')), source('public', t('Public profile')), source('crypto', t('Crypto profile')),
      el('label', {}, [el('span', { text: t('Sort loaded games') }), sort])
    ])
  ]);
  const plus = el('button', { type: 'button', class: 'gallery-add', onclick: play }, [icon('new'), el('strong', { text: t('New game') })]);
  /** @type {Map<string,HTMLElement>} */
  const items = new Map();
  function draw() {
    const local = me && (!kinds.size || kinds.has('device')) ? me.games : [];
    const friends = savedFriends(me?.friendNumbers);
    const rows = gameGroups(/** @type {Mosaic[]} */(local), online, me?.userId, friends, sort.value);
    const visible = rows.filter(row => scope === 'all' || scope === row.scope);
    for (const tab of tabs.children) {
      const key = /** @type {Scope} */ (tab.getAttribute('data-scope'));
      const count = key === 'all' ? rows.length : rows.filter(r => r.scope === key).length;
      tab.setAttribute('aria-pressed', String(scope === key));
      tab.replaceChildren(options[key], el('span', { 'aria-hidden': 'true', text: String(count) }));
    }
    // A public page can arrive while a local tile or its replay button has
    // focus. Remember the control at redraw time, even on a failed request.
    const focused = document.activeElement;
    const activeId = grid.contains(focused) ? [...items].find(([, item]) => item.contains(focused))?.[0] : null;
    const replay = focused?.classList.contains('tile-play');
    stopTile();
    items.clear();
    grid.replaceChildren(plus, ...visible.map(row => {
      const item = tile(row.game);
      item.dataset.group = row.scope;
      items.set(row.game.id, item);
      item.append(el('small', { class: 'gallery-by', text: options[row.scope] }));
      return item;
    }));
    const locked = !me && (scope === 'mine' || scope === 'friends');
    const help = scope === 'friends' && me && !friends.size;
    const message = locked ? t('Choose player') : help ? t('Open a public mosaic and choose Add a friend to see their games here.')
      : loading || failed || visible.length ? '' : cursor ? t('No matches in the games loaded so far.') : t('No games here yet.');
    // Keep the hint buttons in place if the same prompt is still visible.
    empty.hidden = !locked && !help;
    if (empty.hidden) empty.replaceChildren();
    else if (!empty.firstChild && locked) empty.append(el('button', { class: 'btn', type: 'button', onclick: choose, text: message }), el('a', { class: 'btn', href: '#new', text: t('New player') }));
    else if (!empty.firstChild && help) empty.append(el('p', { text: message }), el('button', {
      type: 'button', class: 'btn', text: t('All games'), onclick: () => {
        const all = /** @type {HTMLElement} */ (tabs.firstElementChild);
        all.click();
        all.focus();
      }
    }));
    if (loading) note.textContent = t('Loading the gallery…');
    else if (failed) note.textContent = t('Offline. You can still play on this device.');
    else note.textContent = empty.hidden && message ? message : options[scope] + ' · ' + visible.length;
    more.hidden = locked || !!help || (!cursor && !failed);
    more.setAttribute('aria-disabled', String(loading));
    more.textContent = failed ? t('Try again') : t('Show more');
    if (focused === plus) plus.focus();
    else if (activeId) refocus(activeId, false, replay);
  }
  /** @param {boolean} fresh */
  async function read(fresh) {
    if (!fresh && (loading || (!failed && !cursor))) return;
    if (fresh) { online = []; cursor = null; }
    const current = ++epoch;
    const before = new Set(items.keys());
    failed = false;
    loading = !deviceOnly();
    if (fresh) draw();
    else {
      note.textContent = t('Loading the gallery…');
      more.setAttribute('aria-disabled', 'true');
    }
    if (!loading) return;
    try {
      const page = await api.listMosaics(cursor, [...kinds].filter(k => k !== 'device'));
      if (epoch !== current || !grid.isConnected || store.current() !== me) return;
      online.push(...page.mosaics);
      cursor = page.next;
    } catch { if (epoch !== current || !grid.isConnected || store.current() !== me) return; failed = true; }
    const move = !fresh && document.activeElement === more;
    loading = false;
    draw();
    if (move && !failed) {
      const first = [...items.keys()].find(id => !before.has(id));
      if (first) refocus(first, false);
      else if (more.hidden) note.focus();
    }
  }
  const invitation = me && invite && /^L-[A-Z2-9]{6}$/.test(invite) ? el('button', {
    type: 'button', class: 'btn', text: t('Game from an invitation'),
    onclick: () => open(invite)
  }) : null;
  /** @param {string} id @param {boolean} invited */
  function refocus(id, invited, replay = false) {
    const target = invited ? invitation : items.get(id)?.querySelector(replay ? '.tile-play:not([hidden])' : '.tile-open');
    if (target instanceof HTMLElement) target.focus();
    else note.focus();
  }
  // Content can have been moderated or withdrawn since this page was loaded.
  /** @param {string} id @param {Mosaic|null} latest */
  function updatePublic(id, latest) {
    const row = online.find(game => game.id === id);
    if (!row) return;
    if (!latest) online = online.filter(game => game.id !== id);
    else if (row.name !== latest.name || row.userId !== latest.userId) {
      row.name = latest.name;
      row.userId = latest.userId;
    } else return;
    draw();
  }
  function unavailable() {
    note.textContent = t('The check could not run right now. Try again later.');
    note.focus();
  }
  const page = el('div', { class: 'column game-gallery' }, [
    el('header', { class: 'gallery-head tw:grid tw:items-center tw:gap-3 tw:sm:gap-4' }, [el('div', {}, [el('p', { class: 'kicker', text: t('The Game of Life') }), el('h1', { text: t('Gallery') }), el('div', { class: 'pl-land', 'aria-hidden': 'true' })]), links]),
    invitation, filters, detail, note, grid, empty, more,
  ]);
  read(true);
  return { page, draw, refocus, updatePublic, unavailable };
}
