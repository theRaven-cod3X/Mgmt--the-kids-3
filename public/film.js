// Home, credits and farewell share one clock. Chapters contain text only, separate from the decorative SVG.
import { CREDITS, PIP_FRIENDS, LANGUAGES } from './config.js';
import { baseLanguage, inEveryLanguage, t, plain } from './i18n.js';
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
    { shot: 'title', title: t('Violet Night'), lines: [t('{name} presents', { name: CREDITS.presenter }), t('Created by {makers}', { makers: CREDITS.makers })], seconds: 3 },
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
    { shot: 'farewell', title: t('The end'), lines: [t('Thank you, you won the game.'), love], seconds: 5 },
  ];
  if (kind === 'finale') return ending;
  return [
    { shot: 'title', title: t('Violet Night'), lines: [t('Presented by') + ' ' + CREDITS.presenter, t('Created by {makers}', { makers: CREDITS.makers })], seconds: 5 },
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

/** @param {HTMLElement} host @param {Film} kind @param {boolean} calm @param {() => void} leave */
export function mountFilm(host, kind, calm, leave) {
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
  const stop = control('exit', opening ? t('Skip') : t('Close'), leave);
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
  const picture = element('div', 'film-picture'), copy = element('div', 'film-copy');
  const title = element('h2', 'film-title'), lines = element('div', 'film-lines');
  copy.append(title, lines); pane.append(picture, copy);
  const narration = element('div', 'sr-only');
  narration.setAttribute('role', 'status');
  narration.setAttribute('aria-live', 'polite');
  narration.setAttribute('aria-atomic', 'false');
  const steps = element('div', 'film-steps');
  steps.setAttribute('aria-hidden', 'true');
  const bars = list.map(() => element('span', 'film-step'));
  steps.append(...bars);
  const actions = element('div', 'film-actions');
  const prev = control('back', t('Back'), () => move(index - 1, false));
  const replay = control('replay', t('Replay'), () => move(0, !calm));
  const pause = control('pause', t('Pause'), () => { if (running) { freeze(); silence(); } else run(); });
  const next = control('next', t('Next'), () => index === last ? leave() : move(index + 1, false));
  actions.append(prev, replay, pause, next);
  const script = document.createElement('details');
  script.className = 'film-script';
  script.append(element('summary', '', t('Watch the film or read the credits at your own pace.')));
  for (const chapter of list) {
    script.append(element('h3', '', chapter.title), ...chapter.lines.map((s) => element('p', '', s)));
  }
  script.addEventListener('toggle', () => { if (script.open) freeze(); });
  const extra = document.createElement('details');
  extra.className = 'film-script';
  extra.append(element('summary', '', t('After the credits')), element('p', '', 'Pip  ·  ' + t('There is always a next generation.')), element('p', '', 'Beep  ·  ' + t('I bet the other way.')));
  main.append(top, error, pane, steps, actions, script, narration);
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
    const progress = (performance.now() - since + elapsed) / (list[index].seconds * 1000);
    bars[index].style.setProperty('--played', String(Math.min(progress, 1)));
    // Give each name time on screen. Touch, wheel, keyboard and reduced motion leave scrolling to the reader.
    if (!opening && copy.scrollHeight > copy.clientHeight) {
      copy.scrollTop = Math.max(0, Math.min(1, (progress - .15) / .7)) * (copy.scrollHeight - copy.clientHeight);
    }
    if (progress < 1) frame = requestAnimationFrame(tick);
    else if (index < last) move(index + 1, true);
    else {
      freeze(); silence();
      if (opening) leave();
    }
  }
  function run() {
    if (calm || document.hidden || scope.signal.aborted) return;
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
    index = at; elapsed = 0;
    const chapter = list[index];
    count.textContent = (index + 1) + ' / ' + list.length;
    copy.scrollTop = 0;
    picture.classList.toggle('film-still', !advance);
    picture.innerHTML = filmArt(chapter.shot);
    title.textContent = chapter.title;
    narration.textContent = announce ? [chapter.title, ...chapter.lines].join(' · ') : '';
    lines.replaceChildren(...chapter.lines.map((text) => element('p', '', text)));
    if (chapter.shot === 'family') {
      picture.setAttribute('role', 'img');
      picture.setAttribute('aria-label', t('A family at home in the evening: Dad, Mom and their dog Bonnie, each with a heart above them, and Pip the little ghost with them.'));
    } else { picture.removeAttribute('role'); picture.removeAttribute('aria-label'); }
    if (opening && index === last) {
      const voices = element('div', 'film-voices');
      voices.setAttribute('aria-hidden', 'true');
      for (const [lang, text] of Object.entries(inEveryLanguage('Do you want to play with me?'))) {
        if (lang === baseLanguage()) continue;
        const voice = element('span', '', text);
        voice.lang = lang; voice.dir = 'auto'; voices.append(voice);
      }
      lines.append(voices);
    }
    bars.forEach((bar, i) => bar.style.setProperty('--played', i < index || (!advance && i === index) ? '1' : '0'));
    prev.disabled = index === 0;
    next.textContent = next.dataset.tip = index < last ? t('Next') : opening ? t('Continue') : t('Home');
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
    if (event.key === 'Escape') { event.preventDefault(); leave(); }
    else if (event.key === 'Tab' && running) freeze();
  }, options);
  if (!opening) {
    copy.tabIndex = 0;
    copy.addEventListener('focus', () => { if (running) freeze(); }, options);
    copy.addEventListener('pointerdown', freeze, options);
    copy.addEventListener('wheel', freeze, options);
  }
  return () => { scope.abort(); cancelAnimationFrame(frame); silence(); host.replaceChildren(); };
}
