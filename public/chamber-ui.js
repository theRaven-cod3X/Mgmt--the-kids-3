// Static line drawings and DOM helpers. A public alias is always rendered as text.
import { t, dateLanguage } from './speak.js';
import { SEATS } from './governance.js';
/** @typedef {import('./chamber-types.js').Desk} Desk */
/** @typedef {(label:string, detail:string, action:Record<string,unknown>, note?:string)=>void} Ask */
/** @typedef {Node|string|null|false|undefined} Child */
/** @template {keyof HTMLElementTagNameMap} T
 * @param {T} tag @param {string} cls @param {...Child} children */
export function el(tag, cls, ...children) {
  const item = document.createElement(tag);
  item.className = cls;
  for (const child of children) if (child) item.append(child);
  return item;
}
/** @type {Record<string,string>} */
const strokes = {
  desk:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  senate:'m2 8 10-6 10 6H2ZM5 11v6m4.7-6v6m4.6-6v6m4.7-6v6M4 20h16M2 22h20',
  assembly:'M16 20v-1a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v1M9.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM16 4a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 3 5v1',
  motions:'M4 4q0-2 2-2h8l6 6v12q0 2-2 2H6q-2 0-2-2ZM14 2v6h6M8 12h8M8 16h6',
  imperator:'M4 16 2 6l6 5 4-8 4 8 6-5-2 10H4Zm1 4h14',
  account:'M12 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8ZM4 21a8 7 0 1 1 16 0Z',
  charter:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  clock:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4v5l3 2',
  refresh:'M21 5v6h-6M3 19v-6h6M4 8a9 9 0 0 1 17 3M3 13a9 9 0 0 0 17 3',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  star:'m12 1 2.5 8.5L23 12l-8.5 2.5L12 23l-2.5-8.5L1 12l8.5-2.5Z',
  globe:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM2 12h20M12 2Q3 12 12 22 21 12 12 2Z',
  key:'M16 3a5 5 0 1 1-2 9.5L11 16H8v3H5v2H2v-5l9-9A5 5 0 0 1 16 3ZM17 7h.1',
};
/** @param {string} key */
export function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path = document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('class','glyph ' + key);
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',strokes[key]);
  svg.append(path);
  return svg;
}
/** @param {string} label @param {()=>void} click @param {string} [cls] @param {string} [glyph] */
export function button(label, click, cls = '', glyph = '') {
  const b = el('button','btn ' + cls, glyph && icon(glyph), label);
  b.type = 'button';
  b.onclick = click;
  return b;
}
/** @param {string} href @param {string} cls @param {...Child} children */
export function link(href, cls, ...children) {
  const a = el('a',cls,...children);
  a.href = href;
  return a;
}
/** @param {string} href @param {string} name @param {string} [cls] */
export const go = (href, name, cls = '') => link('#'+href,'btn ' + cls,t(name),icon('arrow'));
/** @param {string} name @param {string} [cls] */
export const pill = (name, cls = '') => el('span','pill ' + cls, t(name));
/** @param {string} name */
export const hint = name => el('p','muted',t(name));
/** @param {string} name @param {string} [glyph] */
export const title = (name, glyph = '') => el('h2','row',glyph && icon(glyph),t(name));
/** @param {...Child} children */
export const panel = (...children) => el('section','panel',...children);
/** @param {number} at */
export const date = at => new Date(at).toLocaleDateString(dateLanguage(), {day:'numeric', month:'short',year:'numeric',timeZone:'UTC'});
/** @param {string} seat */
export const field = seat => seat === 'founder' ? 'R.P.T.P' : t(SEATS.find(s => s.key === seat)?.name || 'Seat');
/** @param {string} name @param {Record<string,string>} values */
export function choices(name, values) {
  const menu = el('select','menu');
  menu.setAttribute('aria-label',t(name));
  for (const [k,v] of Object.entries(values)) menu.add(new Option(t(v),k));
  return menu;
}
/** @param {Desk} data */
export const active = data => data.rehearsal && data.at >= data.genesis && !!data.me?.member;
/** @param {Desk} data */
export function role({me,elections}) {
  if (elections.mySeat) return t('Senator')+' · '+field(elections.mySeat);
  if (elections.imperator) return 'Imperátor · '+t('Proposed office');
  if (me?.member) return t('DAO member');
  if (me?.community) return t('Community member');
  return t('My desk');
}
