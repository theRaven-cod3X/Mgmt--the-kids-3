// The page already has its destinations. Only an exact, local stop may be selected.
// A copied link, browser history and a keyboard follow the same route.
function itinerary() {
  const panel = document.querySelector('.story');
  const picker = document.querySelector('.orbit, .stations');
  const back = document.querySelector('.back');
  const next = document.querySelector('.next');
  const forward = document.querySelector('.next span');
  const steps = document.querySelector('.steps');
  const jump = document.querySelector('.jump');
  if (!(panel instanceof HTMLElement && picker instanceof HTMLElement &&
        back instanceof HTMLAnchorElement && next instanceof HTMLAnchorElement &&
        forward instanceof HTMLElement && steps instanceof HTMLElement && jump instanceof HTMLButtonElement)) return;
  const links = /** @type {HTMLAnchorElement[]} */ ([...picker.querySelectorAll('a[href^="#"]')]);
  const cards = [...panel.querySelectorAll('article')];
  if (!cards.length || cards.length !== links.length || cards.some((c, i) => '#' + c.id !== links[i].hash)) return;
  const orbit = picker.classList.contains('orbit');
  const screen = matchMedia(orbit ? '(max-width: 940px)' : '(max-width: 1050px)');
  const position = (/** @type {string} */ hash) => links.findIndex(a => a.hash === hash);
  const start = Math.max(0, links.findIndex(a => a.hasAttribute('aria-current')));
  const current = () => position(location.hash) < 0 ? start : position(location.hash);
  const wrap = (/** @type {number} */ n) => (n + cards.length) % cards.length;
  const name = (/** @type {number} */ n) => (orbit ? links[n].querySelector('span') : cards[n].querySelector('h2'))?.textContent || '';
  const pointer = document.querySelector('.pointer');
  const title = document.title;
  let active = current(), bearing = active;
  panel.classList.add('enhanced');
  const choose = (/** @type {number} */ i, /** @type {'read'|'pick'|'stay'} */ focus) => {
    const delta = i - active;
    const turn = Math.abs(delta) > cards.length / 2 ? delta - Math.sign(delta) * cards.length : delta;
    bearing += turn;
    panel.dataset.turn = turn < 0 ? 'back' : turn > 0 ? 'forward' : 'start';
    active = i;
    const link = links[i];
    for (const [j, card] of cards.entries()) {
      card.hidden = j !== i;
      if (j === i) links[j].setAttribute('aria-current','step');
      else links[j].removeAttribute('aria-current');
    }
    if (orbit && pointer instanceof SVGElement) {
      pointer.style.setProperty('--bearing', (bearing * 45) + 'deg');
      document.documentElement.style.setProperty('--accent', getComputedStyle(link).getPropertyValue('--tone'));
    }
    const previous = wrap(i - 1), following = wrap(i + 1);
    back.setAttribute('href', links[previous].hash);
    next.setAttribute('href', links[following].hash);
    back.setAttribute('aria-label', 'Back to ' + name(previous));
    forward.textContent = (following === (orbit ? start : 0) ? 'Return to ' : 'Next · ') + name(following);
    document.title = name(i) + ' · ' + title;
    for (const other of document.querySelectorAll('a[data-sibling]')) {
      if (!(other instanceof HTMLAnchorElement)) continue;
      const shared = other.dataset.sibling?.split(' ').includes(cards[i].id);
      other.hash = !orbit || shared ? link.hash : '';
    }
    if (focus === 'pick') link.focus();
    if (focus === 'read') {
      cards[i].querySelector('h2')?.focus({preventScroll:true});
      const box = panel.getBoundingClientRect();
      if (screen.matches || box.top < 0 || box.top + 160 > innerHeight) panel.scrollIntoView({block:'start'});
    }
  };
  function visit(/** @type {number} */ i, /** @type {'read'|'pick'} */ focus) {
    const hash = links[i].hash;
    if (location.hash !== hash) {
      try { history.pushState(null, '', hash); }
      catch { location.hash = hash; }
    }
    choose(i, focus);
  }
  for (const a of document.querySelectorAll('a[href^="#"]')) {
    if (!(a instanceof HTMLAnchorElement)) continue;
    a.addEventListener('click', event => {
      if (event.defaultPrevented || event.button || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey ||
          a.target || a.hasAttribute('download')) return;
      const i = position(a.hash);
      if (i < 0) return;
      event.preventDefault();
      visit(i, 'read');
    });
  }
  picker.addEventListener('keydown', e => {
    if (!(e.target instanceof HTMLAnchorElement) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const i = links.indexOf(e.target);
    if (i === -1) return;
    /** @type {Record<string,number>} */
    const keys = { ArrowRight:i+1, ArrowDown:i+1, ArrowLeft:i-1, ArrowUp:i-1, Home:0, End:cards.length-1 };
    if (!Object.hasOwn(keys,e.key)) return;
    e.preventDefault();
    visit(wrap(keys[e.key]),'pick');
  });
  jump.addEventListener('click', () => {
    links[active].focus({preventScroll:true});
    // Centre the chosen animal even when the whole trail is taller than the phone.
    const target = picker.getBoundingClientRect().height <= innerHeight ? picker : links[active];
    target.scrollIntoView({block:'center'});
  });
  steps.hidden = jump.hidden = false;
  choose(active, 'stay');
  addEventListener('hashchange', () => choose(current(), 'stay'));
  addEventListener('pageshow', () => choose(current(), 'stay'));
}

function blinker() {
  const button = document.querySelector('.wake');
  const board = document.querySelector('.blinker');
  const result = document.querySelector('.result');
  if (!(button instanceof HTMLButtonElement && board && result)) return;
  let step = 0;
  button.hidden = false;
  button.addEventListener('click', () => {
    const vertical = ++step % 2 === 1;
    const cells = vertical ? [7,12,17] : [11,12,13];
    board.querySelectorAll('i').forEach((el,i) => el.classList.toggle('lit', cells.includes(i)));
    const shape = vertical ? 'a vertical line' : 'a horizontal row';
    board.setAttribute('aria-label', 'Three bright squares in ' + shape);
    result.textContent = 'Step ' + step + ' · ' + (vertical ? 'The line stands up.' : 'The first picture is back.');
  });
}

// Use precisely the two boards in the reviewed lullaby. No downloads, recording,
// automatic resumption or background playback. Each play action creates a new context.
function lullaby() {
  const source = document.querySelector('.score');
  const buttons = [...document.querySelectorAll('button.sound')].filter(el => el instanceof HTMLButtonElement);
  if (!(source instanceof HTMLElement) || !buttons.length || typeof AudioContext !== 'function') return;
  const beat = Number(source.dataset.beat);
  const score = /** @type {number[][][]} */ (JSON.parse(source.dataset.score || '[]'));
  const label = (/** @type {boolean} */ on) => {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(on));
      const text = button.querySelector('span');
      if (text) text.textContent = (on ? 'Stop' : 'Play') + ' Pip’s lullaby';
    }
  };
  if (!Number.isFinite(beat) || beat <= 0 || score.length !== 2) return;
  const pixels = [...document.querySelectorAll('.stave i')];
  const before = pixels.map(p => p.classList.contains('lit'));
  const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  /** @type {AudioContext | null} */
  let playing = null;
  let timer = 0, deadline = 0;
  const stop = () => {
    const ctx = playing;
    playing = null;
    clearTimeout(timer);
    clearTimeout(deadline);
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
    label(false);
    pixels.forEach((p,i) => { p.classList.remove('beat'); p.classList.toggle('lit',before[i]); });
  };
  const toggle = async (/** @type {HTMLButtonElement} */ trigger) => {
    if (playing) { stop(); return; }
    if (document.hidden) return;
    for (const el of document.querySelectorAll('.sound-state')) el.textContent = '';
    /** @type {AudioContext | undefined} */
    let ctx;
    const unavailable = () => {
      // A late completion from an old play must leave a newer one alone.
      if (ctx && playing !== ctx) return;
      stop();
      const status = trigger.closest('section')?.querySelector('.sound-state');
      if (status) status.textContent = 'Sound is unavailable. You can still try the three squares in the letter.';
    };
    try {
      ctx = new AudioContext();
      playing = ctx;
      label(true);
      // Some browsers leave resume() pending when the device has no audio output.
      deadline = window.setTimeout(unavailable, 3500);
      await ctx.resume();
      if (playing !== ctx) return;
      clearTimeout(deadline);
      if (document.hidden) { stop(); return; }
      if (ctx.state !== 'running') { unavailable(); return; }
      deadline = window.setTimeout(unavailable, (32 * beat + 2) * 1000);
      const audio = ctx;
      const start = audio.currentTime + 0.045;
      /** @param {number} frequency @param {number} when @param {boolean} bass */
      const sound = (frequency,when,bass) => {
        const gain = audio.createGain(), tone = audio.createOscillator();
        tone.type = bass ? 'triangle' : 'sine';
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001,when);
        gain.gain.exponentialRampToValueAtTime(bass ? .065 : .055, when+.017);
        gain.gain.exponentialRampToValueAtTime(.0001, when+(bass ? 1.18 : .82));
        tone.connect(gain); gain.connect(audio.destination);
        tone.start(when); tone.stop(when+1.23);
      };
      for (const [bar,board] of score.entries()) {
        for (const [column, notes] of board.entries()) {
          const when = start + (bar*16+column)*beat;
          for (const f of notes) sound(f,when,false);
          if (column % 4 === 0) sound(bar ? 98 : 130.81,when,true);
        }
      }
      const tick = () => {
        if (playing !== audio) return;
        const n = Math.max(0, Math.floor((audio.currentTime - start) / beat));
        if (n >= 32 || document.hidden || audio.state !== 'running') { stop(); return; }
        if (!motion.matches && !document.documentElement.classList.contains('large')) {
          pixels.forEach((p,i) => {
            p.classList.toggle('beat', i % 16 === n%16);
            p.classList.toggle('lit', n < 16 ? before[i] : p.hasAttribute('data-next'));
          });
        }
        timer = window.setTimeout(tick, Math.max(16, 1000*(start+(n+1)*beat-audio.currentTime)));
      };
      tick();
    } catch { unavailable(); }
  };
  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener('click', () => void toggle(button));
  }
  addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
}

function letterLinks() {
  if (!document.querySelector('.letter')) return;
  function keepChapter() {
    const known = ['#chapters', '#letter', '#listen', '#dedications', '#last-line'];
    for (const link of document.querySelectorAll('a[data-sibling]')) {
      if (link instanceof HTMLAnchorElement) link.hash = known.includes(location.hash) ? location.hash : '';
    }
  }
  keepChapter();
  addEventListener('hashchange', keepChapter);
}

// The letter one chapter at a time. The opening belongs to the first. Without this script the letter reads as one page.
function letterChapters() {
  const row = document.getElementById('chapters');
  const links = /** @type {HTMLAnchorElement[]} */ (row ? [...row.querySelectorAll('a[href^="#"]')] : []);
  const chapters = links.map((a) => document.getElementById(a.hash.slice(1))?.closest('section'));
  if (!row || !links.length || chapters.some((c) => !c)) return;
  const opening = document.querySelector('.night');
  const next = document.createElement('a');
  next.className = 'to-chapters to-next';
  row.closest('.letter')?.append(next);
  let shown = -1;
  const show = () => {
    const asked = links.findIndex((a) => a.hash === location.hash);
    const at = asked >= 0 ? asked : Math.max(0, shown);
    if (at === shown) return false;
    shown = at;
    for (const [i, chapter] of chapters.entries()) {
      chapter?.classList.toggle('away', i !== at);
      if (i === at) links[i].setAttribute('aria-current', 'true'); else links[i].removeAttribute('aria-current');
    }
    opening?.classList.toggle('away', at !== 0);
    const following = links[at + 1];
    next.hidden = !following;
    if (following) { next.href = following.hash; next.textContent = 'Next · ' + (following.lastChild?.textContent || '').trim() + ' →'; }
    return true;
  };
  // The browser could not move to a chapter that was not there yet. Its heading takes the focus, below the row.
  const arrive = () => {
    if (!show() || links[shown].hash !== location.hash) return;
    document.getElementById(location.hash.slice(1))?.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  arrive();
  addEventListener('hashchange', arrive);
}

itinerary();
letterLinks();
letterChapters();
blinker();
lullaby();
