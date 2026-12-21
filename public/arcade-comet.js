// Shots are two integer controls, independent of screen size and animation.
// A sideways pull curves every shot: x(t) = aim*t + gravity*t², y(t) = power*t.
const THROWS = 5, RADIUS = 28, X = 170, Y = 164;

/** @param {number} seed @param {number} index */
function course(seed, index) {
  let n = (seed + Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  n = (n ^ (n >>> 15)) >>> 0;
  const gravity = (n & 1 ? 1 : -1) * (12 + index * 6);
  // Construct reachable targets with space to see the outer edge.
  const target = gravity + (n >>> 1) % 141 - 70;
  const power = 54 + (n >>> 16) % 47;
  return { gravity, target, power };
}

/** @param {number} aim @param {number} power */
function encode(aim, power) {
  return power * 201 + aim + 100;
}

/** @param {number} seed @param {readonly number[]} actions @param {boolean} relaxed */
export function simulate(seed, actions, relaxed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || typeof relaxed !== 'boolean'
    || !Array.isArray(actions) || actions.length > THROWS) return null;
  let points = 0, longest = 0, precision = 0, hits = 0;
  const shots = [];
  for (const [i, value] of actions.entries()) {
    if (!Number.isInteger(value) || value < 0 || value > encode(100, 100)) return null;
    const field = course(seed, i);
    const aim = value % 201 - 100, power = Math.floor(value / 201);
    const dx = aim + field.gravity - field.target, dy = power - field.power;
    // Keep comparisons in tenths of a board unit, including exact edge hits.
    const squared = (dx * 10) ** 2 + (dy * 13) ** 2;
    const hit = squared <= (RADIUS * 10) ** 2;
    const valueOfShot = Math.max(0, 100 - Math.round(Math.sqrt(squared) / 5));
    if (hit) {
      hits++;
      longest = Math.max(longest, Math.round(Math.sqrt((aim + field.gravity) ** 2 + (power * 1.3) ** 2)));
    }
    precision = Math.max(precision, valueOfShot);
    points += valueOfShot;
    shots.push({ hit, points: valueOfShot });
  }
  const done = actions.length === THROWS;
  return { done, won: done && hits >= 3, score: points, stats: { precision, longest, points }, shots };
}

/** @param {number} seed @param {boolean} _relaxed @param {boolean} smart */
export function bot(seed, _relaxed, smart) {
  return Array.from({length: THROWS}, (_, i) => {
    const { target, gravity, power } = course(seed, i);
    // Pip judges by eye. Beep corrects for almost all of the pull.
    const aim = target - Math.round(gravity * (smart ? .9 : .4));
    const estimate = Math.round(power / (smart ? 5 : 20)) * (smart ? 5 : 20);
    return encode(aim, estimate);
  });
}

const rink = `<svg class="comet-rink" viewBox="0 0 340 240" fill="none" aria-hidden="true">
  <g fill="#e9ddff">${Array.from({ length: 68 }, (_, i) =>
    `<circle cx="${(17+i*101)%340}" cy="${(73+i*i*31)%240}" r="${i%3*.42+.45}" opacity="${.28+i%5*.15}"/>`
  ).join('')}</g>
  <g stroke="#d3cdfa" opacity=".14" stroke-dasharray="2 7">
    <path d="M170 8V235M120 8V235M220 8V235M70 8V235M270 8V235M10 34H330M10 99H330M10 164H330"/>
  </g>
  <g class="comet-moon">
    <ellipse rx="47" ry="12" transform="rotate(-28)" stroke="#ffb59c" stroke-width="2"/>
    <circle r="31" fill="#ad526d" stroke="#fd9c90" stroke-width="2"/>
    <path d="M-26-16Q14-45 26-9T-22 20Q-36 4-26-16" fill="#f5897f"/>
    <path d="M-28-10Q-4-7 11-27M-28 12Q18 7 28-14" stroke="#ffbf8d" stroke-width="8"/>
    <path d="M-47 0A47 12 0 0 0 47 0" transform="rotate(-28)" stroke="#ffde9a" stroke-width="4"/>
  </g>
  <g class="comet-target" stroke="#fff9dc">
    <circle r="28" fill="#fa727e" stroke-width="2.5"/><circle r="19" fill="#fff6e3"/>
    <circle r="11" fill="#f56677"/><circle r="4" fill="#fff6e3"/>
    <path d="M-34 0H-26M26 0H34M0-34V-26M0 26V34" stroke-width="2" stroke-linecap="round"/>
  </g>
  <path class="comet-guide" stroke="#fcf5c5" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 9"/>
  <path class="comet-trail" stroke="#ffe494" stroke-width="5" stroke-linecap="round"/>
  <path d="M142 166L125 209H215L198 166Z" fill="#fff8d90e" stroke="#cad6ff5e"/>
  <path d="M153 190L170 201 187 190M153 203L170 214 187 203" stroke="#a9b5ed" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path class="comet-pull" stroke="#9beedb" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 5"/>
  <g class="comet-rock">
    <circle r="23" fill="#ffc57226"/><circle r="16" fill="#ffc254" stroke="#fff8d7" stroke-width="2.5"/>
    <path d="M-13 3Q-3 15 13-1Q10 19-9 12Z" fill="#e68861"/>
    <g fill="#20234a"><ellipse cx="-5" cy="-2" rx="1.8" ry="3"/><ellipse cx="5" cy="-2" rx="1.8" ry="3"/></g>
    <path d="M-3.5 4Q0 8 3.5 4M-11-7L-6-11" stroke="#20234a" stroke-width="1.8" stroke-linecap="round"/>
  </g>
</svg>`;

/** @param {HTMLElement} root @param {import('./arcade-types.js').ArcadeContext} ctx */
export function mount(root, ctx) {
  const panel = document.createElement('section');
  panel.className = 'pa-comet';
  panel.innerHTML = `<div class="comet-count"></div>
    ${rink}
    <div class="comet-settings">
      <div class="comet-field" role="status"></div>
      <label><span></span><input type="range" min="-100" max="100" value="0"><b></b></label>
      <label><span></span><input type="range" min="0" max="100" value="70"><b></b></label>
      <button type="button"></button>
      <small></small>
    </div>`;
  root.replaceChildren(panel);
  const scope = new AbortController(), options = {signal: scope.signal};
  const { seed, actions, relaxed, t } = ctx;
  const motion = !relaxed && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [aim, power] = panel.querySelectorAll('input');
  const [aimLabel, powerLabel] = panel.querySelectorAll('span');
  const [aimValue, powerValue] = panel.querySelectorAll('b');
  const board = /** @type {SVGSVGElement} */ (panel.querySelector('svg'));
  const launch = /** @type {HTMLButtonElement} */ (panel.querySelector('button'));
  const count = /** @type {HTMLElement} */ (panel.querySelector('.comet-count'));
  const field = /** @type {HTMLElement} */ (panel.querySelector('.comet-field'));
  const rock = board.querySelector('.comet-rock'), guide = board.querySelector('.comet-guide');
  const trail = board.querySelector('.comet-trail'), pull = board.querySelector('.comet-pull');
  let target = course(seed, actions.length);
  let frame = 0, timer = 0, busy = false;
  /** @type {{x:number,y:number,id:number}|null} */
  let drag = null;

  aimLabel.textContent = t('Aim');
  powerLabel.textContent = t('Power');
  launch.textContent = t('Launch');
  const hint = panel.querySelector('small');
  if (hint) hint.textContent = t('Pull back and release');
  const signed = (/** @type {number} */ n) => n > 0 ? '+' + n : String(n);
  const clamp = (/** @type {number} */ n, /** @type {number} */ min) => Math.min(100, Math.max(min, Math.round(n)));

  // The drawn curve and the replay land at exactly the same point.
  function path(/** @type {number} */ u) {
    const dx = aim.valueAsNumber * u, dy = -power.valueAsNumber * 1.3 * u;
    const x = X + dx + target.gravity * u * u, y = Y + dy;
    return { x, y, d: `M${X} ${Y}Q${X + dx / 2} ${Y + dy / 2} ${x} ${y}` };
  }
  function preview() {
    aimValue.textContent = signed(aim.valueAsNumber);
    powerValue.textContent = power.value + '%';
    guide?.setAttribute('d', path(relaxed ? 1 : .72).d);
    pull?.setAttribute('d', drag ? `M${X} ${Y}l${-aim.valueAsNumber * .65} ${power.valueAsNumber * .65}` : '');
    rock?.setAttribute('transform', `translate(${X} ${Y})`);
    trail?.setAttribute('d', '');
  }
  function reset() {
    const state = simulate(seed, actions, relaxed);
    if (!state) return;
    count.replaceChildren(...Array.from({length:THROWS}, (_, i) => {
      const pip = document.createElement('span');
      const result = state.shots[i];
      pip.textContent = result ? (result.hit ? '✓ ' : '') + result.points : String(i+1);
      if (result) pip.className = result.hit ? 'hit' : 'miss';
      if (actions.length === i) pip.setAttribute('aria-current', 'step');
      return pip;
    }));
    busy = state.done;
    aim.disabled = power.disabled = busy;
    launch.setAttribute('aria-disabled', String(busy));
    if (busy) return;
    target = course(seed, actions.length);
    const { target: x, power: y, gravity } = target;
    board.querySelector('.comet-moon')?.setAttribute('transform', `translate(${gravity > 0 ? 328 : 12} 152)`);
    board.querySelector('.comet-target')?.setAttribute('transform', `translate(${X+x} ${Y-y*1.3})`);
    field.textContent = t('Target') + ' ' + signed(x) + ' · ' + y + '%   ' + t('Gravity') + ' ' + signed(gravity);
    preview();
  }
  function shoot() {
    if (busy || drag) return;
    const shot = encode(aim.valueAsNumber, power.valueAsNumber);
    if (!ctx.act(shot)) return;
    busy = true;
    aim.disabled = power.disabled = true;
    launch.setAttribute('aria-disabled', 'true');
    guide?.setAttribute('d', '');
    pull?.setAttribute('d', '');
    ctx.note(392, .15);
    const start = performance.now();
    function fly(/** @type {number} */ now) {
      const u = motion ? Math.min(1, Math.max(0, now - start) / 360) : 1;
      const {x, y, d} = path(u);
      trail?.setAttribute('d', d);
      rock?.setAttribute('transform', `translate(${x} ${y}) rotate(${u * 360})`);
      if (u < 1) { frame = requestAnimationFrame(fly); return; }
      const result = simulate(seed, actions, relaxed)?.shots.at(-1);
      if (!result) return;
      field.textContent = '+' + result.points + (result.hit ? ' ✓' : '');
      ctx.note(result.hit ? 783.99 : 293.66, .22);
      if (actions.length < THROWS) timer = window.setTimeout(reset, 480);
      else reset();
    }
    fly(start);
  }
  function point(/** @type {PointerEvent} */ e) {
    const matrix = board.getScreenCTM();
    return matrix && new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  }
  board.addEventListener('pointerdown', e => {
    if (busy || drag || e.button !== 0) return;
    const p = point(e);
    if (!p) return;
    drag = {x:p.x, y:p.y, id:e.pointerId};
    board.setPointerCapture(e.pointerId);
  },options);
  function dragTo(/** @type {DOMPoint} */ p) {
    if (!drag) return;
    aim.valueAsNumber = clamp((drag.x - p.x) / .65, -100);
    power.valueAsNumber = clamp((p.y - drag.y) / .65, 0);
    preview();
  }
  board.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const p = point(e);
    if (p) dragTo(p);
  },options);
  board.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const p = point(e), start = drag;
    if (p && p.y - start.y >= 5) dragTo(p);
    drag = null;
    if (p && p.y - start.y >= 5) shoot();
    else preview();
  },options);
  board.addEventListener('lostpointercapture', e => {
    if (drag && drag.id === e.pointerId) { drag = null; preview(); }
  }, options);
  aim.addEventListener('input', preview, options);
  power.addEventListener('input', preview, options);
  launch.addEventListener('click', shoot, options);
  reset();
  return () => { scope.abort(); cancelAnimationFrame(frame); clearTimeout(timer); panel.remove(); };
}
