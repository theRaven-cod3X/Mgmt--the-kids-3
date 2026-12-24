// The Senate's pages: senate.html (the chamber, all 27 seats) and senator-<seat>.html (one seat and its senator).
// The Charter (docs/CHARTER.md, Parts III, VI and VII) is the source of every rule said here; SEATS in governance.js
// gives the seats and patrons, ROOMS in rooms.js the icons. Each page links to the field's room in the forum and to
// the seat in the wiki: the live Discourse and MediaWiki once COMMUNITY_OPEN is true, the previews on this site until
// then (deploy/COMMUNITY.md). The pages are for adults; they keep nothing and send nothing.
//
// One description of each page, as a small tree, serves two readers: scripts/community-demo.mjs writes it as static
// English HTML (it works with no script), and senate-page.js draws it again in the reader's language with t().
import { COMMUNITY_OPEN, SITES } from './config.js';
import { SEATS } from './governance.js';
import { ROOMS } from './rooms.js';

// Every sentence the pages show. scripts/untranslated.mjs lists them for every language, with the seats' names.
export const SENATE_WORDS = Object.freeze({
  // The shared header and reading-size menu of the static pages (scripts/community-demo.mjs), drawn again by senate-page.js.
  more: 'More links',
  guide: 'Guide',
  senateLink: 'Senate',
  patronsLink: 'Patrons',
  map: 'Pip’s map',
  looking: 'Who’s looking?',
  adultsOnly: 'These pages are for adults, 18 and over. Switch the view, and Pip takes you to the matching page:',
  under13: 'under 13',
  teens: '13 to 17',
  youngAdults: 'Young adults',
  from18: '18 to 24',
  rooftop: 'Pip’s rooftop',
  from25: '25 and over',
  slower: 'bigger and slower',
  larger: 'Larger text',
  standard: 'Standard text',
  island: 'To their island of Pip’s map',
  senate: 'The Senate',
  here: 'You are here',
  count: '{n} seats, one for each field of human life',
  lead: 'Each field of human life has one seat, held by one adult member for three years. One person holds at most one seat.',
  decides: 'The Senate proposes, deliberates and explains. The Assembly of all members decides. Nobody has a veto.',
  founding: 'The founding term',
  steers: 'From 25 April 2027 to 25 April 2030 the Founder steers in the Senate’s place, with one vote and no veto. Every seat is open for the first election.',
  seat: 'Seat {n} of {total}',
  patron: 'Patron: {name}',
  senator: 'Senator',
  open: 'Seat open',
  holder: 'Who holds the seat',
  nobody: 'Nobody yet. Nominations for the first Senate open on 26 December 2029, and the elected senator takes this seat on 25 April 2030.',
  duties: 'What the senator does',
  programme: 'Proposes the yearly grant programme for this field. The Assembly votes on it.',
  opinion: 'Has up to 21 days to publish an opinion with reasons on each proposal. Then the vote opens anyway.',
  interest: 'Declares any interest in a proposal and stays out of that deliberation.',
  vote: 'Has one vote in the Assembly, like every member, and no veto.',
  apart: 'Runs no validator and receives no grant while in office.',
  stand: 'How to stand',
  endorse: 'Any adult member may stand for one seat with ten endorsements.',
  ballot: 'Members vote by secret ballot for 21 days, with a seven-day runoff if needed.',
  term: 'A senator serves three years, at most two terms in a row. The Assembly can recall a senator by a two-thirds vote.',
  talk: 'Talk and read',
  room: 'The field’s forum room',
  rooms: 'All forum rooms',
  wikiSeat: 'This seat in the wiki',
  wikiSeats: 'All seats in the wiki',
  charter: 'The Senate in the Charter',
  hubSeat: 'This seat in the DAO hub',
  hub: 'The Senate in the DAO hub',
  patronPage: 'The patron’s page',
  patrons: 'The patrons',
  previews: 'The live forum and wiki open soon. Until then, these links lead to the previews on this site.',
  footer: 'A senator is a member who serves, not a ruler. Nothing on this page is sent anywhere.',
});

/**
 * A page part: a tag, its attributes and what it holds. Text is always text: no part is ever read as HTML.
 * @typedef {{ tag: string, attrs: Record<string, string>, kids: Part[] }} Element
 * @typedef {Element | string} Part
 */
/** @param {string} tag @param {Record<string, string | null | undefined>} [attrs] @param {(Part | null | undefined | false)[]} kids @returns {Element} */
export function h(tag, attrs = {}, ...kids) {
  /** @type {Record<string, string>} */
  const kept = {};
  for (const [k, v] of Object.entries(attrs)) if (v != null) kept[k] = v;
  return { tag, attrs: kept, kids: /** @type {Part[]} */ (kids.filter((k) => k !== null && k !== undefined && k !== false)) };
}

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** @param {Part} part @returns {string} */
export const toHtml = (part) => typeof part === 'string' ? esc(part)
  : `<${part.tag}${Object.entries(part.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${part.kids.map(toHtml).join('')}</${part.tag}>`;

/** The seat's page. @param {string} key */
export const senatorFile = (key) => `senator-${key}.html`;

/**
 * Where a seat's links lead: the live forum and wiki when the community is open, the previews on this site until then.
 * @param {string | null} key a seat, or null for the whole Senate @param {boolean} [open]
 */
export function senateLinks(key, open = COMMUNITY_OPEN) {
  const seats = `${SITES.wiki}/wiki/Guide/The_Senate%27s_27_seats`;
  return open
    ? { room: key ? `${SITES.forum}/c/room-${key}` : `${SITES.forum}/categories`, wiki: seats, charter: `${SITES.wiki}/wiki/Charter/Part_III`,
        hub: key ? `dao.html#senate-${key}` : 'dao.html#senate' }
    : { room: key ? `forum.html#room-${key}` : 'forum.html#rooms', wiki: key ? `wiki.html#field-${key}` : 'wiki.html#seats', charter: 'wiki.html#charter',
        hub: key ? `dao.html#senate-${key}` : 'dao.html#senate' };
}

/** @typedef {(text: string, values?: Record<string, string | number>) => string} Say */
/** English, with the same {name} filling as t(). @type {Say} */
export const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));

const W = SENATE_WORDS;
/** The land under the title, a picture for the eyes only. */
const LAND = h('div', { class: 'pl-land', 'aria-hidden': 'true' });
/** @param {string} href @param {string} text @param {string} [cls] */
const a = (href, text, cls) => h('a', { href, class: cls, rel: /^https:/.test(href) ? 'noreferrer' : undefined }, text);

/** @param {Say} say @param {string | null} key @param {boolean} open */
function talk(say, key, open) {
  const to = senateLinks(key, open), seat = key ? SEATS.find((s) => s.key === key) : null;
  return h('section', { class: 'p-box', 'aria-labelledby': 'talk-title' },
    h('h2', { id: 'talk-title' }, say(W.talk)),
    h('p', { class: 'actions' },
      a(to.room, say(key ? W.room : W.rooms), 'btn primary'), ' ',
      a(to.wiki, say(key ? W.wikiSeat : W.wikiSeats), 'btn'), ' ',
      a(to.charter, say(W.charter), 'btn'), ' ',
      a(to.hub, say(key ? W.hubSeat : W.hub), 'btn'), ' ',
      a(seat?.patron ? `patron-${seat.key}.html` : 'patrons.html', say(seat?.patron ? W.patronPage : W.patrons), 'btn')),
    open ? null : h('p', { class: 'soft' }, say(W.previews)));
}

/** @param {Say} say @param {string | null} here the seat's name, or null on the Senate's own page */
const crumbs = (say, here) => h('nav', { class: 'p-crumbs', 'aria-label': say(W.here) }, h('ol', {},
  h('li', {}, a('community.html', `💬 ${say('Community')}`)),
  here ? h('li', {}, a('senate.html', `🏛️ ${say(W.senate)}`)) : null,
  h('li', {}, h('span', { 'aria-current': 'page' }, here || `🏛️ ${say(W.senate)}`))));

/** The chamber: what the Senate is, and its 27 seats. @param {Say} [say] @param {boolean} [open] @returns {Part[]} */
export function senateParts(say = english, open = COMMUNITY_OPEN) {
  return [
    crumbs(say, null),
    h('p', { class: 'p-kicker' }, say(W.count, { n: SEATS.length })),
    h('h1', {}, say(W.senate)),
    LAND,
    h('p', { class: 'soft' }, say(W.lead)),
    h('p', { class: 'soft' }, say(W.decides)),
    h('section', { class: 'p-box', 'aria-labelledby': 'founding-title' },
      h('h2', { id: 'founding-title' }, say(W.founding)),
      h('p', {}, say(W.steers))),
    h('ol', { class: 'p-grid s-seats' }, ...SEATS.map((seat, i) => h('li', {},
      h('a', { class: 'p-card', href: senatorFile(seat.key) },
        h('span', { class: 'p-medal', 'aria-hidden': 'true' }, ROOMS[seat.key].icon),
        h('b', {}, say(seat.name)),
        h('small', {}, say(W.seat, { n: i + 1, total: SEATS.length })),
        h('span', { class: 'p-seat' }, say(W.open), seat.patron ? ` · ${say(W.patron, { name: seat.patron })}` : ''))))),
    talk(say, null, open),
  ];
}

/** One seat and its senator. @param {string} key @param {Say} [say] @param {boolean} [open] @returns {Part[]} */
export function senatorParts(key, say = english, open = COMMUNITY_OPEN) {
  const i = SEATS.findIndex((s) => s.key === key);
  if (i < 0) throw new Error(`No seat ${key}.`);
  const seat = SEATS[i], prev = SEATS[(i + SEATS.length - 1) % SEATS.length], next = SEATS[(i + 1) % SEATS.length];
  /** @param {string[]} items */
  const list = (items) => h('ul', {}, ...items.map((text) => h('li', {}, say(text))));
  return [
    crumbs(say, say(seat.name)),
    h('p', { class: 'p-kicker' }, say(W.seat, { n: i + 1, total: SEATS.length })),
    h('header', { class: 'p-hero' },
      h('span', { class: 'p-medal big', 'aria-hidden': 'true' }, ROOMS[key].icon),
      h('div', {}, h('h1', {}, say(seat.name)), h('p', { class: 'p-title' }, say(W.senator)),
        h('p', { class: 'p-seat' }, say(W.open), seat.patron ? ` · ${say(W.patron, { name: seat.patron })}` : ''))),
    LAND,
    h('section', { class: 'p-box', 'aria-labelledby': 'holder-title' },
      h('h2', { id: 'holder-title' }, say(W.holder)),
      h('p', {}, say(W.nobody))),
    h('section', { class: 'p-box', 'aria-labelledby': 'duties-title' },
      h('h2', { id: 'duties-title' }, say(W.duties)),
      list([W.programme, W.opinion, W.interest, W.vote, W.apart])),
    h('section', { class: 'p-box', 'aria-labelledby': 'stand-title' },
      h('h2', { id: 'stand-title' }, say(W.stand)),
      list([W.endorse, W.ballot, W.term])),
    talk(say, key, open),
    h('nav', { class: 'p-bar', 'aria-label': say(W.senate) },
      h('a', { class: 'p-prev', href: senatorFile(prev.key) }, h('span', { 'aria-hidden': 'true' }, '‹'), ` ${say(prev.name)}`),
      h('a', { class: 'p-all', href: 'senate.html', 'aria-label': say(W.senate) }, h('span', { 'aria-hidden': 'true' }, '🏛️')),
      h('a', { class: 'p-next', href: senatorFile(next.key) }, `${say(next.name)} `, h('span', { 'aria-hidden': 'true' }, '›'))),
  ];
}
