import { byId as $, move, svg } from './launchpad.js';
import { createRun } from './meteor-run.js';
import { homecoming, openDoors } from './homecoming.js';
import { openTour } from './tour.js';
import { earn } from './passport-badges.js';
import { giftsKept } from './passport-store.js';

// The round is always played, and Skip flight goes straight to the landing on Earth. The only way out of it is a door
// on the landing screen or Back to Mars.
// It never consults a URL fragment, a profile, a score table or a remote service.
/** @param {{index: number, place: string, landing: boolean, still: boolean, larger?: boolean, back: () => void, markStage: (step: 3 | 4) => void,
 * age: string, doors: import('./homecoming.js').Doors, stops: Record<string, string>, topic: boolean, menu: () => void, control: (box: HTMLElement, signal: AbortSignal) => void}} flight
 * control: passport control on Earth, for a pilot with a new passport */
export function playRound({index, place, landing, still, back, markStage, age, doors, stops, topic, menu, control, larger=false}) {
  const box=/** @type {HTMLDialogElement} */ ($('arcade'));
  const controls=new AbortController(), options={signal:controls.signal};
  const sky=$('screen'), field=$('course'), rocks=$('rocks'), ship=$('runner'), hearts=$('lives');
  const puff=$('bonk'), earth=$('blue'), presents=$('presents'), exhaust=$('exhaust');
  const night=$('sunset'), dust=$('stardust'), near=$('stardust-near'), home=$('homecoming');
  const pause=$('pause'), steady=$('steady'), lanes=$('lanes'), again=$('again'), onward=$('onward');
  const flap=$('flap'), callout=$('callout'), radio=$('radio');
  const go=$('open-stop');
  // The sky takes the shape of the room it is given: tall on a phone, wide on a computer. The course stays the same.
  let width=720;
  function measure() {
    const room=sky.parentElement===box ? Math.max(200, innerHeight-roomForWords()) : 400;
    width=Math.round(Math.min(860,Math.max(300,400*box.clientWidth/room)));
    field.setAttribute('viewBox', '0 0 '+width+' 400');
    sky.style.setProperty('--ratio',String(width/400));
    dust.replaceChildren(...Array.from({length:Math.round(width/7)},(_,i) => svg('circle',{
      cx:(i*137.1)%(width+90), cy:(i*i*31+12)%400, r:1+i%3*.44, fill:i%3===0?'#FFE8AE':'#C3DEFF', opacity:.3+i%5*.12
    })));
    // Nearer stars pass by faster, twice over so the sky never runs out.
    near.replaceChildren(...Array.from({length:Math.round(width/22)},(_,i) => {
      const cx=(i*89.7+31)%width, cy=(i*i*47+60)%400;
      return svg('path',{d:`M${cx} ${cy}h${6+i%4*4}m${width-6-i%4*4} 0h${6+i%4*4}`,stroke:i%2?'#9FB8FF':'#FFE8AE','stroke-width':1.6,'stroke-linecap':'round',opacity:.34});
    }));
  }
  /** Everything in the cockpit except the sky, as it is laid out now. */
  function roomForWords() {
    if (matchMedia('(max-height:485px) and (orientation:landscape)').matches) return $('mission').closest('header')?.offsetHeight ?? 60;
    const style=getComputedStyle(box);
    let used=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
    for (const el of [...box.children, ...$('deck').children]) if (el instanceof HTMLElement && el!==sky && el.offsetHeight) {
      const at=getComputedStyle(el);
      used+=el.offsetHeight+(parseFloat(at.marginTop)||0)+(parseFloat(at.marginBottom)||0);
    }
    return used;
  }
  hearts.replaceChildren(...Array.from({length:3},()=>document.createElement('i')));
  /** @type {Map<string,SVGElement>} */
  const art=new Map();
  /** @type {{el: SVGElement, x: number, y: number, at: number}[]} */
  let puffs=[];
  let run=createRun(index,width), frame=0, last=0, assisted=still, clock=0, won=false, skipped=false;
  /** @type {'ready' | 'paused' | 'running' | 'ending' | 'done'} */
  let mode='ready';

  /** The screens under the landing. @type {ReturnType<typeof openTour> | undefined} */
  let tour;

  function score() {
    const {lives,passed,total,caught}=run.state;
    [...hearts.children].forEach((el,i)=>el.classList.toggle('lost',i>=lives));
    hearts.setAttribute('aria-label',lives+' of 3 hearts left');
    $('passed').textContent=passed+' / '+total;
    $('passed').setAttribute('aria-label',passed+' of '+total+' meteor groups passed');
    if ($('caught').textContent!=='🎁 '+caught) {
      $('caught').textContent='🎁 '+caught;
      if (caught && !assisted) $('caught').animate([{scale:1},{scale:1.15},{scale:1}],{duration:320});
    }
    $('caught').setAttribute('aria-label','Presents on board: '+caught);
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
    presents.replaceChildren(...s.gifts.map(gift=>svg('use',{href:'#parcel',
      transform:`translate(${gift.x} ${gift.y+Math.sin(clock*3+gift.id)*4}) rotate(${Math.sin(clock*2+gift.id)*9}) scale(.8)`})));
    puffs=puffs.filter(p=>{
      const age=(clock-p.at)/.6;
      if (age>=1) { p.el.remove(); return false; }
      move(p.el,`translate(${p.x-age*46} ${p.y+age*14}) scale(${.4+age})`);
      p.el.style.opacity=String(.75*(1-age));
      return true;
    });
    const hit=1.4-s.shield;
    $('shield').style.opacity=String(Math.min(1,s.shield*3));
    puff.style.opacity=String(Math.max(0,1-hit*2.7));
    move(puff,`translate(${s.x} ${s.y}) scale(${1+hit})`);
    move(ship,`translate(${s.x} ${s.y}) rotate(${86+s.vy*.12+Math.sin(hit*16)*Math.max(0,1-2*hit)*27})`);
    move(earth,`translate(${width-88+s.progress*28} ${123-s.progress*21}) scale(${.37+s.progress*.52})`);
    move(dust,`translate(${-s.progress*72} 0)`);
    move(near,`translate(${-(clock*46)%width} 0)`);
  }

  function finish() {
    mode='done';
    box.classList.remove('homing');
    box.classList.add('landed');
    openDoors(doors,place,age,topic);
    again.hidden=$('replay').hidden=onward.hidden=$('return').hidden=false;
    if (!skipped) earn('flyer'); // the flight was flown to its end, bumpy or not
    earn('landed'); // before the tour, whose last screen shows the stamps
    giftsKept(run.state.got); // small squares in the pilot's pattern
    tour?.stop();
    tour=openTour($('tour'),box,{age,still,larger,doors,stops,gifts:run.state.got,signal:controls.signal,leave:back,menu});
    radio.textContent=won?'You guided the Nikola Tesla home. Pip says thank you!':'Boing! A very bumpy landing. Pip is safe!';
    if (box.open) { $('home-title').focus({preventScroll:true}); home.scrollIntoView({block:'start'}); control(box,controls.signal); }
  }
  // Every flight ends in the same snowdrift, with the same welcome. Hearts change only how the rocket gets there.
  function touchdown() {
    mode='ending';
    markStage(4);
    $('mission').textContent='4 of 4 · Landed';
    tour?.stop();
    tour=undefined;
    box.classList.remove('landed');
    box.classList.add('homing');
    go.hidden=again.hidden=$('replay').hidden=onward.hidden=true;
    $('return').hidden=true;
    radio.textContent='';
    homecoming({still:assisted, caught:run.state.caught, signal:controls.signal, landed:finish});
  }
  // Earth comes up fast. A clean run dives in; with the last heart gone the rocket tumbles.
  function descend() {
    mode='ending';
    pause.hidden=steady.hidden=flap.hidden=lanes.hidden=true;
    won=run.state.status==='won';
    if (assisted) { touchdown(); return; }
    const {x,y}=run.state, start=performance.now();
    const from={x:width-88+run.state.progress*28, y:123-run.state.progress*21, k:.37+run.state.progress*.52};
    radio.textContent=won?'The light is close! Pip is coming in to land.':'Pip spots a soft hill. “Hold on to your antennae!”';
    $('shield').style.opacity='0';
    function dive(/** @type {number} */ now) {
      const t=Math.min(1,Math.max(0,(now-start)/1300)), near=t*t*(3-2*t), k=from.k+near*near*5;
      rocks.style.opacity=presents.style.opacity=exhaust.style.opacity=String(Math.max(0,1-t*3));
      move(earth,`translate(${from.x+(width/2-from.x)*near} ${from.y+(260-from.y)*near}) scale(${k})`);
      const wobble=won?0:Math.sin(t*Math.PI*5)*26*(1-t);
      move(ship,`translate(${x+(width/2-x)*near} ${y+(236-y)*near+wobble}) rotate(${won?86+near*50:86+near*770}) scale(${1.1-near*.85})`);
      night.style.opacity=String(Math.max(0,(t-.62)/.38));
      ship.style.opacity=String(Math.min(1,(1-t)*4));
      if (t<1) frame=requestAnimationFrame(dive);
      else touchdown();
    }
    dive(start);
  }
  // Past the meteors, down to the same soft hill. The presents caught so far come along.
  function skip() {
    if (mode==='ending' || mode==='done') return;
    cancelAnimationFrame(frame);
    pause.hidden=steady.hidden=flap.hidden=lanes.hidden=callout.hidden=true;
    won=false;
    skipped=true;
    touchdown();
  }
  // The rocket slides in from the launch and hovers until the pilot's first tap.
  function hover(/** @type {number} */ now) {
    if (mode!=='ready') return;
    const t=Math.min(1,Math.max(0,(now-last)/700)), s=run.state;
    clock+=1/60;
    move(near,`translate(${-(clock*46)%width} 0)`);
    move(ship,`translate(${s.x-(1-t)**3*(s.x+60)} ${s.y+Math.sin(now/330)*6*t}) rotate(${86+Math.cos(now/330)*3})`);
    frame=requestAnimationFrame(hover);
  }

  function advance(/** @type {number} */ now) {
    const before=run.state.lives, cleared=run.state.passed, caught=run.state.caught;
    const seconds=Math.min(.075,Math.max(0,(now-last)/1000));
    clock+=seconds;
    run.step(seconds);
    last=now;
    draw();
    const s=run.state;
    if (s.lives!==before || s.passed!==cleared || s.caught!==caught) score();
    if (s.status!=='playing') { descend(); return; }
    if (s.lives!==before) radio.textContent=s.lives===2?'Bump! Two hearts left. Pip raises the shield.':'One heart left. Pip is still flying!';
    frame=requestAnimationFrame(advance);
  }
  function resume() {
    cancelAnimationFrame(frame);
    mode='running';
    callout.hidden=true;
    steady.hidden=true;
    pause.hidden=false;
    pause.textContent='Pause';
    radio.textContent='Tap or press Space to boost. Fly between the meteors.';
    last=performance.now();
    frame=requestAnimationFrame(advance);
  }
  function hold() {
    if (mode!=='running') return;
    cancelAnimationFrame(frame);
    mode='paused';
    pause.textContent='Resume';
    callout.textContent='Paused';
    callout.hidden=false;
    radio.textContent='Tap to continue when you’re ready.';
  }
  function boost() {
    if (assisted || mode==='ending' || mode==='done') return;
    if (mode!=='running') resume();
    run.flap();
    const el=svg('circle',{r:9}), {x,y}=run.state;
    exhaust.append(el);
    puffs.push({el,x:x-30,y,at:clock});
  }

  // A turn-based route gives each decision as text as well as a picture. No
  // timer, animation or dexterity requirement. It uses the same three hearts.
  function obstacle() {
    return (index+run.state.passed*3+Math.floor(run.state.passed/2))%2===0;
  }
  // Each sentence is a text of its own, so that it is said in the visitor's language.
  function turn(/** @type {string[]} */ ...note) {
    const high=obstacle();
    move(earth,`translate(${width-51} 199) scale(.3)`);
    rocks.replaceChildren(svg('use',{href:'#meteor',transform:`translate(${width*.66} ${high?102:298}) scale(1.45)`}));
    radio.replaceChildren(...[...note,'Meteor '+(run.state.passed+1)+' of '+run.state.total+' is '+(high?'high.':'low.'),'Choose the clear path.'].flatMap(line=>[line,' ']));
  }
  function steer(/** @type {boolean} */ high) {
    if (!assisted || mode!=='ready') return;
    const s=run.state;
    const hit=high===obstacle();
    if (hit) s.lives--;
    else { s.got.push(s.passed); s.passed++; s.caught++; } // the clear path has the present on it
    score();
    if (!s.lives || s.passed===s.total) {
      s.status=s.lives?'won':'crashed';
      descend();
      return;
    }
    move(ship,`translate(${s.x} ${high?102:298}) rotate(88)`);
    if (hit) turn('Bump!',s.lives+' of 3 hearts left','·'); else turn('Clear!');
  }
  function restart() {
    cancelAnimationFrame(frame);
    mode='ready';
    won=false;
    skipped=false;
    markStage(3);
    box.classList.toggle('flight-still',assisted);
    box.classList.remove('landed','homing');
    home.hidden=$('home-doors').hidden=true;
    tour?.stop();
    tour=undefined;
    $('mission').textContent='3 of 4 · Fly';
    art.clear(); rocks.replaceChildren(); presents.replaceChildren(); exhaust.replaceChildren(); puffs=[];
    rocks.style.opacity=presents.style.opacity=exhaust.style.opacity=ship.style.opacity=dust.style.opacity=earth.style.opacity='1';
    night.style.opacity=puff.style.opacity='0';
    pause.hidden=again.hidden=$('replay').hidden=onward.hidden=true;
    steady.hidden=flap.hidden=assisted;
    lanes.hidden=!assisted;
    go.hidden=$('return').hidden=callout.hidden=false;
    callout.textContent='Tap to fly';
    radio.textContent='Tap or press Space to fly between the meteors. Catch the presents for Bonnie and her family!';
    measure();
    run=createRun(index,width);
    score();
    draw();
    if (assisted) turn();
    else { last=performance.now(); frame=requestAnimationFrame(hover); }
    (assisted?$('up'):flap).focus();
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
  $('replay').addEventListener('click',touchdown,options);
  $('door-menu').addEventListener('click',()=>tour?.explore(),options);
  go.addEventListener('click',skip,options);
  onward.addEventListener('click',()=>tour?.show('first'),options);
  box.showModal();
  restart();
  if (landing) skip();
  return () => {
    cancelAnimationFrame(frame);
    controls.abort();
    home.hidden=true;
    box.close();
  };
}
