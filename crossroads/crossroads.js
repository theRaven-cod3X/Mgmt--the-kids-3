import { seasonLine } from './season.js';
import { byId as $, launchpad } from './launchpad.js';
import { beforeFlight } from './alignment.js';
import { playRound } from './arcade.js';
import { MATCH, largerLink, marsTopic, viewFor } from './navigation.js';
import { addressLanguage, inLanguage } from './flags.js';
import { doorstep, write } from './doorstep.js';
import { answerTo } from './door-words.js';
import { pipDoor } from './pip-door.js';
import { playTune } from './knock.js';
import { keepAge, keptAge, keptPassport, keptPilots, keptTune } from './passport-store.js';
import { passportSteps, starsOf } from './passport-steps.js';
import { openDesk } from './passport-desk.js';
import { ageToTrust, nameWords } from './passport-core.js';
import { showStarAnimal } from './star-animal.js';
import { isBirthday } from './party-day.js';
import { paintShop, rocketChanged, wearPaint } from './rocket-paint.js';

// Keep real addresses on every age link. A presentation preference never starts a flight.
/** @type {{ key: string, name: string, who: string, colour: string, to: string, place: string }[]} */
const EVERY_PATH = [
  { key: 'kids', name: 'Kids', who: 'Under 13', colour: '#FFC85F', to: 'https://malign.tech/garden/', place: 'Pip’s garden' },
  { key: 'teens', name: 'Teenagers', who: '13 to 17', colour: '#73E3B2', to: 'https://malign.tech', place: 'Pip’s workshop' },
  { key: 'youngadults', name: 'Young adults', who: '18 to 24', colour: '#FF9DB4', to: 'https://gameoflife.digital/#games', place: 'Pip’s games' },
  { key: 'adults', name: 'Adults', who: '25 and over', colour: '#86CEFF', to: 'https://gameoflife.digital/#games', place: 'Pip’s games' },
];
// A device that keeps the age group kids or teenagers (Pip's passport, passport-store.js) is offered its own two
// paths only: the grown-ups' paths are not drawn at all, so a child cannot stumble onto them (owner, 27 Dec 2026).
const youngDevice = ['kids', 'teens'].includes(keptAge() || '');
export const PATHS = youngDevice ? EVERY_PATH.filter((p) => p.key === 'kids' || p.key === 'teens') : EVERY_PATH;
// Mars says so, and where to change it: beside "Build the rocket" a young device reads "This device flies as: Kids"
// with a link to the passport page, where "Forget this" removes the age group (a parent who only looked at the garden).
if (youngDevice) {
  const note = document.createElement('a'), group = document.createElement('b');
  note.className = 'text-action';
  note.href = 'passport.html';
  group.textContent = EVERY_PATH.find((p) => p.key === keptAge())?.name || '';
  note.append(Object.assign(document.createElement('span'), { textContent: 'This device flies as' }), ': ', group);
  document.getElementById('rebuild')?.after(note);
}
// Where the grown-ups' paths lead when the view switch on another page asked for a matching page (#adults-talk, ...):
// the forum instead of the game, or the grown-ups' shop. Pip still only waits on the path; a grown-up taps it.
// Young adults are adults: both paths lead to the same places.
/** @param {string} to @param {string} name @returns {Record<string, [string, string]>} */
const grownUps = (to, name) => ({ youngadults: [to, name], adults: [to, name] });
/** @type {Record<string, Record<string, [string, string]>>} */
export const AIMS = {
  talk: grownUps('https://gameoflife.digital/forum.html#adults', 'the forum'),
  guide: grownUps('https://gameoflife.digital/wiki.html', 'the guide preview'),
  books: grownUps('https://gameoflife.digital/books.html', 'the books'),
  community: grownUps('https://gameoflife.digital/community.html', 'the community'),
  music: grownUps('https://gameoflife.digital/patron-music.html', 'the patron of music'),
  earth: grownUps('https://gameoflife.digital/patron-earth.html', 'the patron of Earth'),
  shop: grownUps('https://shop.gameoflife.digital', 'the bookshop'),
};
// Where each age can go after the landing: Conway's game first, then one more stop and the little games.
// Children's and teenagers' doors stay on their own sites, which have no leaderboard; only the grown-ups' lead to the game's.
/** @type {Record<string, import('./homecoming.js').Doors>} */
export const DOORS = {
  kids: { game: 'https://malign.me/#landed-0', second: ['Balanced Family', 'family.html#view-kids'], games: 'https://malign.tech/garden/#games-title' },
  teens: { game: 'https://malign.tech/#landed-0', second: ['Twelve challenges', 'https://malign.tech/#stations-title'], games: 'https://malign.tech/#games-title' },
  youngadults: { game: 'https://gameoflife.digital/#play', second: ['Pip’s rooftop', 'https://malign.io/rooftop.html'], games: 'https://gameoflife.digital/#games', scores: 'https://gameoflife.digital/#leaderboard' },
  adults: { game: 'https://gameoflife.digital/#play', second: ['Leaderboard', 'https://gameoflife.digital/#leaderboard'], games: 'https://gameoflife.digital/#games', scores: 'https://gameoflife.digital/#leaderboard' },
};
/** where each path leads now: its own place, or the page the view switch asked for @type {Record<string, [string, string]>} */
const aim = Object.fromEntries(PATHS.map((p) => [p.key, [p.to, p.place]]));
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
// Bigger and slower, when the game's own link brought it here.
const larger = new URLSearchParams(location.search).get('slow') === '1';
const sized = (/** @type {string} */ href) => larger ? largerLink(href) : href;
const COUNT = 5; // Pip counts down from five.
const paths=$('paths'), landing=$('landing'), ask=$('crew-title');
const skip=$('skip'), atHome=$('doorstep'), greeting=$('welcome');
const pad=launchpad(PATHS,()=>{ built=true; paintStep(true); $('paint-title').focus({preventScroll:true}); scrollTo({top:0,behavior:'instant'}); });
const calm=() => reduced.matches || document.body.classList.contains('vn-larger');
$('season').textContent = seasonLine();
// On Pip's birthday his house has lights, and the first screen invites to the party (party.html).
if (isBirthday()) { document.body.classList.add('birthday'); $('party-way').hidden=false; }
// Pip greets by the visitor's own clock. The page's Hello stays from late evening until morning, and without scripts.
const HELLOS = { morning: 'Good morning, Earth! I’m Pip. I see one tiny light down there. Will you help me find who lit it?',
  afternoon: 'Good afternoon, Earth! I’m Pip. I see one tiny light down there. Will you help me find who lit it?',
  evening: 'Good evening, Earth! I’m Pip. I see one tiny light down there. Will you help me find who lit it?' };
const hour = new Date().getHours();
const hello = hour >= 5 && hour < 12 ? HELLOS.morning : hour >= 12 && hour < 18 ? HELLOS.afternoon : hour >= 18 && hour < 22 ? HELLOS.evening : '';
if (hello) $('hello').textContent = hello;

// The same colour and motif follow each passenger from the ticket to their path.
const icons = [
  '<path fill="#78D883" d="M29 32Q8 32 6 12Q26 10 29 32ZM31 26Q30 5 54 5Q52 25 31 26Z"/><path d="M31 49Q32 26 17 21M31 34Q30 24 43 15" fill="none"/><path d="M9 49Q13 37 29 40Q47 37 52 49Z" fill="#F09A5E"/>',
  '<path d="M29 23Q24 6 42 5L35 14 43 21 52 12Q56 28 40 33L20 53Q10 59 6 48Q5 43 10 39Z" fill="#B5D9EF"/><path d="M16 43L36 24" stroke="white"/><circle cx="14" cy="47" r="3" fill="#23416A"/>',
  '<path fill="#FFD27A" d="M41 6a9 9 0 1 0 10 13A11 11 0 0 1 41 6Z"/><path fill="#B9C6FF" d="M7 54V27H24V54M24 54V16H37V54M37 54V33H53V54"/><path d="M3 54H57"/><path d="M13 35H18M13 44H18M30 25V26M30 35V36M30 45V46M43 41H47" stroke-width="4"/>',
  '<path d="M22 15Q8 10 5 35Q0 60 22 43H38Q60 60 55 35Q52 10 38 15Z" fill="#F9F4DB"/><path d="M13 29H25M19 23V35" stroke-width="4"/><circle cx="38" cy="32" r="3.8" fill="#FD976A"/><circle cx="46" cy="25" r="3.8" fill="#75DEAD"/>',
];
let current=-1, waiting=-1, built=false, offered=false, dated=false, wanted=false, fresh=false, frame=0, timer=0, generation=0;
/** @type {(() => void) | undefined} */
let stopRound;
/** Quiets the pilot's own melody, which plays from the countdown to the lift-off. */
let hush = () => {};
/** Quiets Pip's greeting. @type {(() => void) | undefined} */
let closeDoor;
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

// The flying pilot's star animal stands beside Pip, with its stars in the sky (star-animal.js). It comes with the
// passport, hops when a stamp is earned, and changes when another pilot of the family takes the seat.
function friend(hop=false) {
  const passport=keptPassport()?.passport, animal=passport?.animal ?? null, { pilots, flying }=keptPilots();
  // The crew picture: the family's other animals stand in front. Only animals, as the passport menu shows them without a PIN.
  showStarAnimal(animal, animal===null ? [] : starsOf(animal), passport?.wear, pilots.filter((_, i) => i!==flying).map((one) => ({ animal: one.passport.animal, wear: one.passport.wear })));
  if (hop) document.getElementById('companion')?.classList.add('hop');
}
friend();
document.addEventListener('pip-passport',(event)=>{
  friend(true);
  rocketChanged();
  if (/** @type {CustomEvent<unknown>} */ (event).detail==='made') fresh=true;
});
/** Passport control after the landing, once for a passport made in this visit: Pip shows his own and the pilot's.
 * @param {HTMLElement} box @param {AbortSignal} signal */
function control(box,signal) {
  const passport=keptPassport()?.passport;
  if (!fresh || !passport) return;
  fresh=false;
  openDesk(box,passport,signal);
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
/** The last step in the workshop: the finished rocket gets a colour and a flag (rocket-paint.js). @param {boolean} on */
function paintStep(on) {
  if (on) paintShop({ colours:$('paint-colours'), flags:$('paint-flags') });
  $('paint').hidden=!on;
  $('plan').hidden=$('build').hidden=on;
}
$('paint-done').addEventListener('click',()=>chooseCrew());
wearPaint();
function stage(/** @type {number} */ n) {
  paintStep(false);
  if (n===1) built=false;
  const known=n===0 && welcome();
  atHome.hidden=n!==0 || known;
  greeting.hidden=!known;
  document.body.classList.toggle('at-home',n===0);
  closeDoor?.();
  closeDoor=undefined;
  $('workshop').hidden=n!==1;
  // A pilot Pip does not know is asked for a passport first (passport-steps.js): the age in years turns the zodiac
  // wheel, gives the age group and the star animal on this device and is forgotten. Skipping it, or just visiting,
  // shows the four ages to pick from.
  const born=n===2 && !dated && !offered && !keptPassport() && !keptAge(), panel=$('passport-panel');
  $('crew-panel').hidden=n!==2 || born;
  if (born && panel.hidden) passportSteps(panel,null,{
    done:(age)=>{ dated=offered=true; panel.hidden=true; fly(Math.max(0,PATHS.findIndex((p)=>p.key===age))); },
    back:(how)=>{ dated=true; wanted=how==='pick'; offered=how==='visit'; if (learnedYoung()) return; stage(2); ask.focus(); }, rebuild:()=>$('rebuild').click() });
  panel.hidden=!born;
  landing.hidden=n!==3;
  markStage(n);
}
/** Pip knows the pilot whose passport is kept here: he greets them by their made-up name and offers the flight at once.
 * @returns {boolean} whether there is such a pilot */
function welcome() {
  const kept=keptPassport();
  if (!kept) return false;
  // Pip's last answer at the door was in one language already; the greeting is the page's to translate.
  for (const name of ['translate','lang','dir','style']) $('welcome-back').removeAttribute(name);
  $('welcome-back').textContent=`Welcome back, ${nameWords(kept.passport.name)}!`;
  $('welcome-crew').hidden=keptPilots().pilots.length<2;
  return true;
}
/** The door for a pilot whom Pip knows: he shows the knock they share, and his answers take the place of the greeting. */
function knownDoor() {
  const bubble=$('welcome-back'), language=document.documentElement.lang || 'en';
  closeDoor=pipDoor({ row:$('welcome-row'), language, still:calm, say:(what)=>{
    bubble.setAttribute('aria-live','polite');
    bubble.style.minHeight ||= bubble.offsetHeight+'px'; // a shorter answer moves nothing under a finger
    if (what) { bubble.translate=false; write(bubble,answerTo(language,what),language); return; }
    welcome();
  } }).close;
}
// The pilot's own tap starts this flight, with the rocket built and without the six questions. It goes where the younger
// of the passport's and the device's age groups may go.
$('welcome-fly').addEventListener('click',()=>{
  const age=ageToTrust(keptAge(),keptPassport()?.passport.age), index=PATHS.findIndex((p)=>p.key===age);
  if (index<0) { chooseCrew(); return; }
  built=true;
  fly(index,true);
});
$('welcome-build').addEventListener('click',()=>$('rebuild').click());
// Another pilot of the family takes the seat in the passport menu, with their own PIN.
$('welcome-crew').addEventListener('click',()=>{ const pass=document.querySelector('.vn-avatar'); if (pass instanceof HTMLElement) pass.click(); });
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
  hush();
  asking?.abort();
  asking=undefined;
  stopRound?.();
  stopRound=undefined;
}
function reset(build=false) {
  stop();
  current=-1;
  stage(build?1:2);
  $('message').textContent='';
  document.body.classList.remove('flying');
  for(const a of paths.children) a.classList.remove('chosen');
  pad.reset(calm(),build);
  pad.light(waiting);
  prompt();
}
/** The page drew all four paths, and since then this device has learned that a child or a teenager flies it: draw the
 * page again, with the two young paths and the note on how to change that. @returns {boolean} whether the page reloads */
function learnedYoung() {
  if (youngDevice || !['kids','teens'].includes(keptAge() || '')) return false;
  if (!location.hash || location.hash==='#build') location.hash='crew';
  location.reload();
  return true;
}
/** Back to the paths, asked for by the pilot. */
function backToPaths() { if (!learnedYoung()) cancel(); }
function cancel() {
  const origin=paths.children[current];
  reset();
  if (origin instanceof HTMLElement) origin.focus();
}
/** @param {number} index */
function destination(index) {
  const url = new URL(aim[PATHS[index].key][0],location.href);
  if (!url.hash && (url.hostname==='malign.me' || url.hostname==='malign.tech' ||
      url.hostname==='shop.malign.me' || url.hostname==='shop.malign.tech')) url.hash='landed-0';
  return inLanguage(sized(url.href));
}
function game(landing=false) {
  stop();
  const i=current;
  const p=PATHS[i], topic=Boolean(marsTopic(location.hash)), own=DOORS[p.key];
  /** @type {import('./homecoming.js').Doors} */
  const doors={game:sized(own.game), second:[own.second[0], own.second[1].startsWith('https:') ? sized(own.second[1]) : own.second[1]], games:sized(own.games), ...(own.scores ? {scores:sized(own.scores)} : {})};
  stopRound=playRound({index:i, place:aim[p.key][1], landing, still:calm(), larger, back:backToPaths, markStage,
    age:p.key, stops:Object.fromEntries(['community','talk','shop','books'].map(t=>[t,sized((AIMS[t][p.key] ?? MATCH[t][p.key])[0])])),
    doors:topic ? {...doors,game:destination(i)} : doors, topic, menu:()=>openMenu(p.key), control});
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
/** @param {number} index @param {boolean} [straight] a pilot Pip knows goes straight to the countdown */
function fly(index,straight=false) {
  if (current>=0) return;
  stop();
  const p=PATHS[index];
  // A device Pip does not know yet is offered the passport first, here on Mars, once (passport-steps.js).
  if (!offered && !keptPassport() && !keptAge()) {
    const panel=$('passport-panel');
    $('crew-panel').hidden=true;
    panel.hidden=false;
    passportSteps(panel,p.key,{ wanted, done:()=>{ offered=true; panel.hidden=true; fly(index); }, back:()=>{ wanted=false; reset(); ask.focus(); } });
    scrollTo({top:0,behavior:'instant'});
    return;
  }
  current=index;
  document.body.classList.add('flying');
  [...paths.children].forEach((a,i)=>a.classList.toggle('chosen',index===i));
  stage(3);
  landing.style.setProperty('--route-tint',p.colour);
  $('message').replaceChildren('Flying to ',aim[p.key][1]);
  if (straight) { keepAge(p.key); launch(index); return; }
  asking=new AbortController();
  // Lift-off is when the device learns its age group (passport-store.js): with or without a passport, Pip's other
  // sites then know which places fit this device. A younger group always stays.
  beforeFlight({signal:asking.signal, back:backToPaths, done:()=>{ asking=undefined; keepAge(p.key); launch(index); }});
}
/** @param {number} index */
function launch(index) {
  const id=generation;
  pad.start(index);
  if (calm()) { game(); return; }
  hush=playTune(keptTune());
  // The launch happens at the top of the page: keep the rocket and its countdown in view.
  skip.focus({preventScroll:true});
  scrollTo({top:0,behavior:'instant'});
  // Even if animation frames stop, the game opens after a bounded wait.
  let lifted=false;
  const begin=performance.now(), beat=800, countdown=COUNT*beat, trip=1150;
  pad.count(COUNT);
  function step(/** @type {number} */ now) {
    if (generation!==id) return;
    const elapsed=Math.max(0,now-begin);
    const left=Math.max(0,(countdown-elapsed)/beat);
    pad.count(left);
    if (!left && !lifted) { lifted=true; $('message').textContent='Lift-off!'; }
    const t=Math.max(0,Math.min(1,(elapsed-countdown)/trip));
    if (left) pad.rumble(1-left/COUNT,elapsed);
    else pad.fly(index,.2+t*.62);
    if (t<1) frame=requestAnimationFrame(step);
  }
  frame=requestAnimationFrame(step);
  timer=window.setTimeout(() => {
    if (id!==generation) return;
    game();
  }, countdown+trip);
}
$('cancel').addEventListener('click',backToPaths);
skip.addEventListener('click',()=>game(true));
addEventListener('keydown',e=>{ if (e.key==='Escape' && current>=0 && !stopRound) backToPaths(); });
addEventListener('pagehide',stop);
addEventListener('pageshow',e=>{ if(e.persisted) waitOn(); });
reduced.addEventListener('change',()=>{ if (atHome.hidden) reset(!$('workshop').hidden); });
// An explicit change of destination or opening a menu supersedes a pending launch.
document.addEventListener('click',e=>{
  if (current<0 || !(e.target instanceof Element) || e.target.closest('#paths, #landing, #arcade')) return;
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
  // Pip's doorstep comes first, where the visitor chooses a language. An address that names one (/de/) starts at the
  // rocket. Only then Pip asks the age. Then fly and land. A link that names an age, a topic or #crew starts at the ages.
  const build=!key && !topic && (!location.hash || location.hash==='#build');
  reset(build);
  const stops=topic ? {...MATCH[topic],...AIMS[topic]} : null;
  waiting=PATHS.findIndex(p=>p.key===key);
  const aimAt=(/** @type {number} */ j, /** @type {[string,string]} */ where)=>{
    const p=PATHS[j], a=/** @type {HTMLAnchorElement} */ (paths.children[j]);
    aim[p.key]=where;
    const local=where[0].startsWith('#');
    a.href=local ? where[0] : sized(where[0]);
    a.classList.toggle('waiting',j===waiting);
    a.children[2].textContent=p.who;
    const place = a.children[3];
    place.children[0].textContent=local ? '. ' : '. Fly to ';
    place.children[1].textContent=local ? 'Choose on Mars' : where[1];
  };
  PATHS.forEach((p,j)=>{
    if ((key==='kids'||key==='teens') && (p.key==='youngadults' || p.key==='adults')) {
      aimAt(j, p.key==='adults' ? ['#adults', 'the adults path on Mars'] : ['#youngadults', 'the young adults path on Mars']);
    } else aimAt(j,stops?.[p.key] || [p.to,p.place]);
  });
  // A pilot with a passport is greeted by name instead, also at an address with a language: that choice is made.
  if (build && !location.hash && keptPassport()) {
    pad.reset(calm(),false);
    stage(0);
    knownDoor();
    if (change) $('welcome-back').focus();
    return;
  }
  if (build && !location.hash && !addressLanguage()) {
    stage(0);
    closeDoor=doorstep({ question:$('how-are-you'), row:$('door-row'), line:$('doorstep-line'), flag:$('doorstep-flag'), more:$('doorstep-more'), list:$('doorstep-languages'), play:/** @type {HTMLButtonElement} */ ($('doorstep-play')), now:document.documentElement.lang, still:calm });
    if (change) $('how-are-you').focus();
    return;
  }
  pad.light(waiting);
  prompt();
  const a=paths.children[waiting];
  if(a instanceof HTMLElement) a.focus();
  else if (!build) ask.focus();
  else if (change) $('plan').focus();
  // #build is also the id of the row of parts, so the browser scrolls down to it and hides the rocket and its question.
  if (build && location.hash) requestAnimationFrame(() => scrollTo({top:0,behavior:'instant'}));
}
addEventListener('hashchange', waitOn);
waitOn();
