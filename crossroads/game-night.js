// Family game night: Pip picks three short games, the phone goes around the table, and every turn lights a part of one
// shared picture. Nobody writes a name, nobody loses and no clock runs. It lasts until the page closes: nothing is kept or sent.
import { ACTS, CREW, FEWEST, NIGHT_GAMES, NIGHT_PICTURES, PAINT, WIDE, beatsToClap, oddOne, pickThree, shareOut, shuffled, squareToWake, starsToCopy, starsToCount, turnsFor } from './night-games.js';
import { SCALE, calm, cheer, make, tone } from './tour-kit.js';
import { savePicture } from './picture.js';

const stage = /** @type {HTMLElement} */ (document.getElementById('game-night'));
let players = 0, last = -1;
/** @type {import('./night-games.js').NightGame[]} */
let games = [];
let acts = shuffled(ACTS);

/** A new screen: its heading takes the keyboard, and the top of the game comes into view. @param {string} title @param {(Node | string)[]} parts */
function screen(title, ...parts) {
  const heading = make('h2', '', title);
  heading.tabIndex = -1;
  stage.replaceChildren(heading, ...parts);
  heading.focus({ preventScroll: true });
  if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start', behavior: 'instant' });
}
/** @param {string} words @param {() => void} act @param {string} [style] */
function button(words, act, style = 'btn') {
  const one = make('button', style, words);
  one.addEventListener('click', act);
  return one;
}
const row = (/** @type {Node[]} */ ...parts) => { const box = make('div', 'gn-row'); box.append(...parts); return box; };
const face = (/** @type {number} */ player) => {
  const box = make('div', 'gn-face'), sign = make('span', 'gn-animal', CREW[player][0]);
  sign.setAttribute('aria-hidden', 'true');
  box.append(sign, make('b', '', CREW[player][1]));
  return box;
};

// ---------- the picture ----------
/** @param {readonly string[]} rows @param {readonly number[]} turn @param {number} done how many turns are lit @param {boolean} [fresh] the last of them lights up now */
function drawn(rows, turn, done, fresh = false) {
  let inside = '';
  [...rows.join('')].forEach((letter, i) => {
    const lit = turn[i] >= 0 && turn[i] < done, now = fresh && turn[i] === done - 1;
    if (turn[i] >= 0) inside += `<rect x="${i % WIDE + .04}" y="${Math.floor(i / WIDE) + .04}" width=".92" height=".92" rx=".14" fill="${lit ? PAINT[letter] : '#26305f'}"${now ? ' class="gn-new"' : ''}/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${WIDE + 2} ${rows.length + 2}" aria-hidden="true" focusable="false">${inside}</svg>`;
}
/** @param {string} svg */
const frame = (svg) => { const box = make('div', 'gn-picture'); box.innerHTML = svg; return box; };

// ---------- the small games ----------
/** Every game ends well: a wrong tap only asks to look again. @typedef {(done: () => void, say: (words: string) => void) => Node[]} Small */
/** @param {string} className @param {number} many @param {(cell: HTMLButtonElement, at: number) => void} [paint] */
function board(className, many, paint) {
  const box = make('div', 'gn-board ' + className);
  const cells = Array.from({ length: many }, (_, at) => { const cell = /** @type {HTMLButtonElement} */ (make('button', 'gn-cell')); paint?.(cell, at); return cell; });
  box.append(...cells);
  return { box, cells };
}
const spot = (/** @type {number} */ at) => `${(at >> 2) + 1} · ${at % 4 + 1}`;
/** @type {Record<import('./night-games.js').NightGame, Small>} */
const PLAY = {
  act(done) {
    const card = make('div', 'gn-card'), show = () => { if (!acts.length) acts = shuffled(ACTS); card.textContent = acts.pop() || '🐘'; };
    show();
    return [card, row(button('Another animal', show), button('They got it!', done, 'btn go'))];
  },
  copy(done, say) {
    const stars = starsToCopy(), { box, cells } = board('gn-four', 16, (cell, at) => cell.setAttribute('aria-label', spot(at)));
    const found = new Set();
    let looking = true;
    const show = (/** @type {boolean} */ on) => {
      looking = on;
      cells.forEach((cell, at) => {
        const lit = on ? stars.includes(at) : found.has(at);
        cell.classList.toggle('lit', lit);
        cell.setAttribute('aria-pressed', String(lit));
        cell.disabled = on;
      });
      ready.textContent = on ? 'I am ready' : 'Show me again';
    };
    const ready = button('I am ready', () => { show(!looking); say(''); }, 'btn go');
    cells.forEach((cell, at) => cell.addEventListener('click', () => {
      if (found.has(at)) return;
      if (!stars.includes(at)) { tone(196, .2); say('Not that one. You can look again.'); return; }
      found.add(at);
      tone(SCALE[found.size + 1]);
      say('');
      cell.classList.add('lit');
      cell.setAttribute('aria-pressed', 'true');
      if (found.size === stars.length) done();
    }));
    show(true);
    return [box, row(ready)];
  },
  odd(done, say) {
    const { place, pictures } = oddOne();
    const { box } = board('gn-pictures', 12, (cell, at) => {
      cell.textContent = pictures[at];
      cell.addEventListener('click', () => { if (at === place) done(); else { tone(196, .2); say('That one has a twin. Look again.'); } });
    });
    return [box];
  },
  count(done, say) {
    const { many, places, answers } = starsToCount(), sky = make('div', 'gn-board gn-sky');
    sky.setAttribute('role', 'img');
    sky.setAttribute('aria-label', '⭐'.repeat(many));
    for (let i = 0; i < 24; i++) sky.append(make('span', '', places.includes(i) ? '⭐' : ''));
    return [sky, row(...answers.map((number) => button(String(number), () => { if (number === many) done(); else { tone(196, .2); say('Point at each star and count out loud.'); } }, 'btn gn-number')))];
  },
  wake(done, say) {
    const { cells: life, right, marks } = squareToWake();
    const { box } = board('gn-four', 16, (cell, at) => {
      const mark = marks.includes(at);
      cell.classList.toggle('lit', !!life[at]);
      cell.setAttribute('aria-label', spot(at) + (life[at] ? ' ●' : mark ? ' ?' : ''));
      cell.disabled = !mark;
      if (!mark) return;
      cell.textContent = '?';
      cell.addEventListener('click', () => { if (at === right) { cell.textContent = ''; cell.classList.add('lit'); done(); } else { tone(196, .2); say('Count the bright squares around it. It needs exactly three.'); } });
    });
    return [box];
  },
  clap(done) {
    const beats = beatsToClap(), line = make('div', 'gn-beats');
    line.setAttribute('role', 'img');
    line.setAttribute('aria-label', beats.map((big) => big ? '👏' : '🦵').join(' '));
    const dots = beats.map((big) => make('i', big ? 'big' : ''));
    line.append(...dots);
    let run = 0;
    const play = () => {
      const mine = ++run;
      beats.forEach((big, i) => setTimeout(() => {
        if (mine !== run || !line.isConnected) return;
        tone(big ? 523 : 262, .18);
        dots.forEach((dot, at) => dot.classList.toggle('now', at === i));
        if (i === beats.length - 1) setTimeout(() => dots[i].classList.remove('now'), 300);
      }, i * 480));
    };
    return [line, row(button('Let me hear it', play), button('We did it!', done, 'btn go'))];
  },
};

// ---------- the evening ----------
function begin() {
  const pick = make('div', 'gn-row gn-many');
  pick.setAttribute('role', 'group');
  pick.setAttribute('aria-label', 'How many of you are playing?');
  for (let many = FEWEST; many <= CREW.length; many++) pick.append(button(String(many), () => { players = many; games = pickThree(games); tonight(); }, 'btn gn-number'));
  screen('How many of you are playing?', pick, make('p', '', 'Sit together with one phone. Everybody is an animal tonight, so nobody needs to write a name.'));
}
function tonight() {
  const list = make('ol', 'gn-games');
  for (const key of games) {
    const item = make('li'), sign = make('span', '', NIGHT_GAMES[key].icon);
    sign.setAttribute('aria-hidden', 'true');
    item.append(sign, make('b', '', NIGHT_GAMES[key].name));
    list.append(item);
  }
  screen('Pip picked three games', list, make('p', '', 'Everybody plays each game once. Every turn lights a part of one picture, and nobody can lose.'),
    row(button('Pick others', () => { games = pickThree(games); tonight(); }), button('Start', evening, 'btn go')));
}
function evening() {
  let which = Math.floor(Math.random() * NIGHT_PICTURES.length);
  if (which === last) which = (which + 1) % NIGHT_PICTURES.length;
  last = which;
  const rows = NIGHT_PICTURES[which], turns = turnsFor(players, games), share = shareOut(rows, turns.length);
  /** Between two turns: the picture so far, and whose turn it is. @param {number} at */
  const pass = (at) => {
    const { player, game, round } = turns[at], next = make('p', 'gn-next', `Game ${round + 1} of 3: `);
    next.append(make('b', '', NIGHT_GAMES[game].name));
    screen('Pass the phone to', face(player), row(button('That is me', () => play(at), 'btn go')), ...(at ? [frame(drawn(rows, share, at, true))] : []), next);
  };
  /** @param {number} at */
  const play = (at) => {
    const { player, game } = turns[at], says = make('p', 'gn-says');
    let over = false;
    says.setAttribute('role', 'status');
    const done = () => {
      if (over) return;
      over = true;
      cheer();
      setTimeout(() => { if (at + 1 < turns.length) pass(at + 1); else end(); }, calm.matches ? 0 : 500);
    };
    const who = make('p', 'gn-who', CREW[player][0]);
    who.setAttribute('aria-hidden', 'true');
    screen(NIGHT_GAMES[game].name, who, make('p', 'gn-ask', NIGHT_GAMES[game].ask), ...PLAY[game](done, (words) => { says.textContent = words; }), says);
  };
  const end = () => {
    const picture = drawn(rows, share, turns.length), crew = make('p', 'gn-crew', CREW.slice(0, players).map(([sign]) => sign).join(' '));
    crew.setAttribute('aria-hidden', 'true');
    const big = picture.replace('<svg ', '<svg width="1080" height="1080" ').replace(/viewBox="[^"]*"/, `viewBox="-1 -2 ${WIDE + 2} ${WIDE + 2}"`).replace('>', `><path fill="#131A45" d="M-1-2h${WIDE + 2}v${WIDE + 2}H-1z"/>`);
    screen('You made it together!', frame(picture), crew, make('p', '', 'Every square was lit by one of you.'),
      row(button('Save our picture', () => { void savePicture(big, 'pip-game-night.png'); }), button('Play again', () => { games = pickThree(games); tonight(); }, 'btn go')));
    cheer();
  };
  pass(0);
}
begin();
