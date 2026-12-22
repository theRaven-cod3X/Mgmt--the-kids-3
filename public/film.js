// Home, credits and farewell share one clock. Chapters contain text only, separate from the decorative SVG.
import { CREDITS, PIP_FRIENDS, LANGUAGES } from './config.js';
import { baseLanguage, t, plain } from './speak.js';
import { inEveryLanguage } from './spoken.js';
import { handbookText } from './handbook.js';
import { gameForShot, gameBadge, openSceneGame } from './scene-games.js';
import { journey } from './journey.js';
import { filmArt } from './film-art.js';
import { createFilmScore } from './film-score.js';
import { sound } from './sound.js';

/** @typedef {'opening' | 'credits' | 'finale'} Film */
/** @typedef {{ shot: Parameters<typeof filmArt>[0], title: string, lines: string[], seconds: number }} Chapter */
/** @param {Film} kind @returns {Chapter[]} */
export function chapters(kind) {
  const love = t('Made with love,') + ' ' + CREDITS.signature;
  const note = t('A dedication from the maker of the game. Nobody named here takes part in it or stands behind it.');
  if (kind === 'opening') return [
    { shot: 'title', title: t('PIP the Bot LLM'), lines: [t('{name} presents', { name: CREDITS.presenter }), t('Created by {makers}', { makers: CREDITS.makers })], seconds: 3 },
    { shot: 'mars', title: t('Pip the Bot is coming.'), lines: [CREDITS.lastWord], seconds: 3 },
    { shot: 'earth', title: t('Pip flies from Mars to Earth.'), lines: [t('Long live democracy.'), t('Long live the play.'), t('Long live Cosmos.')], seconds: 3 },
    { shot: 'city', title: t('A city at night'), lines: [t('The world is bringing gifts to children.')], seconds: 4 },
    { shot: 'window', title: t('Do you want to play with me?'), lines: [love], seconds: 5 },
  ];
  /** @type {Chapter[]} */
  const ending = [
    { shot: 'city', title: t('For my dad'), lines: [t('Daddy, I\'m not afraid of ghosts anymore. You helped me through that. Thanks a lot.')], seconds: 6 },
    { shot: 'window', title: t('And dedicated to'), lines: [t('Moms, dads, sisters and brothers'), t('But mostly, best friends')], seconds: 5 },
    { shot: 'family', title: t('Our 2+1 family'), lines: [t('For my one and only, my most beautiful wife-to-be'), t('For our dog Bonnie'), t('For my dad'), t('We have made a beautiful family. The rest is not as important.')], seconds: 10 },
    { shot: 'farewell', title: t('The end'), lines: [t('Thank you, you won the game.'), love], seconds: 7 },
  ];
  if (kind === 'finale') return ending;
  return [
    { shot: 'title', title: t('PIP the Bot LLM'), lines: [t('Presented by') + ' ' + CREDITS.presenter, t('Created by {makers}', { makers: CREDITS.makers })], seconds: 5 },
    { shot: 'mars', title: t('Starring'), lines: ['Pip  ·  Beep', t('The smooth snake'), t('The square snake'), t('The little planet')], seconds: 5 },
    { shot: 'earth', title: t('Rules of life'), lines: ['John Conway, 1970', t('Long live democracy.'), t('Long live the play.'), t('Long live Cosmos.')], seconds: 6 },
    { shot: 'city', title: t('Music'), lines: ['Pip  ·  ' + t('Dedicated to') + ' SAUL', note], seconds: 6 },
    { shot: 'window', title: t('The muses'), lines: ['SAUL  ·  John Conway  ·  The Ghost  ·  The Mentalist', 'Odin  ·  Slovácko  ·  Gaia  ·  Tayo', note], seconds: 8 },
    { shot: 'title', title: t('Pip’s heroes'), lines: [...PIP_FRIENDS.map((f) => f.icon + ' ' + (f.office ? t(f.who) : plain(f.who)) + ', ' + t(f.title)), note], seconds: 16 },
    { shot: 'mars', title: t('Dedicated to'), lines: [t('The Ghost, on Netflix, for its first pilot episode'), t('The Mentalist') + '  ·  ' + CREDITS.endName], seconds: 6 },
    { shot: 'earth', title: t('A note for Netflix'), lines: [t('Dear Netflix: we watched the pilot of The Ghost. Great. Now the ghost haunts our Tuesdays. Please renew it, and please keep the ghost. Five stars, minus one for not being the next episode yet.')], seconds: 13 },
    { shot: 'city', title: t('Translations, still waiting for native speakers'), lines: [Object.values(LANGUAGES).join(' · ')], seconds: 16 },
    { shot: 'title', title: t('Thanks to'), lines: [t('Every player, human or otherwise'), 'Claude  ·  Codex  ·  Gemini  ·  ChatGPT', love], seconds: 5 },
    ...ending,
  ];
}

/** @param {HTMLElement} host @param {Film} kind @param {boolean} calm @param {() => void} leave @param {() => void} [complete]
 * @param {{ onScore?: (game: string, score: number) => void }} [options] */
export function mountFilm(host, kind, calm, leave, complete = leave, { onScore } = {}) {
  const opening = kind === 'opening', list = chapters(kind), last = list.length - 1;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const scope = new AbortController(), audio = createFilmScore();
  let index = 0, running = !calm && !document.hidden, muted = true, epoch = 0;
  let frame = 0, since = performance.now(), elapsed = 0;
  sound.turnOff();

  /** @param {string} tag @param {string} cls @param {string} [value] */
  const element = (tag, cls, value) => {
    const node = document.createElement(tag); node.className = cls;
    if (value) node.textContent = value;
    return node;
  };
  /** @param {string} name @param {string} label @param {() => void} click */
  function control(name, label, click) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'film-' + name;
    button.textContent = label; button.dataset.tip = label;
    button.addEventListener('click', click, { signal: scope.signal });
    return button;
  }
  const main = element('section', 'film' + (calm ? ' film-still' : ''));
  const name = opening ? t('Opening film') : t('Credits');
  main.setAttribute('aria-label', name);
  const top = element('div', 'film-top'), count = element('span', 'film-count');
  count.dir = 'ltr';
  // A routing transition may take a frame. Release the clock and score before it starts.
  let finished = false;
  function finish(early = false) {
    if (finished || scope.signal.aborted) return;
    finished = true; freeze(); silence();
    if (early) leave(); else complete();
  }
  const stop = control('exit', opening ? t('Skip') : t('Close'), () => finish(true));
  const soundButton = control('sound', t('Music'), () => {
    if (!muted) return silence();
    const ticket = ++epoch;
    muted = false;
    soundButton.setAttribute('aria-pressed', 'true');
    error.textContent = '';
    audio.start(opening ? 'lullaby' : 'heart').then((ok) => {
      if (ticket !== epoch || ok) return;
      silence(); error.textContent = t('Sound is unavailable.');
    });
  });
  const error = element('span', 'film-error');
  error.setAttribute('role', 'status');
  top.append(element('strong', 'film-name', name), count, soundButton, stop);
  const pane = element('div', 'film-pane');
  const picture = element('div', 'film-picture' + (opening && running ? ' film-curtain' : '')), copy = element('div', 'film-copy');
  const leak = element('span', 'film-leak');
  leak.setAttribute('aria-hidden', 'true');
  picture.append(leak);
  const title = element('h2', 'film-title'), lines = element('div', 'film-lines');
  if (!opening) {
    title.tabIndex = -1;
    title.setAttribute('data-first', '');
  }
  copy.append(title, lines); pane.append(picture, copy);
  const narration = element('div', 'sr-only');
  narration.setAttribute('role', 'status');
  narration.setAttribute('aria-live', 'polite');
  narration.setAttribute('aria-atomic', 'false');
  const trail = journey('film', list.length);
  const actions = element('div', 'film-actions');
  // Keep the destination visible even if a visitor reads just one credit.
  const heroes = control('heroes', t('Unsung Heroes'), () => finish());
  heroes.dataset.tip = t(handbookText('hero.row'));
  const prev = control('back', t('Back'), () => move(index - 1, false));
  const replay = control('replay', t('Replay'), () => move(0, !calm));
  const pause = control('pause', t('Pause'), () => { if (running) { freeze(); silence(); } else run(); });
  const next = control('next', t('Next'), () => {
    if (index === last) return finish();
    move(index + 1, false);
    main.scrollIntoView({ block: 'start' });
  });
  // A chapter can finish without a game. Selecting one holds this exact frame
  // until the visitor returns, asks for the next scene or leaves the page.
  let closeGame = () => {};
  const completed = new Set();
  const playGame = control('game', '', () => {
    freeze(); silence();
    const chapter = index;
    const game = gameForShot(list[chapter].shot);
    const variant = list.slice(0, chapter).filter(c => c.shot === game.shot).length;
    closeGame = openSceneGame(game, {
      variant,
      onScore,
      scene: {
        label: next.textContent || t('Next scene'),
        advance: () => {
          if (scope.signal.aborted || chapter !== index) return;
          if (index === last) finish();
          else {
            move(index + 1, false);
            main.scrollIntoView({ block: 'start' });
            playGame.focus({ preventScroll: true });
          }
        },
      },
      solved: () => { completed.add(chapter); paintGame(); },
    });
  });
  playGame.setAttribute('aria-haspopup', 'dialog');
  // Hold a timed frame under a finger. Expanding the paused credits on
  // pointerdown would move the button before the browser delivers the click.
  let choosing = false;
  playGame.addEventListener('pointerdown', () => { choosing = true; });
  for (const event of ['pointerup', 'pointercancel']) {
    document.addEventListener(event, () => { choosing = false; }, { signal: scope.signal, capture: true });
  }
  playGame.addEventListener('focus', () => { if (!choosing && playGame.matches(':focus-visible')) freeze(); });
  function paintGame() {
    const game = gameForShot(list[index].shot);
    const label = t('Play game {n}', { n: game.n });
    const text = element('span', 'film-game-label');
    text.append(element('strong', '', (completed.has(index) ? '✓ ' : '') + label), element('span', '', game.title));
    playGame.replaceChildren(gameBadge(game.id), text);
    playGame.dataset.game = game.id;
    playGame.dataset.tip = t(handbookText('scene.play'));
  }
  const route = element('div', 'film-route');
  route.append(playGame, next);
  actions.append(prev, replay, pause);
  const script = document.createElement('details');
  script.className = 'film-script';
  script.append(element('summary', '', t('Watch the film or read the credits at your own pace.')));
  const jumps = list.map((chapter, i) => {
    const heading = element('h3', '');
    const jump = control('jump', (i + 1) + ' · ' + chapter.title, () => {
      move(i, false);
      script.open = false;
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      main.scrollIntoView({ block: 'start' });
    });
    jump.dataset.tip = t(handbookText('start.chapter'));
    heading.append(jump);
    script.append(heading, ...chapter.lines.map((s) => element('p', '', s)));
    return jump;
  });
  script.addEventListener('toggle', () => { if (script.open) freeze(); });
  const extra = document.createElement('details');
  extra.className = 'film-script';
  extra.append(element('summary', '', t('After the credits')), element('p', '', 'Pip  ·  ' + t('There is always a next generation.')), element('p', '', 'Beep  ·  ' + t('I bet the other way.')));
  extra.addEventListener('toggle', () => { if (extra.open) freeze(); });
  main.append(top, error, pane, trail.element, route,
    element('p', 'film-later', t('Play now or find these games later in Pip’s games.')), actions);
  if (!opening) main.append(heroes);
  main.append(script, narration);
  if (!opening) main.append(extra);
  host.replaceChildren(main);

  function silence() {
    ++epoch; audio.stop(); muted = true;
    soundButton.setAttribute('aria-pressed', 'false');
  }
  function state() {
    main.classList.toggle('film-paused', !running);
    pause.hidden = calm;
    pause.textContent = pause.dataset.tip = running ? t('Pause') : t('Play');
  }
  function freeze() {
    if (running) elapsed += performance.now() - since;
    cancelAnimationFrame(frame); running = false; state();
  }
  function tick() {
    if (!running || scope.signal.aborted) return;
    if (choosing) { frame = requestAnimationFrame(tick); return; }
    const progress = (performance.now() - since + elapsed) / (list[index].seconds * 1000);
    trail.play(progress);
    // Give each name time on screen. Touch, wheel, keyboard and reduced motion leave scrolling to the reader.
    if (!opening && copy.scrollHeight > copy.clientHeight) {
      copy.scrollTop = Math.max(0, Math.min(1, (progress - .15) / .7)) * (copy.scrollHeight - copy.clientHeight);
    }
    if (progress < 1) frame = requestAnimationFrame(tick);
    else if (index < last) move(index + 1, true);
    else finish();
  }
  function run() {
    if (finished || calm || document.hidden || scope.signal.aborted) return;
    if (elapsed >= list[index].seconds * 1000) return move(0, true);
    picture.classList.remove('film-still');
    script.open = false; extra.open = false;
    running = true; since = performance.now(); state();
    frame = requestAnimationFrame(tick);
  }
  /** @param {number} at @param {boolean} advance */
  function move(at, advance) {
    if (at < 0 || at > last || scope.signal.aborted) return;
    cancelAnimationFrame(frame);
    const announce = !advance && title.textContent;
    if (!advance) freeze();
    main.dataset.way = at < index ? 'back' : 'forward';
    index = at; elapsed = 0;
    const chapter = list[index];
    count.textContent = (index + 1) + ' / ' + list.length;
    copy.scrollTop = 0;
    picture.classList.toggle('film-still', !advance);
    const moving = !calm && !media.matches && Boolean(title.textContent);
    // Never clone a shot: two copies would share SVG gradient and mask IDs. Each render has its own.
    // The previous shot stays on top for a moment and fades out, so one scene dissolves into the next.
    for (const gone of picture.querySelectorAll('.film-leaving')) gone.remove();
    const before = picture.querySelector('svg');
    if (before && moving) {
      before.classList.add('film-leaving');
      setTimeout(() => before.remove(), 760);
    } else before?.remove();
    picture.insertAdjacentHTML('afterbegin', filmArt(chapter.shot));
    if (moving) {
      // A warm light sweeps across the frame on every cut.
      leak.classList.remove('film-sweep');
      void leak.offsetWidth;
      leak.classList.add('film-sweep');
      picture.classList.remove('film-curtain');
    }
    title.textContent = chapter.title;
    narration.textContent = announce ? [chapter.title, ...chapter.lines].join(' · ') : '';
    lines.replaceChildren(...chapter.lines.map((text) => element('p', '', text)));
    if (moving) {
      copy.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
      const offset = main.dataset.way === 'back' ? -12 : 12;
      title.animate([{ opacity: 0, filter: 'blur(6px)', transform: `translateY(${offset}px)`, letterSpacing: '.04em' },
        { opacity: 1, filter: 'none', transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)' });
      // Long credit lists keep their reading time: only the first few lines are staggered.
      [...lines.children].slice(0, 6).forEach((line, i) => line.animate(
        [{ opacity: 0, transform: `translateY(${offset / 2}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 420, delay: 160 + i * 110, easing: 'ease-out', fill: 'backwards' }));
    }
    if (chapter.shot === 'family') {
      picture.setAttribute('role', 'img');
      picture.setAttribute('aria-label', t('A family at home in the evening: Dad, Mom and their dog Bonnie, each with a heart above them, and Pip the little ghost with them.'));
    } else { picture.removeAttribute('role'); picture.removeAttribute('aria-label'); }
    if (index === last) {
      // The opening asks every language to play. The ending thanks every language.
      const voices = element('div', 'film-voices' + (opening ? '' : ' film-thanks'));
      voices.setAttribute('aria-hidden', 'true');
      for (const [lang, text] of Object.entries(inEveryLanguage(opening ? 'Do you want to play with me?' : 'Thank you'))) {
        if (lang === baseLanguage()) continue;
        const voice = element('span', '', text);
        voice.lang = lang; voice.dir = 'auto'; voices.append(voice);
      }
      lines.append(voices);
    }
    trail.show(index, advance);
    jumps.forEach((jump, i) => {
      if (i === index) jump.setAttribute('aria-current', 'step');
      else jump.removeAttribute('aria-current');
    });
    prev.disabled = index === 0;
    heroes.hidden = index === last;
    next.textContent = next.dataset.tip = index < last ? t('Next scene') : opening ? t('Continue') : t('Unsung Heroes');
    if (index < last) {
      next.dataset.tip += ' · ' + list[index + 1].title;
      next.setAttribute('aria-description', list[index + 1].title);
    } else next.removeAttribute('aria-description');
    paintGame();
    extra.hidden = index !== last;
    if (extra.hidden) extra.open = false;
    if (advance) run();
  }
  silence(); move(0, running);
  // Long lists should stay readable for as long as needed, including on touch screens.
  function still() { if (media.matches) { calm = true; freeze(); main.classList.add('film-still'); } }
  const options = { signal: scope.signal };
  media.addEventListener('change', still, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { freeze(); silence(); } }, options);
  main.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); finish(true); }
    else if (event.key === 'Tab' && running) freeze();
    else if (!event.altKey && !event.ctrlKey && !event.metaKey && !(event.target instanceof Element && event.target.closest('details')) &&
      (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      move(index + ((event.key === 'ArrowRight') !== (document.dir === 'rtl') ? 1 : -1), false);
    }
  }, options);
  if (!opening) {
    // While a menu, guide or other modal is open, a timed hand-off would disorient the reader.
    document.addEventListener('focusin', e => {
      if (running && e.target instanceof Element && !host.contains(e.target) && !e.target.contains(host)) freeze();
    }, options);
    copy.tabIndex = 0;
    copy.addEventListener('focus', () => { if (running) freeze(); }, options);
    copy.addEventListener('pointerdown', freeze, options);
    copy.addEventListener('wheel', freeze, options);
  }
  return () => { scope.abort(); closeGame(); cancelAnimationFrame(frame); silence(); host.replaceChildren(); };
}
