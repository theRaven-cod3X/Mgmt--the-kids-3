import { seasonLine } from './season.js';
import { byId as $, launchpad } from './launchpad.js';
import { playRound } from './arcade.js';
import { MATCH, marsTopic, viewFor } from './navigation.js';

// Keep real addresses on every age link. A presentation preference never starts a flight.
/** @type {{ key: string, name: string, who: string, colour: string, to: string, place: string }[]} */
export const PATHS = [
  { key: 'kids', name: 'Kids', who: 'Under 13', colour: '#FFC85F', to: 'https://malign.me', place: 'Pip’s garden' },
  { key: 'teens', name: 'Teenagers', who: '13 to 17', colour: '#73E3B2', to: 'https://malign.tech', place: 'Pip’s workshop' },
  { key: 'adults', name: 'Adults', who: '18 and over', colour: '#86CEFF', to: 'https://gameoflife.digital', place: 'the Game of Life' },
  { key: 'seniors', name: 'Seniors', who: '18+ · Slower', colour: '#D3B4FF', to: 'https://gameoflife.digital/?slow=1', place: 'the Game of Life, slow and big' },
];
// Where the grown-ups' paths lead when the view switch on another page asked for a matching page (#adults-talk, ...):
// the forum instead of the game, or the grown-ups' shop. Pip still only waits on the path; a grown-up taps it.
/** @type {Record<string, Record<string, [string, string]>>} */
export const AIMS = {
  talk: { adults: ['https://gameoflife.digital/forum.html#adults', 'the forum'], seniors: ['https://gameoflife.digital/forum.html?slow=1#seniors', 'the forum preview'] },
  guide: { adults: ['https://gameoflife.digital/wiki.html', 'the guide preview'], seniors: ['https://gameoflife.digital/wiki.html?slow=1#seniors', 'the guide preview'] },
  books: { adults: ['https://gameoflife.digital/books.html', 'the books'], seniors: ['https://gameoflife.digital/books.html?slow=1', 'the books'] },
  community: { adults: ['https://gameoflife.digital/community.html', 'the community'], seniors: ['https://gameoflife.digital/community.html?slow=1', 'the community'] },
  music: { adults: ['https://gameoflife.digital/patron-music.html', 'the patron of music'], seniors: ['https://gameoflife.digital/patron-music.html?slow=1', 'the patron of music'] },
  earth: { adults: ['https://gameoflife.digital/patron-earth.html', 'the patron of Earth'], seniors: ['https://gameoflife.digital/patron-earth.html?slow=1', 'the patron of Earth'] },
  shop: { adults: ['https://shop.gameoflife.digital', 'the bookshop'], seniors: ['https://shop.gameoflife.digital/?slow=1', 'the bookshop'] },
};
/** where each path leads now: its own place, or the page the view switch asked for @type {Record<string, [string, string]>} */
const aim = Object.fromEntries(PATHS.map((p) => [p.key, [p.to, p.place]]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const NEAR = 0.91; // Pip hovers just off Earth until a visitor helps him.
const paths=$('paths'), landing=$('landing'), ask=/** @type {HTMLElement} */ (document.querySelector('.ask'));
const plain=$('plain-paths');
const play=$('play'), skip=/** @type {HTMLAnchorElement} */ ($('skip'));
const pad=launchpad(PATHS);
const calm=() => reduced.matches || document.body.classList.contains('vn-larger');
$('season').textContent = seasonLine();

// The same colour and motif follow each passenger from the ticket to their path.
const icons = [
  '<path fill="#78D883" d="M29 32Q8 32 6 12Q26 10 29 32ZM31 26Q30 5 54 5Q52 25 31 26Z"/><path d="M31 49Q32 26 17 21M31 34Q30 24 43 15" fill="none"/><path d="M9 49Q13 37 29 40Q47 37 52 49Z" fill="#F09A5E"/>',
  '<path d="M29 23Q24 6 42 5L35 14 43 21 52 12Q56 28 40 33L20 53Q10 59 6 48Q5 43 10 39Z" fill="#B5D9EF"/><path d="M16 43L36 24" stroke="white"/><circle cx="14" cy="47" r="3" fill="#23416A"/>',
  '<path d="M22 15Q8 10 5 35Q0 60 22 43H38Q60 60 55 35Q52 10 38 15Z" fill="#F9F4DB"/><path d="M13 29H25M19 23V35" stroke-width="4"/><circle cx="38" cy="32" r="3.8" fill="#FD976A"/><circle cx="46" cy="25" r="3.8" fill="#75DEAD"/>',
  '<path d="M8 23H44Q44 48 30 48H23Q8 46 8 23Z" fill="#FFF6E5"/><path d="M44 25Q59 21 54 33Q51 38 41 37M7 51H49" fill="none"/><path d="M20 17Q12 11 21 5M32 17Q24 11 33 5" stroke="#FFF1DA"/><path fill="#EC7A72" stroke="none" d="M26 40Q13 30 22 29L26 31 30 29Q39 30 26 40Z"/>',
];
let current=-1, waiting=-1, playing=false, frame=0, timer=0, generation=0;
/** @type {(() => void) | undefined} */
let stopRound;
const question = ask.textContent;
function prompt() {
  const i=waiting, age=PATHS[i];
  const matched=marsTopic(location.hash) && age && aim[age.key];
  ask.textContent = playing ? 'Pick a path to play on the way!' : matched ? `Choose ${PATHS[i].name} for ${matched[1]}.`
    : age ? `Ready for ${aim[age.key][1]}?` : location.hash==='#books' ? 'Which path to the books?' : question;
}

function stop() {
  ++generation;
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  pad.count(0);
  stopRound?.();
  stopRound=undefined;
}
function reset() {
  stop();
  current=-1;
  landing.hidden=true;
  $('message').textContent='';
  document.body.classList.remove('flying');
  for(const a of paths.children) a.classList.remove('chosen');
  pad.reset(calm());
  pad.light(waiting);
  playing=false;
  play.setAttribute('aria-pressed','false');
  prompt();
}
// The header and bottom bar reserve their height in the document's scroll padding.
// Reveal the selected control without moving a ticket that is already in view.
function revealChoice() {
  const active=document.activeElement;
  if (active && (paths.contains(active) || landing.contains(active))) {
    active.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
}
/** @param {HTMLElement} control */
function focusChoice(control) {
  control.focus({preventScroll:true});
  revealChoice();
}
function cancel() {
  const origin=paths.children[current];
  reset();
  if (origin instanceof HTMLElement) focusChoice(origin);
}
/** @param {number} index */
function destination(index) {
  const url = new URL(aim[PATHS[index].key][0],location.href);
  if (!url.hash && (url.hostname==='malign.me' || url.hostname==='malign.tech' ||
      url.hostname==='shop.malign.me' || url.hostname==='shop.malign.tech')) url.hash='landed-0';
  return url.href;
}
function game() {
  stop();
  const i=current;
  stopRound=playRound(i, aim[PATHS[i].key][1], destination(i), calm() || PATHS[i].key==='seniors', cancel);
}
/** @param {number} index */
function fly(index) {
  if (current===index) { stop(); location.assign(destination(index)); return; }
  stop();
  current=index;
  const id=generation, p=PATHS[index], href=destination(index);
  const still=calm() || p.key==='seniors';
  if (still && !playing) { location.assign(href); return; }
  document.body.classList.add('flying');
  [...paths.children].forEach((a,i)=>a.classList.toggle('chosen',index===i));
  skip.href=href;
  landing.hidden=false;
  $('message').textContent='Flying to '+aim[p.key][1];
  pad.start(index);
  if (still) { game(); return; }
  focusChoice(skip);
  // Even if animation frames stop, a normal trip has a real destination and
  // a bounded wait. An optional game, unlike the crossing, waits for input.
  const begin=performance.now(), beat=playing?485:350, countdown=3*beat, trip=playing?760:1360;
  pad.count(3);
  function step(/** @type {number} */ now) {
    if (generation!==id) return;
    const elapsed=Math.max(0,now-begin);
    pad.count(Math.max(0,3-elapsed/beat));
    const t=Math.max(0,Math.min(1,(elapsed-countdown)/trip));
    pad.fly(index,playing?t*.46:t*NEAR);
    if (t<1) frame=requestAnimationFrame(step);
  }
  frame=requestAnimationFrame(step);
  timer=window.setTimeout(() => {
    if (id!==generation) return;
    if (playing) game();
    else location.assign(href);
  }, countdown+trip);
}
play.hidden=false;
play.addEventListener('click', () => {
  if (current>=0) { game(); return; }
  playing=!playing;
  play.setAttribute('aria-pressed',String(playing));
  prompt();
});
$('cancel').addEventListener('click',cancel);
skip.addEventListener('click',e=>{ if (!e.metaKey && !e.shiftKey && !e.ctrlKey && !e.altKey) stop(); });
addEventListener('keydown',e=>{ if (e.key==='Escape' && current>=0 && !stopRound) cancel(); });
addEventListener('pagehide',stop);
addEventListener('pageshow',e=>{ if(e.persisted) { reset(); waitOn(); } });
reduced.addEventListener('change',()=> { reset(); waitOn(); });
// An explicit change of destination or opening a menu supersedes a pending launch.
document.addEventListener('click',e=>{
  if (current<0 || !(e.target instanceof Element) || e.target.closest('#paths, #play, #landing, #arcade')) return;
  if (e.target.closest('button,a')) reset();
}, true);
PATHS.forEach((p,i)=>{
  const a=document.createElement('a');
  a.className='path';
  a.dataset.key=p.key;
  a.href=p.to;
  a.style.setProperty('--c',p.colour);
  a.innerHTML=`<svg class="picture" viewBox="0 0 60 60" aria-hidden="true" fill="none" stroke="#101F40" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">${icons[i]}</svg>
    <span class="path-name"></span><span class="path-who"></span>
    <svg class="arrow" viewBox="0 0 20 24" aria-hidden="true"><path d="M6 4l8 8-8 8" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></svg>`;
  a.children[1].textContent=p.name;
  for (const event of ['pointerenter','focus']) a.addEventListener(event,()=>{ if (current<0) pad.light(i); });
  for (const event of ['pointerleave','blur']) a.addEventListener(event,()=>{ if (current<0) pad.light(waiting); });
  a.addEventListener('click',e=>{
    if(e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button!==0 ||
       a.target || a.hasAttribute('download') || a.getAttribute('href')?.startsWith('#')) return;
    e.preventDefault();
    fly(i);
  });
  paths.append(a);
});
// A view switch lights a route. It never gives permission to travel.
function waitOn() {
  if (current>=0) reset();
  const key=viewFor('',location.pathname,location.hash);
  // From a board's games menu, preselect the game. A path still needs an explicit tap.
  playing=/^#(kids|teens)-flight$/.test(location.hash);
  play.setAttribute('aria-pressed',String(playing));
  const topic=marsTopic(location.hash);
  const stops=topic ? {...MATCH[topic],...AIMS[topic]} : null;
  waiting=PATHS.findIndex(p=>p.key===key);
  const aimAt=(/** @type {number} */ j, /** @type {[string,string]} */ where)=>{
    const p=PATHS[j], a=/** @type {HTMLAnchorElement} */ (paths.children[j]);
    aim[p.key]=where;
    const local=where[0].startsWith('#');
    a.href=where[0];
    a.classList.toggle('waiting',j===waiting);
    a.children[2].textContent=p.who + (stops?' · '+where[1]:'');
    a.setAttribute('aria-label',p.name+', '+p.who+'. '+(local?'Choose ':'Fly to ')+where[1]);
  };
  PATHS.forEach((p,j)=>{
    if ((key==='kids'||key==='teens') && (p.key==='adults'||p.key==='seniors')) {
      aimAt(j, ['#' + p.key, 'the '+p.key+' path on Mars']);
    } else aimAt(j,stops?.[p.key] || [p.to,p.place]);
  });
  pad.light(waiting);
  prompt();
  // A slow connection may leave someone already using the plain links.
  if (plain.isConnected) {
    if (plain.contains(document.activeElement)) return;
    $('sky').classList.add('ready');
    plain.remove();
  }
  const a=paths.children[waiting];
  if(a instanceof HTMLElement) focusChoice(a);
}
addEventListener('hashchange', () => {
  // A new view can also change the motion preference during construction.
  if (current<0) pad.reset(calm());
  waitOn();
});
const entry=/** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
pad.reset(calm(),!location.hash && (!entry || entry.type==='navigate'));
waitOn();
// The shell remeasures both bars after fonts, orientation or larger text change.
new ResizeObserver(revealChoice).observe(document.body);
