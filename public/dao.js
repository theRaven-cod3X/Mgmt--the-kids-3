// The guide never opens a session or a wallet. A fragment selects reading material only.
import { setupCouncil } from './council.js';
import { setupPilot } from './pilot.js';
import { SEATS, tally } from './governance.js';
import { GENESIS, genesisPools, formatDukat } from './economy.js';
import { ROOMS } from './rooms.js';
import { COMMUNITY_OPEN, SITES } from './config.js';
import { el } from './elements.js';
import { showViews } from './page-views.js';
import { applyReadingView, setupFlights } from './views.js';

const music = SEATS.findIndex(s => s.key === 'music');
const sections = ['overview', 'assembly', 'senate', 'founder', 'treasury', 'validators', 'constitution', 'identity', 'wallet', 'membership', 'office', 'directory'];
/** The rooms whose exercises have screens of their own (page-views.js). @type {Record<string, string>} */
const screens = { practice: 'assembly', election: 'senate', meeting: 'senate', change: 'constitution', training: 'validators', contribution: 'validators',
  limits: 'treasury', team: 'treasury', simulator: 'treasury', milestone: 'treasury' };

/** @param {string} fragment */
export function pageFor(fragment) {
  const name = fragment.slice(1);
  const seat = SEATS.findIndex(s => name === 'senate-' + s.key);
  return { section: seat >= 0 ? 'senate' : sections.includes(name) ? name : Object.hasOwn(screens, name) ? screens[name] : 'overview', index: seat < 0 ? music : seat };
}

/** @param {string} choice */
export function practiceCount(choice) {
  const votes = { yes: 12 + Number(choice === 'yes'), no: 8 + Number(choice === 'no'), abstain: 2 + Number(choice === 'abstain') };
  return { ...votes, ...tally('ordinary', votes, 200) };
}

/** @param {string} key @param {boolean} large */
export function fieldPaths(key, large) {
  const field = SEATS.some(s => s.key === key) ? key : 'music';
  const query = large ? '?slow=1' : '';
  return { forum: 'forum.html' + query + '#room-' + field, wiki: 'wiki.html' + query + '#field-' + field,
    seat: 'senator-' + field + '.html' + query };
}

/** @param {string} id */
function node(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error('Missing DAO element ' + id);
  return found;
}

function guide() {
  const large = applyReadingView();
  setupFlights(true);
  const head = document.querySelector('h1');
  const picker = /** @type {HTMLSelectElement} */ (node('field'));
  const seats = node('seats');
  let selected = music;
  const menu = node('sections');
  const nav = menu.querySelectorAll('a');
  const daoLink = document.querySelector('.pip-sites [href="#overview"]');
  const walletLink = document.querySelector('.pip-sites [href="#wallet"]');
  const browse = node('browse');
  const expanded = () => browse.getAttribute('aria-expanded') === 'true';
  const collapse = () => browse.setAttribute('aria-expanded', 'false');
  const focusHeading = () => { head?.focus({ preventScroll: true }); window.scrollTo(0, 0); };
  browse.hidden = false;
  browse.onclick = () => browse.setAttribute('aria-expanded', String(!expanded()));
  // Keep the keyboard in the navigation when zoom or rotation hides the focused control.
  // Chromium can drop focus to the body before the media query reports the change,
  // so remember the last focused control as well.
  /** @type {EventTarget | null} */
  let lastFocus = null;
  document.addEventListener('focusin', event => { lastFocus = event.target; });
  // A click on plain text leaves focus on the body on purpose: forget the old control then.
  document.addEventListener('pointerdown', () => { lastFocus = null; }, true);
  /** @param {(target: Node) => boolean} test */
  const focusWas = test => {
    const now = document.activeElement;
    if (now && now !== document.body) return test(now);
    return lastFocus instanceof Node && test(lastFocus);
  };
  matchMedia('(max-width: 64rem)').addEventListener('change', event => {
    collapse();
    if (event.matches && focusWas(target => menu.contains(target))) browse.focus();
    if (!event.matches && focusWas(target => target === browse)) Array.from(nav).find(a => a.hasAttribute('aria-current'))?.focus();
  });
  browse.closest('header')?.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded()) { collapse(); browse.focus(); }
  });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target instanceof Element && event.target.closest('a');
    if (!link || !link.closest('header, .pip-sites, footer')) return;
    collapse();
    // A section picked from the whole list is on this page, under the list.
    const list = link.closest('[popover]');
    if (list instanceof HTMLElement && link.getAttribute('href')?.startsWith('#')) list.hidePopover();
    // Reselecting the current fragment skips hashchange and would jump below the heading.
    if (link.getAttribute('href') === location.hash) {
      event.preventDefault();
      focusHeading();
    }
  });
  const skip = document.querySelector('a.skip');
  skip?.addEventListener('click', event => {
    event.preventDefault();
    collapse();
    head?.focus();
    head?.scrollIntoView({ block: 'start' });
  });
  if (large) node('size').textContent = 'Standard text';
  SEATS.forEach((seat, i) => {
    const outer = i < 18;
    const theta = 2 * Math.PI * (outer ? i / 18 : (i - 18 + .25) / 9);
    const radius = outer ? 41.7 : 24.5;
    const label = (i + 1).toString().padStart(2, '0') + ' · ' + seat.name;
    const link = el('a', { text: label.slice(0, 2), href: '#senate-' + seat.key, 'aria-label': label, title: label });
    link.style.left = (50 + radius * Math.sin(theta)) + '%';
    link.style.top = (50 - radius * Math.cos(theta)) + '%';
    seats.append(link);
    picker.add(new Option(label, seat.key));
  });
  const desks = Array.from(seats.querySelectorAll('a'));
  picker.closest('label')?.removeAttribute('hidden');
  picker.onchange = () => { location.hash = 'senate-' + picker.value; };
  seats.addEventListener('keydown', event => {
    // On the compact grid, Up and Down stay in the same column.
    const columns = getComputedStyle(desks[0]).position === 'absolute' ? 1 :
      getComputedStyle(seats).gridTemplateColumns.split(' ').length;
    const moves = new Map([['ArrowLeft', -1], ['ArrowUp', -columns], ['ArrowRight', 1], ['ArrowDown', columns],
      ['Home', -selected], ['End', desks.length - 1 - selected]]);
    const step = moves.get(event.key);
    if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const target = selected + step;
    if (columns > 1 && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (target >= 0 && target < desks.length) desks[target].click();
    } else desks[(desks.length + target) % desks.length].click();
  });

  function show() {
    const { section, index } = pageFor(location.hash);
    const focused = document.activeElement;
    const inside = section === 'senate' && (focused === picker || seats.contains(focused));
    const screen = Object.hasOwn(screens, location.hash.slice(1));
    if (location.hash.startsWith('#senate-')) selected = index;
    const seat = SEATS[selected];
    const paths = fieldPaths(seat.key, large);
    collapse();
    menu.querySelector('[href^="#senate"]')?.setAttribute('href', '#senate-' + seat.key);
    node('forum').setAttribute('href', paths.forum);
    node('wiki').setAttribute('href', paths.wiki);
    node('size').setAttribute('href', (large ? '?slow=0' : '?slow=1') + (section === 'senate' ? '#senate-' + seat.key : '#' + section));
    for (const id of sections) node(id).hidden = id !== section;
    for (const a of nav) {
      if (a.getAttribute('href') === '#' + section || (section === 'senate' && a.getAttribute('href')?.startsWith('#senate-'))) {
        a.setAttribute('aria-current', 'page');
        if (!inside) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      else a.removeAttribute('aria-current');
    }
    if (section === 'wallet') {
      daoLink?.setAttribute('aria-current', 'true'); // the bar on a phone has no Wallet of its own
      walletLink?.setAttribute('aria-current', 'location');
    } else {
      walletLink?.removeAttribute('aria-current');
      daoLink?.setAttribute('aria-current', 'page');
    }
    for (const a of document.querySelectorAll('.pip-shelf a')) {
      if (a.getAttribute('href') === '#' + section) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    const label = node(section).getAttribute('aria-label') || 'Overview';
    if (skip) skip.textContent = 'Skip to ' + label;
    // Use the selected Senate field for sequential reading, just as in the section menu.
    const current = sections.indexOf(section);
    node('neighbors').replaceChildren(...[-1, 1].map(step => {
      const target = sections[(current + step + sections.length) % sections.length];
      const href = target === 'senate' ? '#senate-' + seat.key : '#' + target;
      return el('a', { href }, [el('small', { text: step < 0 ? '← Previous' : 'Next →' }),
        node(target).getAttribute('aria-label')]);
    }));
    document.title = label + ' · Pip DAO';
    document.body.toggleAttribute('data-room', section !== 'overview');
    if (head) head.textContent = label;
    if (section === 'senate') {
      picker.value = seat.key;
      desks.forEach((a,i) => {
        a.tabIndex = i === selected ? 0 : -1;
        if (i === selected) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
      node('seat').replaceChildren(
        el('p', { class: 'eyebrow', text: `Seat ${selected + 1} of ${SEATS.length}` }),
        el('h2', { text: seat.name }),
        el('p', { text: seat.patron ? 'Mythological patron · ' + seat.patron : 'A field represented by one adult.' }),
        el('blockquote', { text: seat.key === 'music' ? 'Pip asks · Could Replay bring back the same words without moving the board?' : 'Pip asks · ' + ROOMS[seat.key].ask }),
        el('div', { class: 'row' }, [el('a', { href: paths.forum, text: 'Field room', class: 'action' }),
          el('a', { href: paths.seat, text: 'Seat details' }),
          el('a', { href: paths.wiki, text: 'Field wiki' }),
          seat.key === 'music' ? el('a', { href: '#practice', text: 'Practice vote' }) : null]));
    }
    if (!screen) showViews(section);
    if (inside) {
      if (focused !== picker) {
        desks[selected].focus({ preventScroll: true });
        desks[selected].scrollIntoView({ block: 'nearest' });
      }
    }
    else if (!screen && !focused?.closest('.view-row')) focusHeading(); // a screen inside a room starts at its own row of links
  }
  window.addEventListener('hashchange', show);
  show();
  // Initial fragment scrolling can otherwise hide the mobile heading and controls.
  if (location.hash) window.addEventListener('load', () => {
    // Reaching the fragment also takes the focus from the heading, so the page itself can hold it here.
    if (!Object.hasOwn(screens, location.hash.slice(1)) && (document.activeElement === head || document.activeElement === document.body)) focusHeading();
  }, {once:true});
  setupCouncil();
  setupPilot();
  showViews(Object.hasOwn(screens, location.hash.slice(1)) ? undefined : pageFor(location.hash).section);

  const ballot = node('ballot');
  ballot.hidden = false;
  function count() {
    const v = practiceCount(ballot.querySelector('input:checked')?.getAttribute('value') || 'none');
    node('result').textContent = `${v.yes} yes · ${v.no} no · ${v.abstain} abstain. ${(100 * v.turnout).toFixed(1)}% of 200 eligible, awake members took part. ${v.passed ? 'This example would pass.' : 'This example would fail.'}`;
  }
  ballot.addEventListener('change', count);
  count();
  const pools = genesisPools();
  for (const pool of /** @type {const} */ (['treasury','team'])) {
    node('pools').append(el('div', {}, [el('strong', { text: pool + ' · ' + GENESIS.shares[pool] / 100 + '%' }),
      el('span', { text: formatDukat(pools[pool]) })]));
  }
  const signers = node('signers');
  signers.hidden = false;
  for (let i = 1; i <= 5; i++) signers.append(el('label', {}, [el('input', { type: 'checkbox', 'aria-label': 'Sample signer ' + i }), ' ' + i]));
  function threshold() {
    const n = signers.querySelectorAll(':checked').length;
    node('threshold').textContent = `${n} of 5 selected. ${n >= 3 ? 'Sample threshold met.' : 'Three approvals needed.'}`;
  }
  signers.addEventListener('change', threshold);
  threshold();

  for (const [label, root] of [['Crossroads','malign.io'],['Garden · under 13','malign.me'],
    ['Workshop · ages 13–17','malign.tech'],['Shop entrance','malign.shop'],['Adult game · 18+','gameoflife.digital']]) {
    const hosts = [root, 'www.' + root, 'raven.' + root];
    if (['malign.io','malign.shop'].includes(root)) hosts.push(...['kids','teens','adults'].map(prefix => prefix + '.' + root));
    else hosts.push('shop.' + root);
    if (root === 'gameoflife.digital') hosts.push('crypto.' + root, 'dao.' + root);
    node('sites').append(el('details', {}, [el('summary', { text: label }), ...hosts.map(host =>
      el('a', { href: 'https://' + host + '/', rel: 'noreferrer', text: host }))]));
  }
  node('sites').append(el('details', {}, [el('summary', { text: 'Adult community · 18+' }),
    ...[SITES.forum, SITES.wiki].map(site => COMMUNITY_OPEN
      ? el('a', { href: site, text: new URL(site).hostname, rel: 'noreferrer' })
      : el('p', { text: new URL(site).hostname + ' · closed' }))]));
}

if (typeof document !== 'undefined') guide();
