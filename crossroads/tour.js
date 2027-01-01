// After the landing the page goes on as a tour. The pilot chooses three of Pip's places, and each gets a screen with
// something to play. The others wait in the Explore menu and on the map, and get their screen when somebody asks for it. The full games, Bonnie's tree and the menu open over it as whole screens.
// Stars, ornaments and answers last until the page closes. Nothing is kept or sent.
import { pip } from './film-art.js';
import { canvasIn, controls, picture, TOYS } from './tour-toys.js';
import { GAMES, startGame } from './tour-games.js';
import { earn, isStamp, journeyWay, passportCard } from './passport-badges.js';
import { inPaint } from './rocket-paint.js';
import { openGoodbye } from './goodbye.js';
import { burst, cheer, heart, isLoud, make, rocket, setLoud, squares, star } from './tour-kit.js';

/** @typedef {{ age: string, still: boolean, larger?: boolean, doors: import('./homecoming.js').Doors, stops: Record<string, string>, signal: AbortSignal,
 *   leave: () => void, menu: () => void, gifts?: number[] }} Visit gifts: the presents caught on this flight; stops: the full pages that have a different address for each age */
/** to: a screen (#id) or an address; place: the land in its picture @typedef {{ name: string, to: string, place: string }} Way */
/** @typedef {{ id: string, name: string, place: string, title: string, text: string, say: string, ways: [string, string][] }} Screen */

const pipHead = `<svg class="tour-pip" viewBox="-38 -60 76 100" aria-hidden="true">${pip(2.5)}</svg>`;
const isYoung = (/** @type {string} */ age) => age === 'kids' || age === 'teens';
const FULL = 'Full page';

/** Everything on the tour for one age. Children and teenagers never meet a grown-ups' door.
 * @param {Pick<Visit, 'age' | 'doors' | 'stops' | 'larger'>} visit @returns {Screen[]} */
export function screensFor({ age, doors, stops, larger }) {
  const young = isYoung(age), slow = larger ? '?slow=1' : '', view = '.html' + slow + '#view-' + age;
  /** @type {Screen[]} */
  const list = [
    { id: 'life', name: 'Game of Life', place: 'nightsky', title: 'Conway’s Game of Life', text: 'Draw squares and watch them live, move and grow.', say: 'Draw with your finger, or drop a glider.', ways: [['Play full game', doors.game]] },
    { id: 'games', name: 'Pip’s games', place: 'workshop', title: 'Pip’s games', text: 'Try a game here, then play it in full.', say: GAMES.flappy.hint, ways: [['All games', doors.games]] },
    { id: 'beat', name: 'Bonnie’s Beat', place: 'village', title: 'Bonnie’s Beat', text: 'Follow the glowing paw and Bonnie dances.', say: GAMES.beat.hint, ways: [['Play full game', '!beat']] },
    { id: 'family', name: 'Balanced Family', place: 'garden', title: 'Balanced Family', text: 'Give hearts until everyone has given and received the same number.', say: 'Who gives the heart?', ways: [[FULL, 'family' + view]] },
    { id: 'quiz', name: 'Pip’s AI alignment quiz', place: 'mars', title: 'Pip’s AI alignment quiz', text: 'Twelve questions move your smiley, and 42 more wait in six chapters. No answer is wrong.', say: 'Play the whole quiz, or choose a chapter.', ways: [] },
    { id: 'journey', name: 'Pip’s journey', place: 'mars', title: 'Mars to Earth', text: 'Twelve stations, one little rocket. Fly along or tap a station.', say: 'Station 6 of 12.', ways: [[FULL, 'roadmap' + view], ['Pip’s map', 'map.html' + slow + '#' + age]] },
    { id: 'shop', name: 'Shop', place: 'shop', title: young ? 'Pip’s idea box' : 'Pip’s shop', text: 'Draw an idea for Pip', say: 'Draw your idea. Tap the squares.', ways: [[FULL, stops.shop]] },
    { id: 'books', name: 'Books', place: 'books', title: 'Books about Pip', text: 'Take a book off the shelf and play with the page inside.', say: 'Open the wide end towards the bigger number.', ways: age === 'teens' ? [] : [[FULL, stops.books]] },
    { id: 'heroes', name: 'Heroes', place: 'heroes', title: 'Unsung Heroes', text: 'The heroes Pip’s journey is dedicated to', say: 'Start with the lowest star.', ways: [[FULL, 'heroes' + view], ['The muses', 'muses' + view]] },
    { id: 'music', name: 'Music', place: 'music', title: 'Heart and Soul', text: 'Every living square is a note. Press play, then paint your own tune.', say: 'This heart is a song. Press play.', ways: [[FULL, 'music' + view]] },
  ];
  if (!young) list.splice(9, 0, { id: 'dao', name: 'Senate', place: 'temple', title: 'The Senate of 27 seats', text: 'Every field of human life has a seat. Try one, with a pretend vote.', say: 'Should Pip’s garden get a pond? You have a seat.',
    ways: [[FULL, 'https://gameoflife.digital/dao.html' + slow], ['Senate', 'https://gameoflife.digital/senate.html' + slow]] });
  return list;
}

/** The Explore menu, with the same headings as on the site. @param {Pick<Visit, 'age' | 'doors' | 'stops' | 'larger'>} visit @returns {[string, Way[]][]} */
export function waysFor({ age, doors, stops, larger }) {
  const young = isYoung(age), slow = larger ? '?slow=1' : '', view = '.html' + slow + '#view-' + age;
  const screens = screensFor({ age, doors, stops, larger });
  const preview = (/** @type {string[]} */ ...ids) => screens.filter(({ id }) => ids.includes(id)).map(({ id, name, place }) => ({ name, place, to: '#' + id }));
  /** @type {[string, Way[]][]} */
  const menu = [
    ['Play', [...preview('life', 'games'), ...(young ? [] : [{ name: 'Leaderboard', to: doors.scores || '', place: 'nightsky' }]), ...preview('beat', 'family', 'quiz'),
      ...(age === 'teens' ? [] : [{ name: 'Garden', to: 'https://malign.me/#landed-0', place: 'garden' }]),
      ...(age === 'kids' ? [] : [{ name: 'Workshop', to: 'https://malign.tech/#landed-0', place: 'workshop' }])]],
    ['Discover', [...(age === 'youngadults' ? [{ name: 'Pip’s rooftop', to: 'rooftop.html' + slow, place: 'village' }] : []), ...preview('journey'), { name: 'Map', to: 'map.html' + slow + '#' + age, place: 'mars' }, ...preview('shop', 'books')]],
    ['Community', [{ name: 'Community', to: stops.community, place: 'village' }, { name: 'Talk corner', to: stops.talk, place: 'garden' }, ...preview('heroes'), { name: 'Muses', to: 'muses' + view, place: 'heroes' }]],
    ['Music', preview('music')],
  ];
  if (!young) menu.splice(3, 0, ['DAO', [...preview('dao'), { name: 'The patrons', to: 'https://gameoflife.digital/patrons.html' + slow, place: 'temple' }]]);
  return menu;
}

/** How many of a game's three stars a score is worth. @param {string} key @param {number} points */
export const starsFor = (key, points) => GAMES[key].goals.filter((goal) => points >= goal).length;

/** The best round of each game in this visit. @type {Record<string, number>} */
const best = {};
/** The screens that have been played with. @type {Set<string>} */
const hung = new Set();
const COLOURS = ['#FF6B6B', '#FFCC73', '#7FE9D8', '#C9B8FF', '#FF9DB4', '#5FA8FF', '#79E8BE'];
const TREE = squares(['.........g.........', '........ggg........', '.......ggdgg.......', '......ggggggg......', '.......ggdgg.......', '.....gggggggdg.....', '....ggdgggggggg....', '......gggggdg......',
  '....gggggggggggg...', '...ggdggggggggdgg..', '..ggggggggggggggg..', '....gggdggggggg....', '..gggggggggdggggg..', '.ggdggggggggggggdg.', 'ggggggggggggggggggg', '........ttt........', '........ttt........'],
{ g: '#2f8f5b', d: '#4db774', t: '#8a4b34' }, 10.5);
const TWIGS = [[50, 21], [42, 31], [58, 33], [34, 43], [50, 44], [66, 45], [28, 56], [43, 57], [58, 58], [72, 57], [40, 70]];

/** As many places as one landing visits. */
export const VISITS = 3;

/** Build the tour under the landing screen. @param {HTMLElement} root @param {HTMLDialogElement} scroller @param {Visit} visit
 * @returns {{ show: (id: string) => void, explore: () => void, stop: () => void }} */
export function openTour(root, scroller, visit) {
  const { age, still, doors, signal } = visit, young = isYoung(age), gentle = still || age === 'kids';
  const pace = visit.larger ? .7 : age === 'kids' ? .85 : 1;
  const screens = screensFor(visit), scope = new AbortController(), listen = { signal: scope.signal };
  /** @type {Map<Element, { on: boolean, step: (seconds: number) => void }>} */
  const moving = new Map();
  /** The full game that is being played. @type {((seconds: number) => void) | null} */
  let round = null;
  root.replaceChildren();
  root.hidden = false;

  /** A whole screen over the tour. @param {string} name @param {string} title */
  function sheet(name, title) {
    const dialog = document.createElement('dialog'), head = make('header'), heading = make('h2', '', title), close = make('button', 'tour-btn tour-close', 'Close');
    dialog.className = 'tour-sheet ' + name;
    heading.id = name + '-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    close.addEventListener('click', () => dialog.close());
    head.append(heading, close);
    dialog.append(head);
    return { dialog, heading };
  }
  const menu = sheet('tour-menu', 'Explore'), tree = sheet('tour-tree', 'Bonnie’s tree'), game = sheet('tour-game', '');
  menu.dialog.dataset.place = 'mars';
  tree.dialog.dataset.place = 'garden';
  game.dialog.dataset.place = 'books';

  // ---------- moving about ----------
  function show(/** @type {string} */ id) {
    for (const { dialog } of [menu, tree, game]) if (dialog.open) dialog.close();
    if (id === 'first') id = stops[0]?.id ?? 'choose';
    visitPlace(id);
    const section = root.querySelector('#tour-' + id);
    if (!(section instanceof HTMLElement)) return;
    section.scrollIntoView({ behavior: still ? 'instant' : 'smooth' });
    /** @type {HTMLElement | null} */ (section.querySelector('h3'))?.focus({ preventScroll: true });
  }
  /** A preview here, a full game (!name) or a real page. @param {string} name @param {string} to */
  function door(name, to) {
    if (to[0] !== '#' && to[0] !== '!') return Object.assign(make('a', '', name), { href: to });
    const button = make('button', '', name);
    button.addEventListener('click', () => { if (to[0] === '#') show(to.slice(1)); else play(to.slice(1)); });
    return button;
  }
  function directory() {
    const list = make('div', 'tour-index');
    for (const [heading, ways] of waysFor(visit)) {
      const part = make('section');
      part.append(make('h3', '', heading), ...ways.map(({ name, to, place }) => {
        const way = door('', to), thumb = make('span', 'tour-thumb'), words = make('span');
        thumb.dataset.place = place;
        words.append(make('b', '', name), make('small', '', to[0] === '#' ? 'Preview' : 'Full page'));
        way.append(thumb, words);
        return way;
      }));
      list.append(part);
    }
    return list;
  }
  const site = make('button', 'tour-btn', 'Menu');
  site.addEventListener('click', visit.menu);
  const bye = () => {
    const button = make('button', 'tour-btn', 'Say goodbye');
    button.addEventListener('click', goodbye);
    return button;
  };
  const row = make('div', 'tour-acts');
  row.append(site, bye());
  menu.dialog.append(directory(), row);
  /** Only ever opened by the pilot's own tap (goodbye.js). */
  function goodbye() {
    if (menu.dialog.open) menu.dialog.close();
    openGoodbye(root, { played: screens.map(({ id }) => hung.has(id)), stamps: [...hung].filter(isStamp), gifts: visit.gifts || [], still, signal: scope.signal });
  }
  function explore() { menu.dialog.showModal(); menu.dialog.scrollTop = 0; }

  // ---------- the bar ----------
  const bar = make('div', 'tour-bar'), where = make('b', 'tour-where'), count = make('span');
  const treeButton = make('button', 'tour-count'), sound = make('button', 'tour-sound'), more = make('button', 'tour-explore', 'Explore'), leave = make('button', 'tour-leave');
  treeButton.innerHTML = '<svg viewBox="0 0 11 13" aria-hidden="true"><path fill="#79E8BE" d="M5 1h1v1h1v2h1v2h1v2h1v2H1V8h1V6h1V4h1V2h1z"/><path fill="#FFCC73" d="M5 0h1v1H5zM4 5h1v1H4zM6 7h1v1H6zM3 8h1v1H3z"/><path fill="#c9714f" d="M5 10h1v2H5z"/></svg>';
  treeButton.append(count);
  treeButton.setAttribute('aria-label', 'Bonnie’s tree');
  leave.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>';
  leave.setAttribute('aria-label', 'Back to Mars');
  function hear() {
    sound.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="${isLoud() ? 'M16 8.500q3 3.500 0 7M19 6q5 6 0 12' : 'm16 9 6 6m0-6-6 6'}"/></svg>`;
    sound.setAttribute('aria-label', isLoud() ? 'Sound on' : 'Sound off');
  }
  hear();
  sound.addEventListener('click', () => { setLoud(!isLoud()); hear(); });
  more.addEventListener('click', explore);
  leave.addEventListener('click', visit.leave);
  treeButton.addEventListener('click', openTree);
  const me = make('div', 'tour-me'), rail = make('nav', 'tour-rail');
  me.innerHTML = pipHead;
  me.append(where);
  rail.setAttribute('aria-label', 'Explore');
  rail.innerHTML = inPaint(rocket);
  bar.append(me, sound, treeButton, more, leave, rail);
  root.append(bar);

  // ---------- three places of the pilot's choice ----------
  const choose = make('section', 'tour-screen tour-choose'), chooseTitle = make('h3', '', 'Choose three places');
  choose.id = 'tour-choose';
  choose.dataset.place = 'village';
  chooseTitle.id = 'tour-choose-title';
  chooseTitle.tabIndex = -1;
  choose.setAttribute('aria-labelledby', chooseTitle.id);
  /** In the order they were chosen. @type {string[]} */
  let chosen = [];
  {
    const head = make('div', 'tour-head'), stage = make('div', 'tour-play'), talk = make('div', 'tour-talk'), acts = make('div', 'tour-acts'), land = make('div', 'tour-land');
    const tiles = make('div', 'tour-tiles'), left = make('p', 'tour-left'), pip = make('button', 'tour-btn', 'Let Pip choose'), off = /** @type {HTMLButtonElement} */ (make('button', 'tour-btn go', 'Let’s go'));
    land.setAttribute('aria-hidden', 'true');
    left.setAttribute('role', 'status');
    const all = screens.map(({ id, name, place }) => {
      const tile = make('button', 'tour-tile'), thumb = make('span', 'tour-thumb');
      thumb.dataset.place = place;
      tile.append(thumb, make('b', '', name));
      tile.addEventListener('click', () => {
        if (chosen.includes(id)) chosen = chosen.filter((one) => one !== id);
        else if (chosen.length < VISITS) chosen.push(id);
        draw();
      });
      tiles.append(tile);
      return { id, tile, thumb };
    });
    const draw = () => {
      for (const { id, tile, thumb } of all) {
        const at = chosen.indexOf(id);
        tile.setAttribute('aria-pressed', String(at >= 0));
        tile.toggleAttribute('aria-disabled', at < 0 && chosen.length === VISITS);
        if (at < 0) thumb.removeAttribute('data-nth'); else thumb.dataset.nth = String(at + 1);
      }
      left.textContent = chosen.length + '/' + VISITS;
      off.disabled = !chosen.length;
    };
    pip.addEventListener('click', () => {
      const rest = all.map(({ id }) => id).filter((id) => !chosen.includes(id));
      if (chosen.length === VISITS) { rest.push(...chosen); chosen = []; }
      while (chosen.length < VISITS) chosen.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
      draw();
    });
    off.addEventListener('click', () => {
      for (const id of chosen) visitPlace(id);
      choose.remove();
      show(chosen[0]);
    });
    draw();
    head.append(chooseTitle, make('p', '', 'The others wait on Pip’s map.'));
    acts.append(off, pip);
    stage.append(tiles);
    talk.append(left, acts);
    choose.append(land, head, stage, talk);
  }

  // ---------- one screen for each place ----------
  /** @type {{ id: string, section: HTMLElement, mark: HTMLElement, name: string, next: HTMLElement }[]} */
  const stops = [];
  /** The place gets its screen, after the ones that are there. @param {string} id */
  function visitPlace(id) {
    const screen = screens.find((one) => one.id === id);
    if (!screen || stops.some((one) => one.id === id)) return;
    const stop = build(screen, stops.length);
    stops.push(stop);
    watcher.observe(stop.section);
    stops.forEach(({ next }, i) => { next.textContent = stops[i + 1]?.name ?? 'Where next?'; });
    here = -1;
    place();
    tally();
  }
  const build = (/** @type {Screen} */ screen, /** @type {number} */ i) => {
    const { id, name, place, title, text, say, ways } = screen;
    const section = make('section', 'tour-screen'), head = make('div', 'tour-head'), heading = make('h3', '', title);
    section.id = 'tour-' + id;
    section.dataset.place = place;
    heading.id = section.id + '-title';
    heading.tabIndex = -1;
    section.setAttribute('aria-labelledby', heading.id);
    const land = make('div', 'tour-land'), motes = make('div', 'tour-motes');
    land.setAttribute('aria-hidden', 'true');
    motes.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < 9; k++) {
      const mote = make('i');
      mote.style.cssText = `left:${(k * 37 + i * 13) % 100}%;top:${45 + k * 23 % 50}%;animation-delay:-${k * 1.3}s`;
      motes.append(mote);
    }
    head.append(heading, make('p', '', text));
    const stage = make('div', 'tour-play'), toy = make('div', 'tour-toy'), host = make('div', 'tour-host'), words = make('p', '', say), acts = make('div', 'tour-acts'), talk = make('div', 'tour-talk');
    words.setAttribute('role', 'status');
    host.innerHTML = pipHead;
    host.append(words);
    ways.forEach(([label, to], k) => {
      const way = door(label, to);
      way.className = k || id === 'games' ? 'tour-btn' : 'tour-btn go'; // the games' green button starts the chosen one
      way.setAttribute('aria-describedby', heading.id);
      acts.append(way);
    });
    stage.append(toy);
    talk.append(host, acts); // under the toy, or beside it on a phone on its side
    const next = make('button', 'tour-down');
    next.addEventListener('click', () => show(stops[i + 1]?.id ?? 'end'));
    section.append(land, motes, head, stage, talk, next);
    // The click is caught on the way down, because some toys draw themselves anew when they are touched.
    stage.addEventListener('click', (event) => {
      if (event.target instanceof Element && !event.target.closest('.tour-banner')) hang(id);
    }, { capture: true });
    end.before(section);
    const mark = make('button');
    mark.append(make('span', '', name));
    mark.addEventListener('click', () => show(id));
    rail.append(mark);
    const speak = (/** @type {string} */ line) => {
      words.textContent = line;
      host.classList.remove('hop');
      void host.offsetWidth;
      host.classList.add('hop');
    };
    const step = TOYS[id](toy, { age, young, gentle, still, scores: doors.scores || '', say: speak, play });
    if (step) moving.set(section, { on: false, step });
    return { id, section, mark, name, next };
  };
  const end = make('section', 'tour-screen tour-end'), endTitle = make('h3', '', 'Where next?'), endLand = make('div', 'tour-land');
  end.id = 'tour-end';
  end.dataset.place = 'village';
  endTitle.tabIndex = -1;
  // The passport of this device, if it has one, with the stamps earned so far (passport-badges.js).
  const book = make('div', 'tour-passport');
  const showBook = () => { const card = passportCard(); book.replaceChildren(...(card ? [card] : [])); };
  showBook();
  // The old calendar and the roadmap for play are there for every age, with or without a passport.
  const journey = make('div', 'tour-life');
  journey.append(make('h4', '', 'The Journey of Life'), make('p', '', 'An old calendar, five elements and a roadmap for play. The player chooses the journey.'), journeyWay('tour-btn go'));
  const back = make('div', 'tour-acts');
  back.append(Object.assign(make('a', 'tour-btn go', 'Pip’s map'), { href: 'map.html' + (visit.larger ? '?slow=1' : '') + '#view-' + age }), bye());
  end.append(endLand, endTitle, back, book, journey, directory());
  root.append(choose, end, menu.dialog, tree.dialog, game.dialog);

  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle('in', isIntersecting);
      const toy = moving.get(target);
      if (toy) toy.on = isIntersecting;
    }
  }, { root: scroller, threshold: .2 });
  for (const section of [choose, end]) watcher.observe(section);
  let here = -1;
  function place() {
    if (!stops.length) { where.textContent = chooseTitle.textContent; return; }
    const middle = innerHeight / 2, at = stops.findIndex(({ section }) => section.getBoundingClientRect().bottom > middle);
    const now = at < 0 ? stops.length - 1 : at;
    where.textContent = at < 0 ? endTitle.textContent : stops[now].name;
    if (now === here) return;
    here = now;
    rail.style.setProperty('--at', String(now / Math.max(1, stops.length - 1)));
    stops.forEach(({ mark }, i) => { if (i === now) mark.setAttribute('aria-current', 'true'); else mark.removeAttribute('aria-current'); });
  }
  scroller.addEventListener('scroll', place, { ...listen, passive: true });
  place();

  let frame = 0, before = performance.now();
  function tick(/** @type {number} */ now) {
    const seconds = Math.min(.05, Math.max(0, now - before) / 1000);
    before = now;
    if (round) round(seconds);
    else if (!menu.dialog.open && !tree.dialog.open) for (const toy of moving.values()) if (toy.on) toy.step(seconds);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  // ---------- the full game: three hearts, levels and three stars ----------
  const score = make('b', 'tour-score'), level = make('span'), hearts = make('span', 'tour-hearts'), goal = make('span', 'tour-goal'), meter = make('i', 'tour-meter');
  const hud = make('div', 'tour-hud'), arena = make('div', 'tour-arena'), ready = make('b', 'tour-ready'), words = make('p', 'tour-words'), over = make('div', 'tour-over');
  hearts.setAttribute('role', 'img');
  ready.setAttribute('aria-hidden', 'true');
  words.setAttribute('role', 'status');
  hud.append(score, level, hearts, goal, meter);
  game.dialog.append(hud, arena, words, over);
  game.dialog.addEventListener('close', () => { round = null; });
  function play(/** @type {string} */ key) {
    const { name, hint, goals } = GAMES[key];
    if (tree.dialog.open) tree.dialog.close();
    if (!game.dialog.open) game.dialog.showModal();
    over.hidden = true;
    game.heading.textContent = name;
    words.textContent = hint;
    arena.style.maxWidth = '';
    const wide = Math.min(arena.clientWidth, arena.clientHeight * 1.75); // never wider than the games can fill
    arena.style.maxWidth = wide + 'px';
    const canvas = canvasIn(arena, 160, Math.max(90, Math.min(330, Math.round(160 * arena.clientHeight / wide))), 'The game. Tap or press Space to play.');
    arena.append(ready);
    let points = 0, left = 3, reached = 1, safe = 0, wait = still ? .01 : 1.8, finished = 0;
    const show = () => {
      const next = goals.find((target) => points < target);
      score.textContent = String(points);
      level.textContent = 'Level ' + reached;
      hearts.innerHTML = [0, 1, 2].map((i) => `<span${i < left ? '' : ' class="gone"'}>${heart}</span>`).join('');
      hearts.setAttribute('aria-label', left + ' of 3 hearts left');
      goal.innerHTML = goals.map((target) => star(points >= target)).join('');
      goal.append(make('span', '', next ? 'Next star at ' + next : 'All three stars!'));
      meter.style.setProperty('--w', Math.min(100, points / goals[2] * 100) + '%');
    };
    const board = startGame(canvas, key, { gentle, say: (text) => { words.textContent = text; },
      point(count) {
        if (finished) return;
        const was = starsFor(key, points);
        points += count;
        if (starsFor(key, points) > was) { cheer(); burst(arena, arena.clientWidth / 2, arena.clientHeight / 2, 12, star()); }
        const now = 1 + Math.floor(points / Math.max(3, Math.round(goals[0] * .8)));
        if (now > reached) {
          reached = now;
          const toast = make('b', 'tour-toast', 'Level ' + now);
          arena.append(toast);
          setTimeout(() => toast.remove(), 1200);
        }
        show();
      },
      miss() {
        if (finished || safe > 0) return;
        left--;
        safe = 1.2;
        show();
        if (!still) arena.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '7px' }, { translate: '0' }], 220);
        if (!left) finished = .7;
      } });
    controls(canvas, () => finished || wait > 0 ? null : board);
    if (key === 'beat') canvas.addEventListener('keydown', ({ key: digit }) => { if (!finished && wait <= 0 && /^[1-4]$/.test(digit)) board.tap((Number(digit) - .5) * 40, canvas.height * .8); });
    show();
    round = (seconds) => {
      safe -= seconds;
      if (finished) { finished -= seconds; if (finished <= 0) { round = null; result(key, points); } return; }
      if (wait > 0) { wait -= seconds; ready.textContent = wait > 0 ? String(Math.ceil(wait / .6)) : ''; board.step(0); return; }
      board.step(seconds * pace * (gentle ? 1 : 1 + (reached - 1) * .1));
    };
    canvas.focus({ preventScroll: true });
  }
  function result(/** @type {string} */ key, /** @type {number} */ points) {
    const { goals } = GAMES[key], won = starsFor(key, points);
    best[key] = Math.max(points, best[key] || 0);
    const inside = make('div'), title = make('h2', '', won === 3 ? 'All three stars!' : won ? 'Well played!' : 'Good try!'), stars = make('p', 'tour-stars'), sum = make('p', 'tour-sum');
    title.tabIndex = -1;
    stars.innerHTML = goals.map((_, i) => `<span style="--i:${i}">${star(i < won)}</span>`).join('');
    sum.append(make('span', '', 'Score'), make('b', '', String(points)), make('span', '', 'Your best: ' + best[key]));
    const list = make('ol', young ? 'tour-goals' : 'tour-board');
    if (young) list.append(...goals.map((target) => {
      const row = make('li');
      row.innerHTML = star(points >= target);
      row.append(make('b', '', String(target)), make('span', '', points >= target ? 'Done' : ''));
      return row;
    }));
    else [['Pip', goals[2]], ['Bonnie', goals[1]], ['Beep', goals[0]], ['You', points]].map(([name, value]) => ({ name: String(name), value: Number(value) }))
      .sort((a, b) => b.value - a.value || Number(b.name === 'You') - Number(a.name === 'You')).forEach(({ name, value }, i, rows) => {
        const row = make('li', name === 'You' ? 'you' : ''), bar = make('i');
        bar.style.setProperty('--w', Math.max(3, value / Math.max(1, rows[0].value) * 100) + '%');
        row.style.setProperty('--i', String(i));
        row.append(make('span', '', String(i + 1)), make('b', '', name), bar, make('span', '', String(value)));
        list.append(row);
      });
    const acts = make('div', 'tour-acts'), again = make('button', 'tour-btn go', 'Play again'), next = make('button', 'tour-btn', 'Next game'), ornaments = make('button', 'tour-btn', 'Bonnie’s tree');
    again.addEventListener('click', () => play(key));
    next.addEventListener('click', () => { const keys = Object.keys(GAMES); play(keys[(keys.indexOf(key) + 1) % keys.length]); });
    ornaments.addEventListener('click', () => { game.dialog.close(); openTree(); });
    acts.append(again, next, ornaments);
    inside.append(title, stars, sum, make('h3', '', young ? 'Points for each star' : 'Scores to beat'), list);
    if (!young) {
      inside.append(make('p', 'tour-note', 'Pip, Bonnie and Beep set these scores. Real players are on the leaderboard.'));
      acts.append(Object.assign(make('a', 'tour-btn', 'Leaderboard'), { href: doors.scores || '' }));
    }
    inside.append(acts);
    over.replaceChildren(inside);
    over.hidden = false;
    over.scrollTop = 0;
    if (won) cheer();
    title.focus({ preventScroll: true });
    hang(key === 'beat' ? 'beat' : 'games');
  }

  // ---------- Bonnie's tree: every screen that has been played with hangs one ornament ----------
  const done = () => screens.filter(({ id }) => hung.has(id)).length;
  const tally = () => { count.textContent = stops.filter(({ id }) => hung.has(id)).length + '/' + Math.max(VISITS, stops.length); };
  function hang(/** @type {string} */ id) {
    if (hung.has(id)) return;
    hung.add(id);
    tally();
    if (isStamp(id) && earn(id)) showBook();
    treeButton.classList.remove('pop');
    void treeButton.offsetWidth;
    treeButton.classList.add('pop');
  }
  tally();
  function openTree() {
    const all = done() === screens.length, wood = make('div', 'tour-wood'), list = make('div', 'tour-todo'), games = make('div', 'tour-won');
    wood.innerHTML = `<svg viewBox="0 0 200 180" aria-hidden="true">${TREE}</svg><span class="top${all ? ' lit' : ''}">${star(all)}</span>`;
    screens.forEach(({ id, name }, i) => {
      const on = hung.has(id), ornament = make('i', on ? 'ornament on' : 'ornament'), row = door('', '#' + id);
      ornament.style.cssText = `left:${TWIGS[i][0]}%;top:${TWIGS[i][1]}%;--c:${COLOURS[i % 7]};--i:${i}`;
      wood.append(ornament);
      row.style.setProperty('--c', COLOURS[i % 7]);
      row.className = on ? 'on' : '';
      row.append(make('i'), make('b', '', name), make('small', '', on ? 'Done' : ''));
      list.append(row);
    });
    for (const [key, { name }] of Object.entries(GAMES)) {
      const row = door('', '!' + key), stars = make('span');
      row.innerHTML = picture(key);
      stars.innerHTML = [0, 1, 2].map((i) => star(i < starsFor(key, best[key] || 0))).join('');
      row.append(make('b', '', name), stars);
      games.append(row);
    }
    const words = make('div');
    words.append(make('p', 'tour-tale', all ? 'You played with everything. The star is lit!' : 'Play with a screen and it hangs an ornament here.'), list);
    const body = make('div', 'tour-treein');
    body.append(wood, words, games);
    tree.dialog.querySelector('.tour-treein')?.remove();
    tree.dialog.append(body);
    if (!tree.dialog.open) tree.dialog.showModal();
    tree.dialog.scrollTop = 0;
    if (all) { cheer(); burst(wood, wood.clientWidth / 2, 40, 16, star()); }
  }

  function stop() {
    cancelAnimationFrame(frame);
    scope.abort();
    watcher.disconnect();
    signal.removeEventListener('abort', stop);
    round = null;
    root.replaceChildren();
    root.hidden = true;
  }
  signal.addEventListener('abort', stop, { once: true });
  return { show, explore, stop };
}
