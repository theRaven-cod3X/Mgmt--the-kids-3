// Pip and his workshop use one 400-unit sky on every screen. The ship is the same
// illustration shown between sites, assembled here from its individual SVG parts.
const ns = 'http://www.w3.org/2000/svg';
/** @param {string} id */
export function byId(id) { return /** @type {HTMLElement} */ (document.getElementById(id)); }
/** @param {string} tag @param {Record<string, string|number>} attrs */
export function svg(tag, attrs = {}) {
  const shape = document.createElementNS(ns, tag);
  for (const [k,v] of Object.entries(attrs)) shape.setAttribute(k, String(v));
  return shape;
}
/** @param {Element} el @param {string} pose */
export function move(el, pose) { el.setAttribute('transform', pose); }
/** @param {number} v */
const clamp = v => Math.min(1, Math.max(0, v));
/** @param {number} v */
const smooth = v => clamp(v) ** 2 * (3 - 2 * clamp(v));

/** @param {{key:string, colour:string}[]} paths @param {() => void} onReady */
export function launchpad(paths, onReady) {
  const stage = byId('stage'), space = byId('space'), stars = byId('stars');
  const rocket = byId('rocket'), pip = byId('builder'), sparks = byId('sparks'), vapor = byId('vapor');
  const pieces = [byId('fins'), byId('hull'), byId('cap')];
  const buttons = [...byId('build').querySelectorAll('button')];
  const steps = [...byId('workshop').querySelectorAll('.assembly i')];
  const clues = ['Which wings keep the ship steady?', 'Where will Pip sit?', 'What fits on top?'];
  const help = ['Fit the red fins first.', 'Add the cabin with the window.', 'The nose goes on top!'];
  const routes = paths.map(p => {
    const track = svg('g', { class:'track', color:p.colour });
    const path = /** @type {SVGPathElement} */ (svg('path', {class:'route', stroke:p.colour, 'data-key':p.key}));
    const beacon = svg('g', {class:'beacon'});
    beacon.append(svg('circle',{r:12,fill:'#142653',stroke:p.colour,'stroke-width':2.5}),svg('use',{href:'#glint',transform:'scale(.71)'}));
    track.append(path, beacon);
    byId('tracks').append(track);
    return {path, track, beacon, length:0};
  });
  // A tiny wrapping Game of Life flag animates while Pip assembles the rocket.
  let cells = Array.from({length:36}, (_,i) => Number([2,9,13,14,15].includes(i)));
  const pixels = cells.map((_,i) => svg('rect',{x:1+i%6*5,y:Math.floor(i/6)*5,width:4,height:4,rx:1}));
  byId('board').append(...pixels);
  function paint() { pixels.forEach((rect,i) => rect.classList.toggle('on',!!cells[i])); }
  function tick() {
    cells = cells.map((alive,i) => {
      let n = 0;
      for(let y=-1;y<2;y++) for(let x=-1;x<2;x++) {
        if (x || y) n += cells[(Math.floor(i/6)+y+6)%6*6 + (i%6+x+6)%6];
      }
      return Number(n === 3 || (alive && n === 2));
    });
    paint();
  }
  paint();

  let x=0, y=0, k=1, ready=3, building=0;
  let flight = -1, phase=0, calm=false;
  /** @param {number} index */
  function light(index) {
    routes.forEach(({track},i) => track.classList.toggle('lit', index===i));
  }
  function layout() {
    const box = stage.getBoundingClientRect();
    if (!box.height || !box.width) return;
    const w=400*box.width/box.height;
    space.setAttribute('viewBox', '0 0 '+w+' 400');
    // Keep the flag on screen, even on a narrow phone. On desktops make the
    // horizon a broad diagonal so the four routes can spread out like a fan.
    k = Math.min(1.23,w/552);
    x = Math.max(237*k,w*.289);
    y = w < 640 ? 318 : 307;
    const r = Math.min(105,w*.156), ex = w-Math.max(r*1.5,w*.22), ey = Math.max(r+11,w<640?86:129);
    move(byId('earth'), `translate(${ex} ${ey}) scale(${r/95})`);
    move(byId('base'), `translate(${x} ${y}) scale(${k})`);
    move(byId('house'), `translate(${x} ${y}) scale(${k})`);
    const from = y-91*k, dx=ex-x, narrow=clamp((790-w)/365);
    routes.forEach(({path,beacon},i) => {
      const t=i/(routes.length-1);
      const bx=ex-r*(.97-.74*t), by=ey+r*(.03+.94*t);
      const c1x=x+dx*(.08+t*.39)-narrow*(83-102*t), c1y=from-169+t*243;
      const c2x=bx-dx*(.24-.12*t)-narrow*(80-95*t), c2y=by-86+t*201;
      path.setAttribute('d',`M${x} ${from}C${c1x} ${c1y} ${c2x} ${c2y} ${bx} ${by}`);
      const length = path.getTotalLength(), pos = path.getPointAtLength(length*(.4+i*.06));
      routes[i].length=length;
      move(beacon,`translate(${pos.x} ${pos.y}) scale(${Math.min(1.1,k)})`);
    });
    // The sky is repeatable and contains no device-derived seed.
    let seed=13;
    const rand = () => (seed=seed*16807%2147483647)/2147483647;
    stars.replaceChildren(...Array.from({length:Math.min(180,Math.floor(w/6))},(_,i) => {
      const sx=rand()*w, sy=rand()*380;
      return i%11===0 ? svg('use',{href:'#glint',color:i%3?'#FFE9A7':'#CCE4FF',class:'spark',transform:`translate(${sx} ${sy}) scale(${.35+rand()*.45})`})
        : svg('circle',{cx:sx, cy:sy, r:.6+rand()*1.5, opacity:.22+rand()*.65});
    }));
    if (flight>=0) fly(flight,phase);
    else home();
  }
  // The number fills the open sky between the pad and Earth. A square goes out with every second.
  const lamps=[...byId('count-cells').children];
  function count(/** @type {number} */ remaining) {
    const dial=byId('countdown'), n=Math.ceil(remaining);
    dial.style.opacity=n>0?'1':'0';
    if (n<=0) return;
    if (byId('count').textContent!==String(n)) byId('count').textContent=String(n);
    lamps.forEach((lamp,i)=>lamp.classList.toggle('on',i<n));
    const w=/** @type {SVGSVGElement} */ (/** @type {unknown} */ (space)).viewBox.baseVal.width;
    // Pip hops over the nose on the way in, as high as 195 k above the pad. The number stands above that,
    // in the left corner when the sky is too low, or between the ship and Earth when it is wide.
    const above=Math.min(.92,(y-195*k-8)/141), wide=w>=800, corner=!wide && above<.7;
    const size=wide?1.12:corner?.95:above;
    const since=n-remaining, pop=calm?1:1+(wide?.32:.12)*(1-smooth(since/.3))-.06*smooth((since-.7)/.3);
    move(dial,`translate(${wide?(x+w*.72)/2:corner?80:w*.4} ${wide?150:corner?60:Math.min(112,y-195*k-84*size)}) scale(${size*pop})`);
  }
  // Pip climbs in, the engine lights and the ship starts to shake. How far the countdown has come: 0 to 1.
  function rumble(/** @type {number} */ far, /** @type {number} */ time) {
    const hop=smooth(far/.42), warm=smooth((far-.4)/.6), shake=warm*2.2*k;
    move(pip,`translate(${x-119*k*(1-hop)} ${y-k*(62+29*hop+Math.sin(hop*Math.PI)*89)}) scale(${1.09*k*(1-.79*hop)})`);
    pip.style.opacity=hop>.97?'0':'1';
    byId('tool').style.opacity=hop>.12?'0':'1';
    rocket.classList.toggle('boarded',hop>.97);
    rocket.classList.toggle('boost',far>.78);
    move(rocket,`translate(${x+Math.sin(time*.09)*shake} ${y-91*k+Math.sin(time*.13)*shake*.4}) scale(${k})`);
    move(vapor,`translate(0 ${-8*warm+Math.sin(time*.02)*2*warm}) scale(${1+1.5*warm} ${1+.7*warm})`);
    vapor.style.opacity=String(.9*warm);
  }
  function home() {
    move(rocket,`translate(${x} ${y-91*k}) scale(${k})`);
    move(pip,`translate(${x-119*k} ${y-62*k}) scale(${k*1.09})`);
  }

  /** @param {number} n */
  function assembled(n) {
    ready=n;
    const installed = document.activeElement;
    buttons.forEach(el => {
      el.disabled = Number(el.dataset.part) < n;
      el.classList.remove('hint');
    });
    steps.forEach((step,i) => {
      step.classList.toggle('fitted',i<n);
      step.classList.toggle('ready',i===n);
    });
    byId('blueprint').style.opacity=n<3?'1':'0';
    byId('rocket-flag').style.opacity=n<3?'0':'1';
    if (n<3 && buttons.some(el=>el===installed)) buttons.find(el=>!el.disabled)?.focus({preventScroll:true});
    pieces.forEach((el,i) => { el.style.opacity=i<n?'1':'0'; el.removeAttribute('transform'); });
    byId('tool').removeAttribute('transform');
    byId('pip').removeAttribute('transform');
    sparks.style.opacity='0';
    byId('built').textContent = n<3 ? (n+1)+' of 3 · '+clues[n] : 'Nikola Tesla is ready for takeoff!';
  }
  // Choose and fit one piece at a time. Never advance on a timer or penalise a guess.
  function fit(/** @type {number} */ partNumber) {
    if (flight>=0 || ready>=3 || building) return;
    if (partNumber!==ready) {
      buttons.find(el=>Number(el.dataset.part)===ready)?.classList.add('hint');
      byId('built').textContent=(ready+1)+' of 3 · '+help[ready];
      return;
    }
    const n=ready, part=pieces[n], start=performance.now();
    const duration=440;
    function frame(/** @type {number} */ now) {
      const t=calm?1:clamp((now-start)/duration), pull=1-smooth(t/.68);
      part.style.opacity=String(clamp(t*5));
      const bounce = t<.68 ? 0 : Math.sin((t-.68)*Math.PI/.32)*4;
      const dy = [-50,-105,-90][n]*pull+bounce;
      move(part,`translate(${[85,55,30][n]*pull} ${dy}) rotate(${pull*[28,-15,28][n]} 60 80)`);
      const reach=Math.sin(t*Math.PI);
      move(byId('pip'),`translate(${reach*14} ${-reach*(n*39+6)}) rotate(${reach*7})`);
      move(byId('tool'),`rotate(${-35*reach+55*smooth(t*6-3)} 36 11)`);
      move(sparks,`translate(${x-[42,29,24][n]*k} ${y-[26,74,128][n]*k}) scale(${k*smooth(t*4-2)})`);
      sparks.style.opacity = String(clamp(1-Math.abs(t-.76)*4.5));
      if (t<1) { building=requestAnimationFrame(frame); return; }
      building=0;
      tick();
      assembled(n+1);
      if (ready===3) onReady();
    }
    frame(start);
  }
  for (const button of buttons) button.addEventListener('click',()=>fit(Number(button.dataset.part)));

  /** @param {number} index @param {number} t */
  function fly(index,t) {
    flight=index;
    phase=t;
    const {path,length}=routes[index];
    const hop=smooth(t/.23), turn=smooth((t-.18)/.21), distance=smooth((t-.22)/.78)*length;
    const a=path.getPointAtLength(distance), b=path.getPointAtLength(distance+2);
    const angle=(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI+90)*turn;
    const lift=k*(1-.64*smooth(t));
    move(pip,`translate(${x-119*k*(1-hop)} ${y-k*(62+29*hop+Math.sin(hop*Math.PI)*89)}) scale(${1.09*k*(1-.79*hop)})`);
    pip.style.opacity=hop>.97?'0':'1';
    byId('tool').style.opacity=hop>.12?'0':'1';
    rocket.classList.toggle('boarded',hop>.97);
    rocket.classList.toggle('boost',t>.21);
    move(rocket,`translate(${a.x} ${a.y}) rotate(${angle}) scale(${lift})`);
    const puff=clamp((t-.19)*3);
    move(vapor,`translate(0 ${-24*puff}) scale(${1+2.4*puff} ${1+puff})`);
    vapor.style.opacity=String(.85*Math.sin(puff*Math.PI));
  }
  /** @param {boolean} still @param {boolean} [intro] */
  function reset(still,intro=false) {
    calm=still;
    cancelAnimationFrame(building);
    flight=-1;
    count(0);
    building=0;
    light(-1);
    byId('built').textContent='';
    byId('tool').style.opacity=pip.style.opacity='1';
    vapor.style.opacity='0';
    rocket.classList.remove('boarded','boost');
    assembled(intro ? 0:3);
    layout();

  }
  new ResizeObserver(layout).observe(stage);
  return {reset, light, fly, count, rumble, start(/** @type {number} */ index) {
    cancelAnimationFrame(building);
    assembled(3);
    light(index);
    fly(index,0);
  }};
}
