import { byId as $ } from './launchpad.js';
import { homeArt } from './homecoming-art.js';

/** Real addresses for the landing screen. @typedef {{game: string, second: [string, string], games: string, scores?: string}} Doors: scores is the leaderboard, for grown-ups only */
/** @typedef {{shot: import('./homecoming-art.js').HomeShot, title: string, line: string, seconds: number}} Scene */
/** @type {Scene[]} */
export const SCENES = [
  { shot: 'crash', title: 'Crash landing!', line: 'Pip spots a soft hill. “Hold on to your antennae!”', seconds: 5 },
  { shot: 'window', title: 'Who lit the light?', line: 'It was Bonnie the dog! She put a light in her window, so that Pip could find the way.', seconds: 5.5 },
  { shot: 'christmas', title: 'Merry Christmas, Bonnie!', line: 'A present for Bonnie, one for Mom and one for Dad. Pip brought Christmas from Mars.', seconds: 8.5 },
];

/** The end of the flight: three short scenes with the same controls as the opening film (public/film.js), then the
 * landing screen. Calm mode and Step by step never move on by themselves.
 * @param {{ still: boolean, caught: number, signal: AbortSignal, landed: () => void }} options */
export function homecoming({ still, caught, signal, landed }) {
  const box=$('homecoming'), picture=$('home-picture'), title=$('home-title'), more=$('home-more');
  const back=/** @type {HTMLButtonElement} */ ($('home-back')), pause=$('home-pause');
  const steps=[...$('home-steps').children], scope=new AbortController(), options={signal:scope.signal};
  let index=0, running=false, elapsed=0, since=0, frame=0;
  signal.addEventListener('abort',close,{once:true});

  function close() { cancelAnimationFrame(frame); scope.abort(); signal.removeEventListener('abort',close); }
  function state() {
    box.classList.toggle('film-paused',!running && !still);
    pause.hidden=still;
    pause.textContent=running?'Pause':'Play';
  }
  function freeze() {
    if (running) elapsed+=performance.now()-since;
    running=false;
    cancelAnimationFrame(frame);
    state();
  }
  function run() {
    if (still || document.hidden) return;
    running=true;
    since=performance.now();
    state();
    frame=requestAnimationFrame(tick);
  }
  function tick(/** @type {number} */ now) {
    if (!running) return;
    const far=(elapsed+Math.max(0,now-since))/(SCENES[index].seconds*1000);
    /** @type {HTMLElement} */ (steps[index]).style.setProperty('--played',String(Math.min(1,far)));
    if (far<1) frame=requestAnimationFrame(tick);
    else onward();
  }
  function show(/** @type {number} */ at) {
    cancelAnimationFrame(frame);
    running=false;
    index=at;
    elapsed=0;
    const scene=SCENES[index];
    // One scene dissolves into the next, as in the film.
    for (const old of picture.querySelectorAll('.home-leaving')) old.remove();
    const before=picture.querySelector('svg');
    if (before && !still) {
      before.classList.add('home-leaving');
      setTimeout(()=>before.remove(),620);
    } else before?.remove();
    picture.insertAdjacentHTML('afterbegin',homeArt(scene.shot,caught));
    title.textContent=scene.title;
    $('home-line').textContent=scene.line;
    more.hidden=scene.shot!=='christmas' || !caught;
    more.textContent=more.hidden?'':'Presents under the tree from your flight: '+caught;
    steps.forEach((step,i)=>/** @type {HTMLElement} */ (step).style.setProperty('--played',i<index || still && i===index?'1':'0'));
    back.disabled=index===0;
    run();
    if (still) state();
  }
  function onward() { if (index===SCENES.length-1) finish(); else show(index+1); }
  function finish() {
    if (index!==SCENES.length-1) show(SCENES.length-1);
    // The room stays alive behind the doors, but nothing is timed any more.
    cancelAnimationFrame(frame);
    running=false;
    close();
    box.classList.remove('film-paused');
    $('home-controls').hidden=true;
    $('home-steps').hidden=true;
    landed();
  }
  back.addEventListener('click',()=>{ if (index) { show(index-1); if (back.disabled) $('home-next').focus(); } },options);
  $('home-next').addEventListener('click',onward,options);
  $('home-skip').addEventListener('click',finish,options);
  pause.addEventListener('click',()=>{ if (running) freeze(); else run(); },options);
  box.addEventListener('keydown',e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || (e.key!=='ArrowRight' && e.key!=='ArrowLeft')) return;
    e.preventDefault();
    if ((e.key==='ArrowRight')!==(document.dir==='rtl')) onward();
    else if (index) show(index-1);
  },options);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden && running) freeze(); },options);

  box.classList.toggle('film-still',still);
  box.hidden=false;
  $('home-controls').hidden=$('home-steps').hidden=false;
  $('home-doors').hidden=true;
  show(0);
  $('home-next').focus();
}

/** The landing screen: the main game first, then the other ways on.
 * @param {Doors} doors @param {string} place @param {string} age @param {boolean} topic an address asked for a special stop, such as the bookshop */
export function openDoors(doors, place, age, topic) {
  const link=(/** @type {string} */ id)=>/** @type {HTMLAnchorElement} */ ($(id));
  const main=link('door-game'), second=link('door-second');
  $('home-title').textContent='Welcome to Earth!';
  $('home-line').textContent='Where shall we go first?';
  main.href=doors.game;
  main.children[0].textContent=topic?place[0].toUpperCase()+place.slice(1):'Play the Game of Life';
  main.children[1].textContent=topic || age==='youngadults' || age==='adults'?'':place;
  second.href=doors.second[1];
  second.children[0].textContent=doors.second[0];
  second.dataset.door=age==='kids'?'family':age==='teens'?'puzzles':age==='youngadults'?'rooftop':'scores';
  link('door-games').href=doors.games;
  link('door-map').href='map.html#'+age;
  $('home-doors').hidden=false;
}
