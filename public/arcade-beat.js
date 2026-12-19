// Four bars on the same pentatonic scale and 300 ms pulse as sound.js.
// The two pairs of paws alternate, so a duet can share one keyboard or screen.
const NOTES = [523.25, 587.33, 659.25, 783.99];
const STEPS = [4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 3, 2, 2, 3, 2, 2];
const COUNT = STEPS.length;
const WINDOW = 275;

/** @param {number} seed */
function song(seed) {
  let n = seed;
  return STEPS.map((_, i) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return (i % 2) * 2 + (n >>> 31);
  });
}

// Only the selected paw and a coarse grade travel with a replay. No timestamps.
// 0 is a rest, 1..4 a tap, 5..8 an on-beat tap. Untimed play uses 1..4 only.
/** @param {number} seed @param {readonly number[]} actions @param {boolean} relaxed */
export function simulate(seed, actions, relaxed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || typeof relaxed !== 'boolean' || !Array.isArray(actions) || actions.length > COUNT) return null;
  const paws = song(seed);
  let score = 0, hits = 0, run = 0, streak = 0, perfect = 0;
  const grades = [];
  for (const [i, value] of actions.entries()) {
    if (!Number.isInteger(value) || value < (relaxed ? 1 : 0) || value > (relaxed ? 4 : 8)) return null;
    const hit = value > 0 && (value - 1) % 4 === paws[i];
    const clean = hit && (relaxed || value > 4);
    if (hit) {
      hits++;
      run++;
      streak = Math.max(run, streak);
      if (clean) perfect++;
      score += (clean ? 100 : 65) + (run - 1) * 5;
    } else run = 0;
    grades.push(clean ? 2 : hit ? 1 : 0);
  }
  const done = actions.length === COUNT;
  const accuracy = actions.length ? Math.round(hits * 100 / actions.length) : 0;
  return { done, won: done && hits >= 10, score, stats: { accuracy, streak, perfect }, run, grades, paws };
}

/** @param {number} seed @param {boolean} relaxed @param {boolean} smart */
export function bot(seed, relaxed, smart) {
  let n = (seed ^ 0x517cc1b7) >>> 0;
  return song(seed).map(paw => {
    n = (Math.imul(n, 22695477) + 1) >>> 0;
    const roll = n >>> 24;
    if (roll < (smart ? 20 : 74)) return (paw ^ 1) + 1;
    return paw + 1 + (!relaxed && roll >= (smart ? 85 : 187) ? 4 : 0);
  });
}

const pawArt = `<svg viewBox="0 0 56 50" fill="currentColor" aria-hidden="true">
  <ellipse cx="9" cy="21" rx="6" ry="8" transform="rotate(-25 9 21)"/>
  <ellipse cx="21" cy="11" rx="6" ry="9" transform="rotate(-8 21 11)"/>
  <ellipse cx="35" cy="11" rx="6" ry="9" transform="rotate(8 35 11)"/>
  <ellipse cx="47" cy="21" rx="6" ry="8" transform="rotate(25 47 21)"/>
  <path d="M28 22C20 22 9 34 10 41S21 47 28 45S44 50 46 41S36 22 28 22"/>
</svg>`;

// Bonnie and Pip share the little stage. All illustration and cues work muted.
const stage = `<svg class="beat-cast" viewBox="0 0 340 123" aria-hidden="true" fill="none">
  <path fill="#f3caa51a" d="M69 0H107L164 108H9Z"/><path fill="#a8e9ff1a" d="M231 0H270L329 108H177Z"/>
  <ellipse cx="88" cy="105" rx="72" ry="11" fill="#fdc67744"/><ellipse cx="251" cy="105" rx="72" ry="11" fill="#8eead344"/>
  <g stroke-width="3.5" stroke="#291935" stroke-linecap="round" stroke-linejoin="round">
    <g class="beat-bonnie">
      <path d="M109 85Q142 98 131 68" stroke="#bb6a39" stroke-width="8"/><circle cx="130" cy="65" r="8" fill="#e99f5a"/>
      <path fill="#cb7843" d="M65 76Q51 97 63 102H112Q125 97 110 75Z"/>
      <g fill="#f2b56c"><ellipse cx="71" cy="99" rx="14" ry="7"/><ellipse cx="104" cy="99" rx="14" ry="7"/></g>
      <rect x="64" y="71" width="48" height="13" rx="6" fill="#ea5274"/><circle cx="87" cy="85" r="6" fill="#ffdc72"/>
      <g class="beat-yap">
        <path fill="#e19552" d="M53 51Q45 21 71 20Q85 0 100 19Q126 16 122 51C128 90 47 90 53 51Z"/>
        <path fill="#9c512f" d="M58 31C40 22 23 48 32 56C26 69 44 79 50 70Q59 65 58 31ZM117 32C139 19 152 51 142 58C149 68 133 80 121 69Q115 60 117 32Z"/>
        <path d="M62 36Q52 19 73 18Q82 4 94 13Q114 9 114 28Q116 40 100 37Q87 44 79 37Q70 43 62 36" fill="#edae64"/>
        <g fill="#291935"><ellipse cx="72" cy="49" rx="3" ry="4"/><ellipse cx="103" cy="49" rx="3" ry="4"/></g>
        <ellipse cx="87" cy="64" rx="20" ry="13" fill="#ffda91" stroke="none"/>
        <path d="M81 61Q78 55 87 55T94 61Q87 70 81 61" fill="#291935"/>
        <path d="M80 68Q87 70 95 68Q93 84 87 82T80 68Z" fill="#ff7280"/>
      </g>
    </g>
    <g class="beat-pip" stroke="#141937">
      <path d="M235 38L228 20M265 38L273 20"/><g fill="#8eead3"><circle cx="227" cy="17" r="6"/><circle cx="274" cy="17" r="6"/></g>
      <path fill="#fffdf0" d="M217 65Q189 43 195 64Q207 85 218 79M282 65Q309 43 305 64Q293 85 282 79"/>
      <path d="M217 97V63A33 32 0 0 1 283 63V97L272 89 261 97 250 89 239 97 228 89Z" fill="#fffdf0"/>
      <path d="M229 60Q235 50 241 60M259 60Q265 50 271 60M242 69Q250 79 258 69"/>
      <g fill="#ff9a99" stroke="none"><ellipse cx="231" cy="68" rx="6" ry="3"/><ellipse cx="269" cy="68" rx="6" ry="3"/></g>
    </g>
    <path class="beat-bark" d="M137 76L146 73M136 81L150 84M132 86L139 92" stroke="#ffda7c"/>
    <path d="M164 60V37L184 31V53M164 44L184 38" stroke="#ffda7c" stroke-width="4"/>
    <g fill="#ffda7c" stroke="none"><ellipse cx="159" cy="60" rx="7" ry="5"/><ellipse cx="179" cy="53" rx="7" ry="5"/></g>
  </g>
  <g fill="#fff4b1"><path d="M25 14L28 21 35 24 28 27 25 34 22 27 15 24 22 21ZM310 18L313 25 320 28 313 31 310 38 307 31 300 28 307 25ZM169 76L172 83 179 86 172 89 169 96 166 89 159 86 166 83Z"/></g>
</svg>`;

/** @param {HTMLElement} root @param {import('./arcade-types.js').ArcadeContext} ctx */
export function mount(root, ctx) {
  const panel = document.createElement('section');
  panel.className = 'pa-beat';
  panel.classList.toggle('beat-duet', !!ctx.duet);
  panel.innerHTML = `${stage}
    <div class="beat-steps" aria-hidden="true">${'<i></i>'.repeat(COUNT)}</div>
    <div class="beat-hud"><span></span><strong></strong><span></span></div>
    <div class="beat-pads">${NOTES.map((_, i) =>
      `<button type="button" aria-keyshortcuts="${i+1}"><i aria-hidden="true"></i>${pawArt}<b>${i+1}</b></button>`
    ).join('')}</div>
    <div class="beat-call"><span></span> <strong role="status"></strong></div>`;
  root.replaceChildren(panel);
  const scope = new AbortController(), options = {signal: scope.signal};
  const pads = [...panel.querySelectorAll('button')];
  const steps = [...panel.querySelectorAll('.beat-steps i')];
  const [counter, feedback, streak] = panel.querySelectorAll('.beat-hud > *');
  const message = panel.querySelector('.beat-call strong');
  const instruction = panel.querySelector('.beat-call span');
  const {seed, actions, relaxed, t} = ctx;
  const getState = () => simulate(seed, actions, relaxed);
  let state = getState();
  if (!state || !message || !instruction) return () => panel.remove();
  instruction.textContent = t('Tap the glowing paw');
  const songPaws = state.paws;
  const motion = !relaxed && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.classList.toggle('beat-still', !motion);
  const start = actions.length;
  const schedule = [performance.now() + 1300];
  for (let i = 1; i < COUNT; i++) schedule.push(schedule[i - 1] + STEPS[i] * 300);
  const due = (/** @type {number} */ i) => schedule[i] - (schedule[start] - schedule[0]);
  let frame = 0, bark = 0, current = -1, played = -1;

  function redraw() {
    if (!state) return;
    const n = actions.length;
    steps.forEach((s, i) => s.className = ['miss','hit','perfect'][state?.grades[i] ?? -1] || '');
    counter.textContent = n + ' / ' + COUNT;
    feedback.textContent = state.grades.at(-1) === 2 ? t('Perfect') : state.grades.at(-1) === 1 ? '✓' : '';
    streak.textContent = t('Streak') + ' ' + state.run;
    panel.classList.toggle('beat-left', n % 2 === 0);
    if (state.done) {
      if (instruction) instruction.textContent = '♪';
      pads.forEach(p => { p.disabled = true; });
    }
  }

  function cue(/** @type {number} */ lane) {
    if (current === lane) return;
    current = lane;
    pads.forEach((p, i) => {
      p.classList.toggle('beat-on', i === lane);
      if (lane === i) p.setAttribute('aria-current', 'step');
      else p.removeAttribute('aria-current');
    });
    if (message) message.textContent = lane < 0 ? '' : String(lane + 1);
  }

  function sound(/** @type {number} */ i) {
    if (played === i) return;
    played = i;
    ctx.note(NOTES[songPaws[i]], .19);
    if (i % 4 === 0) {
      clearTimeout(bark);
      panel.classList.add('beat-yapping');
      ctx.note(329.63, .075);
      bark = window.setTimeout(() => {
        ctx.note(196, .105);
        panel.classList.remove('beat-yapping');
      }, 105);
    }
  }

  function commit(/** @type {number} */ value) {
    if (!state || state.done || !ctx.act(value)) return;
    state = getState();
    redraw();
    cue(relaxed && !state?.done ? songPaws[actions.length] : -1);
  }

  function tap(/** @type {number} */ lane) {
    if (!state || state.done) return;
    const i = actions.length, distance = Math.abs(performance.now() - due(i));
    if (!relaxed && distance > WINDOW) return;
    sound(i);
    commit(lane + 1 + (!relaxed && distance <= 125 ? 4 : 0));
  }

  function tick(/** @type {number} */ now) {
    if (!state || state.done || scope.signal.aborted) return;
    const i = actions.length;
    if (now >= due(i)) sound(i);
    if (now > due(i) + WINDOW) commit(0);
    else cue(now >= due(i) - WINDOW ? songPaws[i] : -1);
    if (motion) for (const [lane, p] of pads.entries()) {
      const next = songPaws.indexOf(lane, actions.length);
      const time = next === -1 ? Infinity : due(next) - now;
      p.style.setProperty('--cue', String(Math.max(0, Math.min(1, 1 - time / 1150))));
    }
    if (!state.done) frame = requestAnimationFrame(tick);
  }

  for (const [i, p] of pads.entries()) p.addEventListener('click', () => tap(i), options);
  panel.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || !/^[1-4]$/.test(e.key)) return;
    e.preventDefault();
    if (!e.repeat) tap(Number(e.key)-1);
  }, options);
  redraw();
  if (!state.done) {
    pads[0].focus({preventScroll:true});
    if (relaxed) cue(songPaws[start]);
    else tick(performance.now());
  }
  return () => { scope.abort(); cancelAnimationFrame(frame); clearTimeout(bark); panel.remove(); };
}
