// The page reads exactly one game and one scope at a time. A local view makes no request.
import { t } from './speak.js';
import { handleFor } from './handle.js';
import { api } from './api.js';
import { reusableSession } from './gate.js';
import { gameBadge, allGames, openSceneGame } from './scene-games.js';
import { openFlappy } from './flappy.js';
import { arcadeRules } from './scene-arcade.js';
import { SCORE_GAMES, isDailyGame, replayDaily } from './game-scores.js';

/** @typedef {import('./game-scores.js').ScoreGame} ScoreGame */
/** @typedef {import('./game-scores.js').ScoreGame|'life'} Game */
/** @typedef {ReturnType<ReturnType<typeof import('./score-book.js').createScoreBook>['bind']>} Seat */
/** @typedef {{handle:string,score:number,games?:number,named?:boolean}} Row */

/** @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} cls @param {string} [words] */
function el(tag, cls, words = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = words;
  return node;
}
/** @param {string} label @param {string} cls @param {() => void} click */
function button(label, cls, click) {
  const node = el('button', cls, label);
  node.type = 'button';
  node.dataset.tip = label;
  node.addEventListener('click', click);
  return node;
}

export function jet() {
  const icon = el('span', 'rank-jet');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<svg viewBox="0 0 120 200" fill="none">' +
    ['jet','engine','cabin','nose','pilot'].map(part => '<use href="flight.svg#' + part + '"/>').join('') + '</svg>';
  return icon;
}

/** @param {number} score */
const distance = score => Math.floor(score / 10);
/** @param {number} score */
const level = score => Math.min(7, 1 + Math.floor(distance(score) / 100));
/** @param {Game} game @param {number} score */
function resultLabel(game, score) {
  return game === 'flappy' ? distance(score) + ' km · ' + t('Level') + ' ' + level(score) + ' · ' + t('Score') + ' ' + score
    : (game === 'life' ? t('Wins') : t('Score')) + ' ' + score;
}

/** @param {{book:Seat, me:import('./store.js').Player|null, life:{wins:number,games:number},
 * playLife:()=>void, zodiac:(complete:()=>void)=>HTMLButtonElement, report:(handle:string)=>void}} options */
export function scoreBoard({ book, me, life, playLife, zodiac, report }) {
  const host = el('section', 'rank-hub');
  const games = allGames();
  /** @type {Game[]} */
  const ids = [...SCORE_GAMES, 'life'];
  /** @param {Game} id */
  function title(id) {
    if (id === 'life') return t('The Game of Life');
    if (id === 'zodiac') return t('Which zodiac animal are you?');
    if (id === 'flappy') return t('Flappy Rocket');
    return games.find(g => g.id === id)?.title || '';
  }
  /** @type {Game} */
  let game = book.recent;
  let global = false, revision = 0, closed = false, busy = false;
  let closeRound = () => {};
  const head = el('div', 'rank-head');
  const pick = el('select', 'rank-picker');
  pick.setAttribute('aria-label', t('Games'));
  for (const id of ids) pick.add(new Option(title(id), id));
  const previous = button('‹', 'rank-cycle', () => select(-1));
  const next = button('›', 'rank-cycle', () => select(1));
  head.append(previous, pick, next);
  const scopes = el('div', 'rank-scopes');
  scopes.setAttribute('role', 'group');
  scopes.setAttribute('aria-label', t('Leaderboard'));
  const localButton = button(t('Local'), 'rank-local', () => { global = false; draw(); });
  const globalButton = button(t('Global'), 'rank-global', () => { global = true; draw(); });
  scopes.append(localButton, globalButton);
  const body = el('div', 'rank-body');
  // Keep the original openers mounted across a score refresh so closing a modal restores focus.
  const start = button(t('Play'), 'rank-play', play);
  const zodiacLauncher = zodiac(refreshLocal);
  const notice = el('p', 'rank-notice');
  notice.setAttribute('role', 'status');
  // The passport: one stamp per game, inked once this seat has a score for it.
  const passport = el('nav', 'rank-passport');
  passport.setAttribute('aria-label', t('Passport'));
  const booklet = el('details', 'rank-booklet');
  const caption = el('summary', 'rank-caption');
  caption.dataset.tip = t('Passport');
  booklet.append(caption, passport);
  const stamps = ids.filter(id => id !== 'life').map(id => {
    const stamp = button('', 'rank-stamp', () => { game = id; draw(); });
    stamp.dataset.game = id;
    stamp.append(id === 'flappy' ? jet() : id === 'zodiac' ? el('span', 'rank-zodiac', '🐉') : gameBadge(id), el('small', 'rank-stamp-score'));
    return stamp;
  });
  passport.append(...stamps);
  function ink() {
    let collected = 0;
    for (const stamp of stamps) {
      const id = /** @type {ScoreGame} */ (stamp.dataset.game);
      const best = book.active() ? book.read(id).scores[0] : undefined;
      stamp.classList.toggle('is-stamped', best !== undefined);
      if (best !== undefined) collected++;
      stamp.setAttribute('aria-pressed', String(id === game));
      /** @type {HTMLElement} */ (stamp.lastElementChild).textContent = best === undefined ? '' : String(best);
      stamp.setAttribute('aria-label', title(id) + ' · ' + (best === undefined ? t('No scores yet. Play a round to get started.') : t('Your best') + ' ' + best));
      stamp.dataset.tip = /** @type {string} */ (stamp.getAttribute('aria-label'));
      stamp.disabled = busy;
    }
    caption.textContent = t('Passport') + ' · ' + collected + ' / ' + stamps.length;
  }
  host.append(booklet, head, scopes, notice, body);
  /** @param {number} offset */
  function select(offset) {
    game = ids[(ids.indexOf(game) + offset + ids.length) % ids.length];
    draw();
  }
  pick.addEventListener('change', () => { game = ids[pick.selectedIndex]; draw(); });

  /** @param {Row[]} rows @param {number} [last] */
  function table(rows, last) {
    const wrap = el('div', 'rank-scroll');
    const grid = el('table', 'rank-table');
    // Narrow layouts use a two-line grid. Keep explicit table semantics for screen readers.
    grid.setAttribute('role', 'table');
    grid.setAttribute('aria-label', title(game) + ' · ' + (global ? t('Global') : t('Local')));
    const headers = [t('Rank'), t('Player')];
    if (game === 'flappy') headers.push(t('Distance'), t('Level'));
    headers.push(game === 'life' ? t('Wins') : t('Score'));
    if (game === 'life') headers.push(t('Games'));
    const tr = grid.createTHead().insertRow();
    tr.setAttribute('role', 'row');
    for (const label of headers) {
      const col = el('th', '', label);
      col.scope = 'col';
      col.setAttribute('role', 'columnheader');
      tr.append(col);
    }
    const group = grid.createTBody();
    group.setAttribute('role', 'rowgroup');
    let rank = 0;
    rows.forEach((row, i) => {
      const line = group.insertRow();
      line.setAttribute('role', 'row');
      if (!i || row.score !== rows[i - 1].score) rank = i + 1;
      line.insertCell().textContent = String(rank);
      const who = line.insertCell();
      who.append(el('bdi', '', row.handle));
      if (row.named) {
        const flag = button('⚑', 'report-flag', () => report(row.handle));
        flag.setAttribute('aria-label', t('Report the nickname {name}', { name: row.handle }));
        who.append(flag);
      }
      if (!global && last === row.score && rows[i - 1]?.score !== last) who.append(el('small', 'rank-latest', t('Last run')));
      if (game === 'flappy') {
        const km = line.insertCell();
        km.dir = 'ltr';
        km.textContent = distance(row.score) + ' km';
        line.insertCell().textContent = String(level(row.score));
      }
      line.insertCell().textContent = String(row.score);
      if (game === 'life') line.insertCell().textContent = String(row.games);
      for (const cell of line.cells) {
        cell.setAttribute('role', 'cell');
        cell.dataset.label = headers[cell.cellIndex];
      }
    });
    wrap.append(grid);
    return wrap;
  }
  function refreshLocal() {
    if (closed || !book.active()) return;
    game = book.recent;
    global = false;
    draw();
  }
  function play() {
    if (busy || !book.active()) return;
    if (game === 'life') return playLife();
    closeRound();
    if (game === 'flappy') {
      closeRound = openFlappy(moves => { book.finishFlight(moves); refreshLocal(); },
        () => { localButton.focus(); });
      return;
    }
    const round = games.find(g => g.id === game);
    if (round) closeRound = openSceneGame(round, {
      best: id => book.read(id).scores[0],
      onScore: (id, value, actions) => { book.onScore(id, value, actions); refreshLocal(); },
      onFlight: moves => { book.finishFlight(moves); refreshLocal(); },
    });
  }

  const confirm = el('dialog', 'rank-confirm');
  host.append(confirm);
  /** @param {boolean} remove @param {ScoreGame} id @param {{score:number}|{flaps:number[]}|{actions:number[]}|null} entry @param {number} score */
  function review(remove, id, entry, score) {
    if (busy || !me?.session || !book.active() || !reusableSession(me) || (!remove && (!entry || !me.share))) return;
    const session = me.session, before = revision;
    const cancel = button(remove ? t('Cancel') : t('Keep private'), 'btn', () => confirm.close());
    const action = button(remove ? t('Remove my score') : t('Share'), 'btn primary', async () => {
      if (busy || !book.active() || revision !== before || session !== me.session || !reusableSession(me) || (!remove && !me.share)) return;
      confirm.close();
      busy = true;
      draw();
      const request = revision;
      /** @param {string} text */
      const finish = text => {
        busy = false;
        if (!closed && book.active() && session === me.session && request === revision) {
          draw(text);
          (global ? globalButton : localButton).focus({ preventScroll: true });
        }
      };
      try {
        if (remove) {
          await api.removeScore(id, session);
          finish(t('Score removed.'));
        } else if (entry) {
          const improved = await api.shareScore(id, session, entry);
          finish(improved ? t('Score shared.') : t('Your best score is already on the board.'));
        }
      } catch { finish(t('Shared scores are unavailable. Try again later.')); }
    });
    const heading = el('h2', '', remove ? t('Remove my score') : t('Share this result?'));
    heading.id = 'rank-confirm-title';
    confirm.setAttribute('aria-labelledby', heading.id);
    confirm.replaceChildren(heading, el('strong','', title(id) + ' · ' + handleFor(me.tag)));
    if (!remove) {
      confirm.append(el('p', '', resultLabel(id, score)), el('p', '', t('Only your best shared score appears under a made-up name.')));
      if (id === 'flappy') confirm.append(el('p', '', t('Your flight moves are sent for verification. Only the score is kept.')));
    }
    const actions = el('div', 'rank-actions');
    actions.append(cancel, action);
    confirm.append(actions);
    confirm.showModal();
    cancel.focus();
  }

  /** @param {string} [message] */
  function draw(message = '') {
    const revisionAtStart = ++revision, id = game;
    const current = () => !closed && book.active() && revisionAtStart === revision;
    pick.value = id;
    host.dataset.game = id;
    host.dataset.scope = global ? 'global' : 'local';
    localButton.setAttribute('aria-pressed', String(!global));
    globalButton.setAttribute('aria-pressed', String(global));
    previous.setAttribute('aria-label', t('Back') + ' · ' + title(ids[(ids.indexOf(id) + ids.length - 1) % ids.length]));
    next.setAttribute('aria-label', t('Next') + ' · ' + title(ids[(ids.indexOf(id) + 1) % ids.length]));
    previous.dataset.tip = previous.getAttribute('aria-label') || '';
    next.dataset.tip = next.getAttribute('aria-label') || '';
    for (const key of [previous, next, pick, localButton, globalButton]) key.disabled = busy;
    notice.textContent = busy ? '…' : message;
    ink();
    const hero = el('div', 'rank-hero');
    const header = el('div', 'rank-title');
    const titleText = el('h2', '', title(id));
    const rule = id === 'flappy' ? t('Every 100 km starts a new level. Hearts break ties.') :
      id === 'life' ? t('Only shared games count on the public leaderboard.') :
      id === 'ai' || id === 'family' ? t('Completed rounds earn 100 points. Your answers stay private.') :
      isDailyGame(id) ? t('Daily challenge') + ' · ' + arcadeRules()[id] :
      t('100 points minus 10 per mistake, with a minimum of 10.');
    header.append(titleText, el('p', '', rule));
    hero.append(id === 'flappy' ? jet() : id === 'zodiac' ? el('span', 'rank-zodiac', '🐉') : gameBadge(id), header);
    if (id !== 'zodiac') hero.append(start);
    const scores = el('div', 'rank-list');
    const actions = el('div', 'rank-actions');
    const description = el('p', 'soft rank-detail');
    body.replaceChildren(hero, scores, actions, description);
    if (id === 'zodiac') hero.after(zodiacLauncher);
    if (busy) return;
    if (!global) {
      const result = id === 'life' ? null : book.read(id);
      const rows = result ? result.scores.map(score => ({ score, handle: t('You') })) :
        life.games ? [{ handle: t('You'), score: life.wins, games: life.games }] : [];
      if (rows.length) {
        const best = el('div', 'rank-best');
        best.append(el('strong', '', t('Your best')), el('span', '', resultLabel(id, rows[0].score)));
        if (result?.last !== undefined && !result.scores.includes(result.last)) {
          best.append(el('span', '', t('Last run') + ' · ' + resultLabel(id, result.last)));
        }
        scores.append(best, table(rows, result?.last));
      } else scores.append(el('p', 'rank-empty', t('No scores yet. Play a round to get started.')));
      description.textContent = me ? t('Scores stay on this device until you share one.') : t('Only for this visit');
      if (id !== 'life' && result?.scores.length) {
        // Games 8 to 12 share only today's challenge board, replayed from its moves.
        const submitted = id === 'flappy' ? result.last
          : isDailyGame(id) ? (result.entry && 'actions' in result.entry ? replayDaily(id, result.entry.actions) ?? undefined : undefined)
          : result.scores[0];
        if (me && me.share && reusableSession(me) && result.entry && submitted !== undefined) {
          const which = id === 'flappy' ? t('Last run') : isDailyGame(id) ? t('Daily challenge') : t('Your best');
          scores.querySelector('.rank-best')?.append(button(t('Share') + ' · ' + which + ' ' + submitted, 'btn rank-share',
            () => review(false, id, result.entry, submitted)));
        } else if (me && (!me.share || !reusableSession(me))) {
          const settings = el('a', 'linklike', t('Your player'));
          settings.href = '#players';
          actions.append(el('span', 'soft', t('Sign in and allow sharing to publish a score.')), settings);
        }
        if (isDailyGame(id)) description.textContent += ' · ' + t('Only today’s first board counts for the shared board.');
        if (id === 'flappy' && me && me.share && reusableSession(me)) {
          description.textContent += ' · ' + t('The latest flight can be shared until you leave the game.');
        }
      }
      return;
    }
    if (id !== 'life') {
      description.textContent = t('Only your best shared score appears under a made-up name.');
      if (me && reusableSession(me)) actions.append(button(t('Remove my score'), 'btn rank-remove', () => review(true, id, null, 0)));
    }
    scores.setAttribute('aria-busy', 'true');
    scores.textContent = '…';
    const load = id === 'life' ? api.leaderboard().then(({ players }) => players.map(r => ({
      score: r.wins, handle: r.handle, games: r.games, named: r.named,
    }))) : api.scores(id);
    load.then(rows => {
      if (!current()) return;
      scores.removeAttribute('aria-busy');
      scores.replaceChildren(rows.length ? table(rows) : el('p', 'rank-empty', t('Nobody is on the board yet. Be the first.')));
    }).catch(() => {
      if (!current()) return;
      scores.removeAttribute('aria-busy');
      scores.replaceChildren(el('p', 'rank-empty', t('Shared scores are unavailable. Try again later.')),
        button(t('Try again'), 'btn', () => draw()));
    });
  }
  draw();
  return { host, refresh: refreshLocal, dispose() {
    closed = true;
    if (confirm.open) confirm.close();
    closeRound();
  }};
}
