import { byId as $, move, svg } from './launchpad.js';
import { finalCheck } from './alignment.js';
import { createRun } from './meteor-run.js';

// Optional local chimes for passing, bumping and landing. A new flight always
// starts silent, and leaving the dialog releases the audio device.
/** @param {AbortSignal} signal */
function flightSounds(signal) {
  const sound=$('flight-sound');
  /** @type {AudioContext | null} */
  let audio=null;
  function mute() {
    sound.setAttribute('aria-pressed','false');
    audio?.close().catch(()=>{});
    audio=null;
  }
  function chime(/** @type {number[]} */ ...notes) {
    if (!audio || document.hidden) return;
    for (const [i,hz] of notes.entries()) {
      const tone=audio.createOscillator(), gain=audio.createGain(), start=audio.currentTime+i*.105;
      tone.frequency.value=hz;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(.055,start+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.24);
      tone.connect(gain).connect(audio.destination);
      tone.start(start);
      tone.stop(start+.25);
    }
  }
  mute();
  sound.hidden=typeof AudioContext==='undefined';
  sound.addEventListener('click',()=>{
    if (audio) { mute(); return; }
    try {
      audio=new AudioContext();
      sound.setAttribute('aria-pressed','true');
      chime(392,523);
    } catch { mute(); sound.hidden=true; }
  },{signal});
  signal.addEventListener('abort',mute,{once:true});
  window.addEventListener('pagehide',mute,{signal});
  return chime;
}

// The only way out of the round is the player's chosen link or Back to Mars.
// It never consults a URL fragment, a profile, a score table or a remote service.
/** @param {number} index @param {string} place @param {string} href @param {boolean} still @param {() => void} back */
export function playRound(index, place, href, still, back) {
  const box=/** @type {HTMLDialogElement} */ ($('arcade'));
  const controls=new AbortController(), options={signal:controls.signal};
  const chime=flightSounds(controls.signal), gates=$('gates');
  const sky=$('screen'), field=$('course'), rocks=$('rocks'), ship=$('runner'), hearts=$('lives');
  const pip=$('survivor'), puff=$('bonk'), ground=$('meadow-scene'), earth=$('blue');
  const sunset=$('sunset'), dust=$('stardust');
  const pause=$('pause'), steady=$('steady'), lanes=$('lanes'), again=$('again');
  const flap=$('flap'), callout=$('callout'), radio=$('radio');
  const go=/** @type {HTMLAnchorElement} */ ($('open-stop'));
  go.href=href;
  const width=Math.min(720, Math.max(335, Math.round(innerWidth*.94)));
  field.setAttribute('viewBox', '0 0 '+width+' 400');
  sky.style.aspectRatio=String(width/400);
  sky.style.setProperty('--ratio',String(width/400));
  dust.replaceChildren(...Array.from({length:95},(_,i) => svg('circle',{
    cx:(i*137.1)%width, cy:(i*i*31+12)%400, r:1+i%3*.44, fill:i%3===0?'#FFE8AE':'#C3DEFF', opacity:.3+i%5*.12
  })));
  hearts.replaceChildren(...Array.from({length:3},()=>document.createElement('i')));
  /** @type {Map<string,SVGElement>} */
  const art=new Map();
  let run=createRun(index,width), frame=0, last=0, assisted=still;
  gates.replaceChildren(...Array.from({length:run.state.total},()=>document.createElement('i')));
  /** @type {'ready' | 'paused' | 'running' | 'ending' | 'done'} */
  let mode='ready';

  function score() {
    const {lives,passed,total}=run.state;
    [...hearts.children].forEach((el,i)=>el.classList.toggle('lost',i>=lives));
    [...gates.children].forEach((el,i)=>el.classList.toggle('filled',i<passed));
    hearts.setAttribute('aria-label',lives+' of 3 hearts left');
    $('passed').textContent=passed+' / '+total;
    $('passed').setAttribute('aria-label',passed+' of '+total+' meteor groups passed');
  }

  function draw() {
    const s=run.state;
    for (const [id,el] of art) if (!s.rocks.some(r=>r.id===id)) {
      el.remove(); art.delete(id);
    }
    for (const rock of s.rocks) {
      let node=art.get(rock.id);
      if (!node) {
        node=svg('use',{href:'#meteor'});
        art.set(rock.id,node);
        rocks.append(node);
      }
      move(node,`translate(${rock.x} ${rock.y}) rotate(${rock.x*.32}) scale(${rock.r/40})`);
    }
    const hit=1.4-s.shield;
    $('shield').style.opacity=String(Math.min(1,s.shield*3));
    puff.style.opacity=String(Math.max(0,1-hit*2.7));
    move(puff,`translate(${s.x} ${s.y}) scale(${1+hit})`);
    move(ship,`translate(${s.x} ${s.y}) rotate(${86+s.vy*.12+Math.sin(hit*16)*Math.max(0,1-2*hit)*27})`);
    move(earth,`translate(${width-88+s.progress*28} ${123-s.progress*21}) scale(${.37+s.progress*.52})`);
    move(dust,`translate(${-s.progress*72} 0)`);
  }

  function finish() {
    mode='done';
    chime(392,523,659);
    go.classList.add('arrived');
    again.hidden=false;
    const won=run.state.status==='won';
    radio.textContent=won?'You guided the Nikolai Tesla home. Pip says thank you!':'Boing! A very bumpy landing. Pip is safe!';
    if (box.open && document.activeElement!==$('return')) go.focus({preventScroll:true});
  }
  function checkIn() {
    mode='ending';
    box.setAttribute('aria-labelledby','check-title');
    pause.hidden=steady.hidden=flap.hidden=lanes.hidden=true;
    finalCheck(index<2,run.state.status==='crashed',controls.signal,descend);
  }

  // With the last heart gone Pip steers for a soft hill. He spirals, bounces twice
  // and springs out waving. A clean run gets a gentle glide to the same meadow.
  function descend() {
    const {x,y,status}=run.state, bumpy=status==='crashed';
    box.setAttribute('aria-labelledby','game-title');
    radio.textContent=bumpy?'Pip spots a soft hill. “Hold on to your antennae!”':'Earth ahead! Pip is coming in to land.';
    go.textContent='Open '+place;
    $('shield').style.opacity='0';
    ground.style.opacity='1';
    const start=performance.now();
    function land(/** @type {number} */ now) {
      const t=assisted?1:Math.min(1,Math.max(0,(now-start)/(bumpy?2100:1450)));
      const approach=Math.min(1,t/.68), drift=approach*(2-approach), end=width/2+38;
      const spin=bumpy ? Math.sin(approach*4*Math.PI)*(1-approach)*32 : 0;
      const bounce=bumpy ? Math.abs(Math.sin(Math.PI*2*Math.max(0,t-.68)/.32))*(1-t)*148 : 0;
      const altitude=y+(288-y)*approach**2-Math.sin(approach*Math.PI)*Math.min(86,y*.56)-bounce;
      const angle=85*(1-approach)+(bumpy?approach*720+spin+drift*29:0);
      rocks.style.opacity=String(Math.max(0,1-t*4));
      sunset.style.opacity=String(drift);
      dust.style.opacity=String(1-.56*drift);
      earth.style.opacity=String(1-drift);
      move(earth,`translate(${width-88+run.state.progress*28} ${123-run.state.progress*21-240*drift}) scale(${.37+run.state.progress*.52+drift*1.1})`);
      move(ground,`translate(${width/2} ${375+183*(1-drift)})`);
      move(ship,`translate(${x+(end-x)*drift+spin} ${altitude}) rotate(${angle}) scale(${1+drift*.86})`);
      puff.style.opacity=String(Math.max(0,1-Math.abs(t-.7)*7));
      move(puff,`translate(${end} 328) scale(${1+t})`);
      $('runner-jet').style.opacity=t>.57?'0':'1';
      $('runner-pilot').style.opacity=t>.73?'0':'1';
      const hop=Math.max(0,(t-.73)/.27);
      pip.style.opacity=String(Math.min(1,hop*4));
      move(pip,`translate(${end-107*hop} ${288-112*Math.sin(hop*Math.PI)}) scale(${.23+hop*.88}) rotate(${-14*hop})`);
      move($('wave'),`rotate(${-35*Math.sin(hop*Math.PI*4)} 37 10)`);
      if (t<1) frame=requestAnimationFrame(land);
      else finish();
    }
    land(start);
  }

  function advance(/** @type {number} */ now) {
    const before=run.state.lives, cleared=run.state.passed;
    run.step(Math.min(.075,Math.max(0,(now-last)/1000)));
    last=now;
    draw();
    const s=run.state;
    if (s.lives!==before || s.passed!==cleared) {
      score();
      chime(s.lives!==before?196:523);
    }
    if (s.status!=='playing') { checkIn(); return; }
    if (s.lives!==before) radio.textContent=s.lives===2?'Bump! Two hearts left. Pip raises the shield.':'One heart left. Pip is still flying!';
    frame=requestAnimationFrame(advance);
  }
  function resume() {
    mode='running';
    callout.hidden=true;
    steady.hidden=true;
    pause.hidden=false;
    pause.textContent='Pause';
    flap.setAttribute('aria-label','Boost the rocket');
    radio.textContent='Tap or press Space to climb. Dodge the meteors!';
    last=performance.now();
    frame=requestAnimationFrame(advance);
  }
  function hold() {
    if (mode!=='running') return;
    cancelAnimationFrame(frame);
    mode='paused';
    pause.textContent='Resume';
    callout.textContent='Paused';
    flap.setAttribute('aria-label','Resume flight');
    callout.hidden=false;
    radio.textContent='Tap to continue when you’re ready.';
  }
  function boost() {
    if (assisted || mode==='ending' || mode==='done') return;
    if (mode!=='running') resume();
    run.flap();
  }

  // A turn-based route gives each decision as text as well as a picture. No
  // timer, animation or dexterity requirement. It uses the same three hearts.
  function obstacle() {
    return (index+run.state.passed*3+Math.floor(run.state.passed/2))%2===0;
  }
  function turn(note='') {
    const high=obstacle();
    move(earth,`translate(${width-51} 199) scale(.3)`);
    rocks.replaceChildren(svg('use',{href:'#meteor',transform:`translate(${width*.66} ${high?102:298}) scale(1.45)`}));
    radio.textContent=note+' Meteor '+(run.state.passed+1)+' of '+run.state.total+' is '+(high?'high.':'low.')+' Choose the clear path.';
  }
  function steer(/** @type {boolean} */ high) {
    if (!assisted || mode!=='ready') return;
    const s=run.state;
    const hit=high===obstacle();
    if (hit) s.lives--;
    else s.passed++;
    score();
    chime(hit?196:523);
    if (!s.lives || s.passed===s.total) {
      s.status=s.lives?'won':'crashed';
      checkIn();
      return;
    }
    move(ship,`translate(${s.x} ${high?102:298}) rotate(88)`);
    turn(hit?'Bump! '+s.lives+(s.lives===1?' heart':' hearts')+' left.':'Clear!');
  }
  function restart() {
    cancelAnimationFrame(frame);
    run=createRun(index,width);
    mode='ready';
    art.clear(); rocks.replaceChildren();
    rocks.style.opacity=$('runner-jet').style.opacity=$('runner-pilot').style.opacity='1';
    dust.style.opacity=earth.style.opacity='1';
    sunset.style.opacity=ground.style.opacity=pip.style.opacity=puff.style.opacity='0';
    score();
    draw();
    pause.hidden=again.hidden=true;
    steady.hidden=flap.hidden=assisted;
    lanes.hidden=!assisted;
    callout.hidden=false;
    callout.textContent='Tap to fly';
    flap.setAttribute('aria-label','Tap to fly');
    go.classList.remove('arrived');
    go.textContent='Skip to '+place;
    radio.textContent='Tap or press Space to climb. Dodge the meteors!';
    if (assisted) turn();
    (assisted?$('up'):flap).focus({preventScroll:true});
  }

  flap.addEventListener('click',boost,options);
  flap.addEventListener('keydown',e=>{
    if (e.key===' ' || e.key==='ArrowUp' || e.key==='Enter') {
      e.preventDefault();
      if (!e.repeat) boost();
    }
  },options);
  $('up').addEventListener('click',()=>steer(true),options);
  $('down').addEventListener('click',()=>steer(false),options);
  lanes.addEventListener('keydown',e=>{
    if (e.key!=='ArrowUp' && e.key!=='ArrowDown') return;
    e.preventDefault();
    if (e.repeat) return;
    const high=e.key==='ArrowUp';
    $(high?'up':'down').focus({preventScroll:true});
    steer(high);
  },options);
  steady.addEventListener('click',()=>{ assisted=true; restart(); },options);
  pause.addEventListener('click',()=>{
    if (mode==='running') hold();
    else if (mode==='paused') { resume(); flap.focus(); }
  },options);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) hold(); },options);
  window.addEventListener('blur',hold,options);
  box.addEventListener('cancel',e=>{ e.preventDefault(); back(); },options);
  $('return').addEventListener('click',back,options);
  again.addEventListener('click',restart,options);
  box.setAttribute('aria-labelledby','game-title');
  box.showModal();
  restart();
  return () => {
    cancelAnimationFrame(frame);
    controls.abort();
    box.close();
  };
}
