import { seasonLine } from './season.js';
import { byId as $, launchpad } from './launchpad.js';
import { beforeFlight } from './alignment.js';
import { playRound } from './arcade.js';
import { MATCH, marsTopic, viewFor } from './navigation.js';

// Keep real addresses on every age link. A presentation preference never starts a flight.
/** @type {{ key: string, name: string, who: string, colour: string, to: string, place: string }[]} */
export const PATHS = [
  { key: 'kids', name: 'Kids', who: 'Under 13', colour: '#FFC85F', to: 'https://malign.me', place: 'Pip’s garden' },
  { key: 'teens', name: 'Teenagers', who: '13 to 17', colour: '#73E3B2', to: 'https://malign.tech', place: 'Pip’s workshop' },
  { key: 'adults', name: 'Adults', who: '18 and over', colour: '#86CEFF', to: 'https://gameoflife.digital/#games', place: 'Pip’s games' },
  { key: 'seniors', name: 'Seniors', who: '18+ · Slower', colour: '#D3B4FF', to: 'https://gameoflife.digital/?slow=1#games', place: 'Pip’s games, slow and big' },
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
// Where each age can go after the landing: Conway's game first, then one more stop and the little games.
// Children's and teenagers' doors stay on their own sites, which have no leaderboard; only the grown-ups' lead to the game's.
/** @type {Record<string, import('./homecoming.js').Doors>} */
export const DOORS = {
  kids: { game: 'https://malign.me/#landed-0', second: ['Balanced Family', 'family.html#view-kids'], games: 'https://malign.me/#games-title' },
  teens: { game: 'https://malign.tech/#landed-0', second: ['Twelve challenges', 'https://malign.tech/#stations-title'], games: 'https://malign.tech/#games-title' },
  adults: { game: 'https://gameoflife.digital/#play', second: ['Leaderboard', 'https://gameoflife.digital/#leaderboard'], games: 'https://gameoflife.digital/#games' },
  seniors: { game: 'https://gameoflife.digital/?slow=1#play', second: ['Leaderboard', 'https://gameoflife.digital/?slow=1#leaderboard'], games: 'https://gameoflife.digital/?slow=1#games' },
};
/** where each path leads now: its own place, or the page the view switch asked for @type {Record<string, [string, string]>} */
const aim = Object.fromEntries(PATHS.map((p) => [p.key, [p.to, p.place]]));
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const COUNT = 5; // Pip counts down from five.
const NEAR = 0.91; // Pip hovers just off Earth until a visitor helps him.
const paths=$('paths'), landing=$('landing'), ask=$('crew-title');
const play=$('play'), skip=/** @type {HTMLAnchorElement} */ ($('skip'));
const pad=launchpad(PATHS,()=>{ built=true; chooseCrew(); });
const calm=() => reduced.matches || document.body.classList.contains('vn-larger');
$('season').textContent = seasonLine();
// Pip greets by the visitor's own clock. The page's Hello stays from late evening until morning, and without scripts.
const HELLOS = { morning: 'Good morning, Earth! I’m Pip. Build my rocket, choose your age and fly to Earth with me.',
  afternoon: 'Good afternoon, Earth! I’m Pip. Build my rocket, choose your age and fly to Earth with me.',
  evening: 'Good evening, Earth! I’m Pip. Build my rocket, choose your age and fly to Earth with me.' };
const hour = new Date().getHours();
const hello = hour >= 5 && hour < 12 ? HELLOS.morning : hour >= 12 && hour < 18 ? HELLOS.afternoon : hour >= 18 && hour < 22 ? HELLOS.evening : '';
if (hello) $('hello').textContent = hello;

// The same colour and motif follow each passenger from the ticket to their path.
const icons = [
  '<path fill="#78D883" d="M29 32Q8 32 6 12Q26 10 29 32ZM31 26Q30 5 54 5Q52 25 31 26Z"/><path d="M31 49Q32 26 17 21M31 34Q30 24 43 15" fill="none"/><path d="M9 49Q13 37 29 40Q47 37 52 49Z" fill="#F09A5E"/>',
  '<path d="M29 23Q24 6 42 5L35 14 43 21 52 12Q56 28 40 33L20 53Q10 59 6 48Q5 43 10 39Z" fill="#B5D9EF"/><path d="M16 43L36 24" stroke="white"/><circle cx="14" cy="47" r="3" fill="#23416A"/>',
  '<path d="M22 15Q8 10 5 35Q0 60 22 43H38Q60 60 55 35Q52 10 38 15Z" fill="#F9F4DB"/><path d="M13 29H25M19 23V35" stroke-width="4"/><circle cx="38" cy="32" r="3.8" fill="#FD976A"/><circle cx="46" cy="25" r="3.8" fill="#75DEAD"/>',
  '<path d="M8 23H44Q44 48 30 48H23Q8 46 8 23Z" fill="#FFF6E5"/><path d="M44 25Q59 21 54 33Q51 38 41 37M7 51H49" fill="none"/><path d="M20 17Q12 11 21 5M32 17Q24 11 33 5" stroke="#FFF1DA"/><path fill="#EC7A72" stroke="none" d="M26 40Q13 30 22 29L26 31 30 29Q39 30 26 40Z"/>',
];
let current=-1, waiting=-1, playing=true, built=false, frame=0, timer=0, generation=0;
// A presentation choice lasts through Change crew, until a fresh arrival or another topic.
function flightMode(/** @type {boolean} */ withGame) {
  playing = withGame;
  play.setAttribute('aria-pressed',String(playing));
  $('mode-label').textContent = playing ? 'Play Flappy Rocket Bird' : 'Fly straight there';
  $('hint').textContent = playing ? 'Turn off to go directly to your destination. Choose your age to take off.'
    : 'Turn on to play on the way. Choose your age to take off.';
}
/** @type {(() => void) | undefined} */
let stopRound;
/** Pip's questions before the flight, while they are open. @type {AbortController | undefined} */
let asking;
// Not read from the page: the shell may have translated the heading before this script runs.
const question = 'How old are you?';
function prompt() {
  $('rebuild').textContent=built ? 'Build it again' : 'Build the rocket';
  const i=waiting, age=PATHS[i];
  const matched=marsTopic(location.hash) && age && aim[age.key];
  ask.textContent = matched ? `Choose ${PATHS[i].name} for ${matched[1]}.`
    : age ? `Ready for ${aim[age.key][1]}?` : location.hash==='#books' ? 'Which path to the books?' : (built ? 'Rocket ready! ' : '')+question;
}

// The workshop and crew picker are real steps. Only a presentation marker goes in history.
// Returning to a particular topic preserves that destination even when rebuilding the ship.
function markStage(/** @type {number} */ n) {
  document.querySelectorAll('.journey li').forEach((el,i)=>{
    el.classList.toggle('completed',i+1<n);
    if(i+1===n) el.setAttribute('aria-current','step');
    else el.removeAttribute('aria-current');
  });
}
function stage(/** @type {number} */ n) {
  if (n===1) built=false;
  $('workshop').hidden=n!==1;
  $('crew-panel').hidden=n!==2;
  landing.hidden=n!==3;
  markStage(n);
}
function chooseCrew() {
  if (!location.hash || location.hash==='#build') location.hash='crew';
  else { reset(); ask.focus(); }
}
// Building comes first. Anyone past it, or arriving with an age or a topic, can still go back to it.
$('rebuild').addEventListener('click',()=>{
  if (location.hash!=='#build' && !marsTopic(location.hash) && !viewFor('',location.pathname,location.hash)) { location.hash='build'; return; }
  stage(1);
  pad.reset(calm(),true);
  $('plan').focus();
});
function stop() {
  ++generation;
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  pad.count(0);
  asking?.abort();
  asking=undefined;
  stopRound?.();
  stopRound=undefined;
}
function reset(build=false, withGame=!marsTopic(location.hash)) {
  stop();
  current=-1;
  skip.removeAttribute('href');
  $('open-stop').removeAttribute('href');
  stage(build?1:2);
  $('message').textContent='';
  document.body.classList.remove('flying');
  for(const a of paths.children) a.classList.remove('chosen');
  pad.reset(calm(),build);
  pad.light(waiting);
  flightMode(withGame);
  prompt();
}
function cancel() {
  const origin=paths.children[current];
  reset(false,playing);
  if (origin instanceof HTMLElement) origin.focus();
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
  const p=PATHS[i], topic=Boolean(marsTopic(location.hash));
  stopRound=playRound({index:i, place:aim[p.key][1], href:destination(i), still:calm() || p.key==='seniors', back:cancel, markStage,
    age:p.key, stops:Object.fromEntries(['community','talk','shop','books'].map(t=>[t,(AIMS[t][p.key] ?? MATCH[t][p.key])[0]])),
    doors:topic ? {...DOORS[p.key],game:destination(i)} : DOORS[p.key], topic, menu:()=>openMenu(p.key)});
}
// The site's own menu, in the age the pilot chose, so a young pilot never meets a grown-ups' door in it.
/** @param {string} age */
function openMenu(age) {
  const show=()=>{
    const open=[...document.querySelectorAll('.vn-more, .vn-explore')].find(el=>el instanceof HTMLElement && el.offsetParent);
    if (open instanceof HTMLElement) open.click();
  };
  cancel();
  if (location.hash==='#'+age) { show(); return; }
  addEventListener('hashchange',()=>setTimeout(show),{once:true});
  location.hash=age;
}
/** @param {number} index */
function fly(index) {
  if (current>=0) return;
  stop();
  current=index;
  const p=PATHS[index], href=destination(index);
  const still=calm() || p.key==='seniors';
  if (still && !playing) { location.assign(href); return; }
  document.body.classList.add('flying');
  [...paths.children].forEach((a,i)=>a.classList.toggle('chosen',index===i));
  skip.href=href;
  stage(3);
  landing.style.setProperty('--route-tint',p.colour);
  $('message').replaceChildren('Flying to ',aim[p.key][1]);
  if (!playing) { launch(index); return; }
  asking=new AbortController();
  beforeFlight(p.key,{signal:asking.signal, back:cancel, done:()=>{ asking=undefined; launch(index); }});
}
/** @param {number} index */
function launch(index) {
  const id=generation, p=PATHS[index], href=destination(index);
  pad.start(index);
  if (calm() || p.key==='seniors') { game(); return; }
  // The launch happens at the top of the page: keep the rocket and its countdown in view.
  skip.focus({preventScroll:true});
  scrollTo({top:0,behavior:'instant'});
  // Even if animation frames stop, a normal trip has a real destination and
  // a bounded wait. An optional game, unlike the crossing, waits for input.
  let lifted=false;
  const begin=performance.now(), beat=800, countdown=playing?COUNT*beat:0, trip=playing?1150:600;
  pad.count(playing?COUNT:0);
  function step(/** @type {number} */ now) {
    if (generation!==id) return;
    const elapsed=Math.max(0,now-begin);
    const left=Math.max(0,(countdown-elapsed)/beat);
    pad.count(left);
    if (playing && !left && !lifted) { lifted=true; $('message').textContent='Lift-off!'; }
    const t=Math.max(0,Math.min(1,(elapsed-countdown)/trip));
    if (left) pad.rumble(1-left/COUNT,elapsed);
    else pad.fly(index,playing?.2+t*.62:t*NEAR);
    if (t<1) frame=requestAnimationFrame(step);
  }
  frame=requestAnimationFrame(step);
  timer=window.setTimeout(() => {
    if (id!==generation) return;
    if (playing) game();
    else location.assign(href);
  }, countdown+trip);
}
play.addEventListener('click', () => {
  flightMode(!playing);
  prompt();
});
$('cancel').addEventListener('click',cancel);
skip.addEventListener('click',e=>{ if (!e.metaKey && !e.shiftKey && !e.ctrlKey && !e.altKey) stop(); });
addEventListener('keydown',e=>{ if (e.key==='Escape' && current>=0 && !stopRound) cancel(); });
addEventListener('pagehide',stop);
addEventListener('pageshow',e=>{ if(e.persisted) waitOn(); });
reduced.addEventListener('change',()=>reset(!$('workshop').hidden));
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
    <span class="path-name"></span> <span class="path-who"></span>
    <span class="path-place"><span class="spoken"></span><span></span></span>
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
function waitOn(/** @type {Event | undefined} */ change=undefined) {
  const key=viewFor('',location.pathname,location.hash);
  const topic=marsTopic(location.hash);
  // Build the rocket first; only then Pip asks the age. Then fly and land. A link that names an age, a topic or #crew starts at the ages.
  const build=!key && !topic && (!location.hash || location.hash==='#build');
  reset(build);
  const stops=topic ? {...MATCH[topic],...AIMS[topic]} : null;
  waiting=PATHS.findIndex(p=>p.key===key);
  const aimAt=(/** @type {number} */ j, /** @type {[string,string]} */ where)=>{
    const p=PATHS[j], a=/** @type {HTMLAnchorElement} */ (paths.children[j]);
    aim[p.key]=where;
    const local=where[0].startsWith('#');
    a.href=where[0];
    a.classList.toggle('waiting',j===waiting);
    a.children[2].textContent=p.who;
    const place = a.children[3];
    place.children[0].textContent=local ? '. ' : '. Fly to ';
    place.children[1].textContent=local ? 'Choose on Mars' : (p.key==='seniors' && !stops ? 'Pip’s games' : where[1]);
  };
  PATHS.forEach((p,j)=>{
    if ((key==='kids'||key==='teens') && (p.key==='adults'||p.key==='seniors')) {
      aimAt(j, ['#' + p.key, 'the '+p.key+' path on Mars']);
    } else aimAt(j,stops?.[p.key] || [p.to,p.place]);
  });
  pad.light(waiting);
  prompt();
  const a=paths.children[waiting];
  if(a instanceof HTMLElement) a.focus();
  else if (!build) ask.focus();
  else if (change) $('plan').focus();
}
addEventListener('hashchange', waitOn);
waitOn();
