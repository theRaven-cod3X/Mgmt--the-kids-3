// The same arcade works as an in-memory toy on the youth hosts and in the installed game.
// Only the adult entry point can supply a player book or account actions.
import { GAMES, CLASSICS, EXTRA, isNewGame, canPublish, challengeDay, verifyRound, movesOf } from './arcade-rules.js';
import { emptyBook, finish, localScores } from './arcade-progress.js';
import { cover } from './arcade-art.js';

/** @typedef {import('./arcade-types.js').Round} Round */
/** @typedef {import('./arcade-types.js').VerifiedRound} VerifiedRound */
/** @typedef {import('./arcade-progress.js').Entry} Entry */
/** @typedef {import('./arcade-progress.js').Mode} Mode */
/** @typedef {Entry & {pass?:boolean, duet?:boolean, first?:VerifiedRound}} Run */
/** @typedef {() => void} Action */
/** @type {Record<string, string>} */
const titles = { falling:'Falling Garden', beat:'Bonnie’s Beat', mail:'Mars Mail', comet:'Comet Curling', seed:'One Seed of Life',
  stars:'Star trail', rocket:'Rocket workshop', flight:'Meteor flight', ai:'AI alignment quiz', music:'Window melody', family:'2+1 family alignment quiz', pairs:'Matching pairs' };
/** @type {Record<string,string>} */
const instructions = {falling:'Match four seeds. Plant 24 pairs.', beat:'Tap the glowing paw', mail:'Turn the paths to connect Mars and Earth.', comet:'Pull back and release', seed:'Plant one seed to keep life going.'};
/** @type {Record<string,string>} */
const measures = {flowers:'Flowers',chains:'Chains',turns:'Turns',accuracy:'Accuracy',streak:'Streak',perfect:'Perfect',precision:'Precision',
  longest:'Longest throw',points:'Points',moves:'Moves',deliveries:'Deliveries',difficulty:'Difficulty',rescued:'Rescued',
  generations:'Generations',population:'Population',mistakes:'Mistakes',hearts:'Hearts'};
// Both the full games page and the arcade use the same order and localized titles.
/** @param {(key:string)=>string} translate */
export function arcadeChoices(translate) {
  return EXTRA.map((id, i) => ({ id, n: CLASSICS.length + i + 1, title: translate(titles[id]) }));
}

const modes = {solo:'Solo',daily:'Daily challenge',pip:'Pip',beep:'Beep',yesterday:'Yesterday’s Pip',relaxed:'Relaxed',challenge:'Challenge a friend'};
/** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {string} cls @param {string} [value] */
function el(tag, cls, value = '') {
  const x = document.createElement(tag); x.className = cls; x.textContent = value; return x;
}
/** @param {string} label @param {Action} action @param {string} [kind] */
function button(label, action, kind = '') {
  const b = el('button', 'pa-button ' + kind, label);
  b.type = 'button'; b.dataset.tip = label;
  b.addEventListener('click', action);
  return b;
}
/** @param {string} label @param {string} mark @param {Action} action */
function icon(label, mark, action) {
  const b = button(label, action, 'pa-icon');
  b.setAttribute('aria-label', label); b.title = label; b.textContent = mark;
  return b;
}
/** @param {string} label @param {string} value */
function metric(label, value) {
  const item = el('div', 'pa-stat');
  item.append(el('strong','',value), el('small','',label));
  return item;
}
/** @param {number} seconds */
function duration(seconds) { return Math.floor(seconds/60) + '∶' + String(seconds%60).padStart(2,'0'); }

/** @param {import('./arcade-types.js').ArcadeOptions} options */
export function createArcade(options = {}) {
  const youth = options.youth === true;
  const invited = youth ? undefined : options.invited;
  const isolated = youth || !!invited;
  const book = (!isolated && options.book) || emptyBook();
  const account = isolated ? undefined : options.account;
  const publicBoard = isolated ? undefined : options.publicBoard;
  const persist = isolated ? undefined : options.persist;
  const invite = isolated ? undefined : options.invite;
  const friends = (!isolated && options.friends) || new Set();
  const t = options.t || (x => x);
  const games = youth ? EXTRA : [...EXTRA, ...CLASSICS];
  const dialog = el('dialog','pa-dialog');
  dialog.setAttribute('aria-labelledby','pa-title');
  const bar = el('header','pa-bar'), title = el('h2','pa-title');
  title.id = 'pa-title'; title.tabIndex = -1;
  const main = el('div','pa-screen');
  const status = el('p','pa-status');
  status.setAttribute('role','status');
  dialog.append(bar, status, main);
  let direct = false;
  let current = 'falling', audioOn = false, disposed = false, epoch = 0, failed = false;
  /** @type {Action} */
  let cleanup = () => {};
  /** @type {Action} */
  let back = close;
  /** @type {Action | null} */
  let pause = null;
  /** @type {AudioContext | undefined} */
  let audio;
  /** @param {number} hz @param {number} [seconds] */
  function note(hz, seconds = .22) {
    if (!audio || !audioOn || !dialog.open || document.hidden || !Number.isFinite(hz)) return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    oscillator.frequency.value = hz;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.062, now + .01);
    gain.gain.exponentialRampToValueAtTime(.0001, now + seconds);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(); oscillator.stop(now + seconds + .02);
  }
  const speaker = icon(t('Sound'), '♫', () => {
    audioOn = !audioOn;
    if (audioOn) {
      try { audio ??= new AudioContext(); void audio.resume(); note(523); }
      catch { audioOn = false; speaker.disabled = true; }
    } else if (audio) void audio.suspend();
    speaker.setAttribute('aria-pressed',String(audioOn));
  });
  speaker.classList.add('pa-sound'); speaker.setAttribute('aria-pressed','false');
  speaker.disabled = !window.AudioContext;
  function reset() {
    epoch++; pause = null;
    cleanup(); cleanup = () => {};
  }
  function close() {
    reset(); dialog.close(); dialog.remove(); main.replaceChildren();
    bar.replaceChildren(); back = close;
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',hide);
    audioOn = false; speaker.setAttribute('aria-pressed','false');
    if (audio) { void audio.close(); audio = undefined; }
  }
  function checkpoint() {
    if (persist) failed = !persist();
    if (failed) status.textContent = t('Not saved');
  }
  function hide() { if (dialog.open) pause?.(); }
  function visibility() { if (document.hidden) hide(); }
  dialog.addEventListener('cancel', e => { e.preventDefault(); back(); });
  dialog.addEventListener('close', () => { if (!dialog.open && dialog.isConnected) close(); });
  /** @param {string} label @param {Action} [previous] @param {string} [style] */
  function page(label, previous = close, style = '') {
    reset(); back = previous;
    title.textContent = label;
    dialog.className = 'pa-dialog ' + style;
    status.textContent = failed ? t('Not saved') : '';
    main.replaceChildren();
    bar.replaceChildren();
    if (previous !== close) bar.append(icon(t('Back'),'‹',previous));
    bar.append(title, speaker, icon(t('Close'),'×', () => { if (pause) pause(); else close(); }));
    dialog.scrollTop = 0; main.scrollTop = 0;
    title.focus({preventScroll:true});
  }
  /** @param {string} selected */
  function tabs(selected) {
    const nav = el('nav','pa-tabs');
    nav.setAttribute('aria-label',t('Arcade'));
    for (const [label, action] of /** @type {[string,Action][]} */ ([[t('Games'),shelf],[t('Leaderboard'),()=>scores()],[t('Passport'),passport]])) {
      const b = button(label,action);
      if (label === selected) b.setAttribute('aria-current','page');
      nav.append(b);
    }
    main.append(nav);
  }
  /** @param {string} key @param {Action} callback @param {Action} cancel */
  function confirmAction(key, callback, cancel) {
    page(t(titles[current]),cancel);
    const question = el('section','pa-question');
    question.append(el('h3','',t(key)));
    if (key.includes('public leaderboard?') && account) question.append(el('strong','pa-id',account.id));
    question.append(button(t('Cancel'),cancel),button(t('Continue'),callback,'pa-go'));
    main.append(question);
    question.querySelector('button')?.focus();
  }
  /** @param {() => Promise<unknown>} run @param {(value:unknown)=>void} success */
  async function request(run, success) {
    const id = ++epoch;
    status.textContent = t('Loading…');
    try {
      const data = await run();
      if (id !== epoch || !dialog.open) return;
      status.textContent = '';
      success(data);
    } catch { if (id === epoch) status.textContent = t('That did not work. Try again.'); }
  }
  /** @param {string} id */
  function choose(id) { current = id; setup(); }
  /** Only a board choice may cross into the invitation composer.
   * @param {HTMLElement} host @param {string} game @param {number} [seed] */
  function addInvite(host, game, seed) {
    if (!invite || !isNewGame(game)) return;
    host.append(button(t('Invite'), () => {
      if (!dialog.open || disposed) return;
      close();
      if (seed === undefined) invite(game);
      else invite(game,seed);
    },'pa-invite'));
  }
  function shelf() {
    // When a cover was picked on the main shelf, returning there closes the
    // dialog and restores focus to that cover instead of adding a second shelf.
    if (direct) { close(); return; }
    page(t('Pip’s games')); tabs(t('Games'));
    const tools = el('div','pa-shelf-tools');
    tools.append(el('strong','',t('Arcade') + ' · 8–12'),
      button('⤨ ' + t('Random game'), () => choose(EXTRA[Math.floor(Math.random()*EXTRA.length)]), 'pa-quiet'));
    main.append(tools);
    const grid = el('div','pa-covers');
    for (const { id, n, title } of arcadeChoices(t)) {
      const item = button(title,()=>choose(id),'pa-cover pa-tile-' + id);
      item.dataset.game = id;
      const label = el('span','pa-game-info');
      label.append(el('small','',t('Game')+' '+n),el('strong','',title));
      if (book.pending[id]) label.append(el('small','pa-pending','▶ '+t('Continue')));
      else if (book.best[id]) label.append(el('small','pa-pending','★ '+book.best[id].score));
      item.replaceChildren(cover(id),label);
      grid.append(item);
    }
    const daily = EXTRA[challengeDay()%EXTRA.length];
    const suggested = button(t('Daily challenge'),()=> { current=daily; start('daily'); },'pa-daily');
    suggested.append(el('strong','',t(titles[daily])+' ›'));
    main.append(grid,suggested,el('p','pa-fine',persist ? t('Nothing is published automatically.') : t('Nothing is saved.')));
  }
  function setup() {
    const game = current;
    page(t(titles[game]), shelf);
    const top = el('div','pa-intro pa-tile-'+game);
    top.append(cover(game),el('p','',t(instructions[game])));
    if (game === 'falling') top.lastElementChild?.prepend(t('Tap a lane to plant both seeds.')+' ');
    main.append(top);
    const pending = book.pending[game];
    if (pending) main.append(button('▶ '+t('Continue')+' · '+duration(pending.seconds),()=>play(pending),'pa-go pa-wide'));
    // Keep every mode one tap away. The group label distinguishes bot matches
    // from two-person play before anyone has to pass an unlocked device.
    /** @param {string} label */
    const group = label => {
      const row = el('div','pa-choices');
      row.setAttribute('role','group');
      row.setAttribute('aria-label', label);
      return row;
    };
    const solo = group(t('Play alone'));
    const opponent = group(t('Opponent'));
    const together = group(t('Play together'));
    for (const mode of /** @type {Mode[]} */ (['solo','daily','relaxed','pip','beep','yesterday'])) {
      const label = mode==='pip' ? t('Play against Pip') : t(modes[mode]);
      const choice = button(label,()=>start(mode), !pending && mode==='solo'?'pa-go':'');
      choice.dataset.mode=mode;
      const row = mode === 'solo' || mode === 'daily' || mode === 'relaxed' ? solo : opponent;
      row.append(choice);
    }
    const pass = button(t('Pass the device'),()=>start('solo',true));
    pass.dataset.mode = 'pass';
    together.append(pass);
    if (game === 'beat') together.append(button(t('Duet'),()=>start('solo',false,true)));
    addInvite(together,game);
    main.append(solo, el('h3','pa-group-title',t('Opponent')), opponent,
      el('h3','pa-group-title',t('Play together')), together,
      button(t('Leaderboard'),()=>scores(),'pa-wide pa-rank-link'));
    if (book.last[game]) main.append(button(t('Your last game')+' · '+book.last[game].round.actions.length+' '+t('Moves'),()=>last(game),'pa-wide'));
    if (account) {
      const box = el('details','pa-options');
      box.append(el('summary','',t('Private backup')),button(t('Restore'),()=>restore(game)),button(t('Erase'),()=>erase(game)));
      main.append(box);
    }
  }
  /** @param {Mode} mode @param {boolean} [pass] @param {boolean} [duet] @param {number} [target] */
  function start(mode, pass = false, duet = false, target) {
    const game = current;
    if (!isNewGame(game)) return;
    if ((pass || duet) && !youth && options.handoff) {
      confirmAction('Leave this player, so someone else can play.',()=>options.handoff?.(game,duet),setup);
      return;
    }
    const begin = () => {
      const seed = ['daily','challenge'].includes(mode) ? challengeDay() : mode==='yesterday' ? challengeDay()-1 : Math.floor(Math.random()*0x100000000);
      const relaxed = mode==='relaxed';
      /** @type {Round} */
      const round = {game, seed, version:1, actions:[], relaxed};
      if (mode==='pip' || mode==='beep' || mode==='yesterday') {
        const actions = GAMES[game].bot(seed,relaxed,mode==='beep');
        const result = verifyRound({...round,actions});
        if (!result?.done) { status.textContent=t('That did not work. Try again.'); return; }
        target=result.score;
      }
      play({round,mode,seconds:0,pass,duet,target});
    };
    if (book.pending[game] && !pass && !duet) confirmAction('Replace your unfinished round?',begin,setup);
    else begin();
  }

  /** @param {Run} run */
  function play(run) {
    const {round,mode,pass,duet} = run, {game,seed,relaxed} = round;
    const record = !invited && !pass && !duet;
    if (!isNewGame(game)) return;
    let state = verifyRound(round);
    if (!state || state.done) return;
    page(t(titles[game]), () => pause?.(),'pa-playing');
    const stage = el('div','pa-stage');
    const info = el('div','pa-play-info');
    const score = el('strong','',t('Score')+' '+state.score);
    const rival = mode==='beep' ? 'Beep' : mode==='challenge' ? t('Opponent') : 'Pip';
    const target = run.target !== undefined ? rival+' · '+run.target : '';
    const label = pass ? (run.first ? t('Player 2') : t('Player 1')) : duet ? t('Duet') : t(modes[mode]);
    info.append(el('span','',label),el('span','',target),score);
    const pauseButton = button(t('Pause'),()=>pause?.(),'pa-pause');
    main.append(info,stage,pauseButton);
    const started = performance.now(), before = run.seconds;
    let ended = false, finishTimer = 0;
    function remember() {
      run.seconds = before + Math.floor((performance.now()-started)/1000);
      if (record) {
        book.pending[game] = {round:movesOf(round),mode,seconds:run.seconds,target:run.target};
        checkpoint();
      }
    }
    const showPause = () => {
      page(t('Paused'), () => play(run));
      const box = el('section','pa-question');
      box.append(cover(game), el('h3','',t(titles[game])), el('p','',label+' · '+duration(run.seconds)),
        button('▶ '+t('Continue'),()=>play(run),'pa-go'),invited ? button(t('Close'),close) : button(t('Games'),shelf));
      if (account && record) box.append(button(t('Save privately'),()=>backup(round,showPause)));
      box.append(el('p','pa-fine',!persist || pass || duet ? t('Nothing is saved.') : failed ? t('Not saved') : t('Saved on this device')));
      main.append(box);
    };
    pause = () => {
      if (ended) { completed(); return; }
      remember(); showPause();
    };
    function completed() {
      if (!state?.done) return;
      if (pass && !run.first) {
        const first = state;
        page(t('Pass the device'),invited ? close : shelf);
        const box = el('section','pa-question');
        box.append(cover(game),el('h3','',t('Player 2')+' · '+t('Your turn')),
          button(t('Play'),()=>play({round:{...round,actions:[]},first,pass:true,mode,seconds:0}),'pa-go'),
          el('p','pa-fine',t('Nothing is saved.')));
        main.append(box);
        return;
      }
      result(run,state,improved);
    }
    let improved = false;
    const token = epoch;
    /** @param {number} action */
    function act(action) {
      if (ended || token !== epoch || !dialog.open) return false;
      const next = verifyRound({...round, actions:[...round.actions,action]});
      if (!next) return false;
      round.actions.push(action); state = next;
      score.textContent = t('Score')+' '+next.score;
      if (next.done) {
        ended = true;
        run.seconds = before + Math.floor((performance.now()-started)/1000);
        if (record) { improved = finish(book,next,mode,run.seconds,run.target); checkpoint(); }
        finishTimer = window.setTimeout(completed, game==='seed' ? 1200 : 680);
      } else remember();
      return true;
    }
    remember();
    const unmount = GAMES[game].mount(stage,{seed,relaxed,duet,actions:round.actions,act,note,t});
    cleanup = () => { clearTimeout(finishTimer); unmount(); };
    for (const b of stage.querySelectorAll('button')) b.dataset.tip ||= b.getAttribute('aria-label') || b.textContent || t(instructions[game]);
  }
  /** @param {Record<string,number>} stats */
  function statsOf(stats) {
    const list = el('div','pa-metrics');
    for (const [k,v] of Object.entries(stats)) {
      if (!Object.hasOwn(measures,k)) continue;
      list.append(metric(t(measures[k]),String(v)+(['accuracy','precision'].includes(k)?'%':'')));
    }
    return list;
  }
  /** @param {Run} run @param {VerifiedRound} r @param {boolean} improved */
  function result(run,r,improved) {
    current=r.game;
    const again = () => result(run,r,false);
    page(t(titles[current]),invited ? close : shelf);
    const hasStats = canPublish(current), group = run.duet || run.pass;
    const hero = el('section','pa-result');
    const title = run.duet ? t('Duet') : !hasStats ? t('Done') : improved ? t('Personal best') : t('Score');
    hero.append(el('p','',title),el('strong','pa-total',hasStats ? String(r.score) : '✓'));
    if (improved) {
      hero.classList.add('pa-best');
      note(523); const id=window.setTimeout(()=>note(784),140);
      cleanup=()=>clearTimeout(id);
    }
    const rivalScore=run.first?.score ?? run.target;
    if (rivalScore !== undefined) {
      const them = run.pass ? t('Player 1') : run.mode === 'beep' ? 'Beep' : run.mode==='challenge' ? t('Opponent') : 'Pip';
      const you = run.pass ? t('Player 2') : t('You');
      const verdict = r.score===rivalScore ? t('Tie') : t('Winner')+' · '+(r.score>rivalScore ? you : them);
      hero.replaceChildren(el('strong','pa-verdict',verdict),
        metric(them,String(rivalScore)),metric(you,String(r.score)));
    }
    main.append(hero,statsOf(r.stats));
    const actions=el('div','pa-modes');
    if (isNewGame(current)) actions.append(button(t('Play again'),()=>{
      const replay = () => play({...run,round:{...run.round,actions:[]},seconds:0,first:undefined});
      if (!group && book.pending[current]) confirmAction('Replace your unfinished round?',replay,again);
      else replay();
    },'pa-go'));
    if (invited) actions.append(button(t('Close'),close));
    else actions.append(button(t('Games'),shelf), button(t('Leaderboard'),()=>scores()));
    if (!group) addInvite(actions,current,r.seed);
    if (account && hasStats && !group) {
      actions.append(button(t('Save privately'),()=>backup(run.round,again)));
      if (!r.relaxed && (!isNewGame(current) || r.seed===challengeDay())) {
        actions.append(button(t('Share score'),()=>confirmAction('Use your game number, score and round stats on the public leaderboard?',()=>{
          void request(()=>account.publish(movesOf(r)),()=>scores('today','world'));
        },again)));
      } else if (isNewGame(current)) actions.append(button(t('Daily challenge'),()=>start('daily')));
    }
    main.append(actions,el('p','pa-fine',group || !persist ? t('Nothing is saved.') : failed ? t('Not saved') : t('Nothing is published automatically.')));
  }
  /** @param {string} game */
  function last(game) {
    const item = book.last[game], r = item && verifyRound(item.round);
    if (r?.done) result(item,r,false);
  }
  /** @param {Round} round @param {Action} returnTo */
  function backup(round,returnTo) {
    if (!account) return;
    confirmAction('Save these moves to your private account?',()=>{
      void request(()=>account.save(movesOf(round)),()=>{ returnTo(); status.textContent=t('Private backup')+' ✓'; });
    },returnTo);
  }
  /** @param {string} game */
  function erase(game) {
    const returnTo = isNewGame(game) ? setup : () => scores();
    if (account) confirmAction('Delete the private save?',()=>{
      void request(()=>account.erase(game),()=>{ returnTo(); status.textContent=t('Done'); });
    },returnTo);
  }
  /** @param {string} game */
  function restore(game) {
    if (!account) return;
    void request(()=>account.restore(game),input=>{
      const r=verifyRound(input);
      if (!r || r.game!==game) { status.textContent=t('No games yet.'); return; }
      const mode=r.relaxed ? 'relaxed' : r.seed===challengeDay() ? 'daily' : 'solo';
      if (r.done) {
        result({mode,round:movesOf(r),seconds:0},r,false);
        return;
      }
      const begin = () => play({round:movesOf(r),mode,seconds:0});
      if (book.pending[game]) confirmAction('Replace your unfinished round?',begin,setup);
      else begin();
    });
  }
  function passport() {
    page(t('Passport')); tabs(t('Passport'));
    const totals = Object.values(book.totals);
    const sum = el('div','pa-metrics');
    sum.append(metric(t('Stamps'),totals.length+' / '+games.length),
      metric(t('Games played'),String(totals.reduce((n,x)=>n+x.plays,0))),
      metric(t('Wins'),String(totals.reduce((n,x)=>n+x.wins,0))));
    main.append(sum);
    for (const game of games) {
      const data = book.totals[game];
      const row = button(t(titles[game]),()=>{ current=game; scores(); },'pa-stamp');
      row.prepend(el('strong',data?'pa-earned':'',data?'★':'☆'));
      const best = book.best[game] || book.best[game+'-relaxed'];
      row.append(el('small','',data ? data.plays+' × · '+duration(data.seconds)+(best && canPublish(game) ? ' · '+best.score : '') : '—'));
      main.append(row);
    }
  }

  /** @param {string} [period] @param {string} [where] @param {boolean} [relaxed] */
  function scores(period='all',where='device',relaxed=false) {
    const game=current;
    page(t('Leaderboard')); tabs(t('Leaderboard'));
    const picker = el('select','pa-select');
    picker.setAttribute('aria-label', t('Game'));
    for (const id of games) {
      const o=el('option','',t(titles[id])); o.value=id; o.selected = id===game; picker.append(o);
    }
    const life = options.mainScores;
    if (life && !youth) {
      const o=el('option','',t('The Game of Life')); o.value='life'; picker.append(o);
    }
    picker.addEventListener('change',()=>{
      if (picker.value==='life' && life) { close(); life(); return; }
      current=picker.value;
      scores(period,canPublish(current)?where:'device');
      dialog.querySelector('select')?.focus();
    });
    main.append(picker);
    const competitive = canPublish(game);
    if ((account || publicBoard) && competitive) {
      const sources=el('div','pa-tabs');
      for (const [k,v] of [['device','This device'],['world','The world'],['friends','Friends']]) {
        if (k==='friends' && !account) continue;
        const b=button(t(v),()=>scores(period,k));
        b.dataset.source=k; b.setAttribute('aria-pressed',String(where===k)); sources.append(b);
      }
      main.append(sources);
    }
    const range=el('div','pa-tabs pa-period');
    for (const [k,v] of [['today','Today'],['week','This week'],['all','All time']]) {
      const b=button(t(v),()=>scores(k,where,relaxed));
      b.setAttribute('aria-pressed',String(period===k)); range.append(b);
    }
    main.append(range);
    const list=el('div','pa-rows');
    const empty = () => list.append(el('p','pa-fine',t('No games yet.')));
    const playNow = () => button(t('Play'),()=>{
      if (isNewGame(game)) choose(game);
      else if (!youth && options.classic) { close(); options.classic(game); }
    },'pa-go');
    if (where==='device' || !(account || publicBoard) || !competitive) {
      if (competitive && isNewGame(game)) {
        const toggle = button(t('Relaxed'),()=>scores(period,'device',!relaxed),'pa-quiet');
        toggle.setAttribute('aria-pressed',String(relaxed)); main.append(toggle);
      }
      const rows=localScores(book,game,period,!competitive || relaxed);
      if (!rows.length) empty();
      for (const [i,row] of rows.entries()) {
        const line=el('details','pa-row'), head=el('summary','');
        const label = competitive ? t(modes[row.mode]) : t('Done');
        head.append(el('b','',String(i+1)),el('span','',label),el('strong','',competitive? String(row.score):'✓'));
        line.append(head,el('small','',new Date(row.day*86400000).toISOString().slice(0,10)+(row.seconds?' · '+duration(row.seconds):'')),statsOf(row.stats));
        list.append(line);
      }
      const links=el('div','pa-modes');
      if (isNewGame(game) || (!youth && options.classic)) links.append(playNow());
      if (book.last[game]) links.append(button(t('Your last game'),()=>last(game)));
      main.append(links,list);
      if (account && competitive && !isNewGame(game)) {
        const restoreButton = button(t('Restore'),()=>restore(game));
        main.append(restoreButton, button(t('Erase'),()=>erase(game)));
      }
      return;
    }
    const online = account;
    const hint = el('p','pa-fine',t('Only shared games count on the public leaderboard.'));
    main.append(hint);
    if (isNewGame(game)) main.append(button(t('Daily challenge'),()=>start('daily'),'pa-go'));
    else if (!youth && options.classic) main.append(playNow());
    if (where==='friends' && online) {
      const pick = el('div','pa-friends');
      const field=el('input','pa-select');
      field.placeholder=t('Player number'); field.setAttribute('aria-label',field.placeholder);
      field.maxLength=13; field.autocomplete='off'; field.spellcheck=false; field.dir='ltr';
      const add = button('+ '+t('Friends'),()=>{
        if (!/^\d{1,6}_\d{6}$/.test(field.value) || friends.size>=19) { field.focus(); field.setAttribute('aria-invalid','true'); return; }
        friends.add(field.value); scores(period,where);
      });
      field.addEventListener('keydown',e=>{ if (e.key==='Enter') add.click(); });
      pick.append(field,add);
      for (const id of friends) pick.append(button(id+' ×',()=>{friends.delete(id); scores(period,where);},'pa-quiet'));
      main.append(pick);
      if (!friends.size) { main.append(el('p','pa-fine',t('Player number')+' · '+online.id)); return; }
    }
    main.append(list);
    const id=++epoch;
    status.textContent=t('Loading…');
    const ranking = online ? online.ranks(game,period,where==='friends' ? [...friends,online.id] : undefined) : publicBoard?.(game,period);
    void ranking?.then(data=>{
      if (id!==epoch || !dialog.open) return;
      status.textContent='';
      if (!data.rows.length) empty();
      for (const [i,row] of data.rows.entries()) {
        const line=el('details','pa-row'), head=el('summary','');
        const own=row.userId===online?.id;
        head.append(el('b','',String(i+1)),el('span','pa-id',own?t('You')+' · '+row.userId:row.userId),el('strong','',String(row.score)));
        line.append(head,el('small','',t('Verified score')+' · '+row.at.slice(0,10)),statsOf(row.stats));
        if (!own && isNewGame(game) && challengeDay(Date.parse(row.at))===challengeDay()) {
          const challenge=button(t('Challenge a friend'),()=>{
            if (challengeDay(Date.parse(row.at))===challengeDay()) start('challenge',false,false,row.score);
            else scores(period,where);
          },'pa-go');
          challenge.dataset.tip=t('Play the same challenge as this player.');
          line.append(challenge);
        }
        if (online && !own && !friends.has(row.userId) && friends.size < 19)
          line.append(button('+ '+t('Friends'),()=>{friends.add(row.userId); scores(period,'friends');}));
        list.append(line);
      }
      if (online) main.append(el('p','pa-fine',t('Player number')+' · '+online.id),
        button(t('Remove score'),()=>confirmAction('Remove this game from the public leaderboard?',()=>{
          void request(()=>online.withdraw(game),()=>scores(period,where));
        },()=>scores(period,where)),'pa-wide'));
    }).catch(()=>{ if(id===epoch) status.textContent=t('That did not work. Try again.'); });
  }
  return {
    /** @param {import('./arcade-types.js').ArcadeView} [view] @param {{game:string,duet:boolean}} [group] */
    open(view='games', group) {
      if (disposed || dialog.open) return;
      document.body.append(dialog);
      dialog.showModal();
      document.addEventListener('visibilitychange',visibility);
      window.addEventListener('pagehide',hide);
      direct = false;
      if (invited) {
        const {game, seed, pass} = invited;
        current = game;
        play({round:{version:1,game,seed,actions:[],relaxed:false}, mode:'solo', pass, seconds:0});
      } else if (group && isNewGame(group.game) && !persist && !account) {
        current=group.game;
        start('solo',!group.duet,group.duet);
      } else if (typeof view === 'object' && view && isNewGame(view.game)) {
        direct = true;
        choose(view.game);
      } else if (view === 'passport') passport();
      else if (view === 'scores') scores();
      else shelf();
    },
    dispose() {
      disposed = true; close();
    },
  };
}
