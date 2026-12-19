import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAMES, CLASSICS, EXTRA, isArcadeGame, isNewGame, canPublish, challengeDay, verifyRound, movesOf,
} from '../public/arcade-rules.js';
import { emptyBook, readBook, finish, category, localScores } from '../public/arcade-progress.js';

const games = ['falling', 'beat', 'mail', 'comet', 'seed'];
const seed = 20801;
const round = (game, relaxed = false) => ({
  game, version: 1, seed, relaxed, actions: GAMES[game].bot(seed, relaxed, false),
});
const checkpoint = game => ({round: {...round(game), actions: []}, mode: 'solo', seconds: 7});

test('a rival score survives replay locally and cannot change the recorded score', () => {
  const book = emptyBook(), r = verifyRound(round('comet'));
  finish(book, r, 'pip', 27, 149);
  const restored = readBook(JSON.parse(JSON.stringify(book)));
  assert.equal(restored.last.comet.target, 149);
  assert.equal(restored.best.comet.score, r.score);
  assert.throws(() => finish(book, r, 'pip', 27, -1));
  assert.equal(book.totals.comet.plays, 1);
});

test('only recognised games get a score category, and neither quiz can be published', () => {
  assert.deepEqual(EXTRA, games);
  assert.deepEqual(CLASSICS, ['stars', 'rocket', 'flight', 'ai', 'music', 'family', 'pairs']);
  for (const id of [...games, ...CLASSICS]) {
    assert.equal(isArcadeGame(id), true);
    assert.equal(isNewGame(id), games.includes(id));
    assert.equal(canPublish(id), !['ai','family'].includes(id));
  }
  for (const id of ['life', 'unknown', 'beat-relaxed', 'constructor', '__proto__', 'toString']) {
    assert.equal(isArcadeGame(id), false);
    assert.equal(canPublish(id), false);
    assert.equal(verifyRound({...round('beat'), game:id}), null);
  }
});

for (const game of games) {
  test(game + ' checkpoints and finishes with the same score after JSON restore', () => {
    for (const relaxed of [false, true]) {
      const mode = relaxed ? 'relaxed' : 'daily';
      const source = round(game, relaxed);
      const input = {...source, actions:source.actions.slice(0,-1)};
      const pending = {round:input, mode, seconds:7};
      const book = readBook({version:1, pending:{[game]:pending}});
      assert.deepEqual(book.pending[game], pending);
      const partial = verifyRound(book.pending[game].round);
      assert.equal(partial.done, false);
      assert.throws(() => finish(book, partial, mode, 7));
      assert.deepEqual(book.recent, []);
      assert.deepEqual(book.totals, {});
      const resumed = book.pending[game].round;
      resumed.actions.push(source.actions.at(-1));
      assert.deepEqual(resumed, source);
      assert.equal(input.actions.length + 1, source.actions.length, 'independent move arrays');
      const result = verifyRound(resumed);
      const {score, stats, done, won} = GAMES[game].simulate(seed, source.actions, relaxed);
      assert.equal(done, true);
      assert.deepEqual(result, {...source, score, stats, done, won}, 'only scores and numeric metrics leave the engine');
      assert.deepEqual(movesOf(result), source);
      assert.equal(finish(book, result, mode, 12), true);
      assert.deepEqual(book.pending, {});
      assert.deepEqual(book.last[game], {round:source, mode, seconds:12});
      assert.deepEqual(book.totals[game], {plays:1, wins:Number(won), seconds:12});
      assert.deepEqual(book.best[category(result)], book.recent[0]);
      const restored = readBook(JSON.parse(JSON.stringify(book)));
      assert.deepEqual(restored, book);
      assert.deepEqual(verifyRound(restored.last[game].round), result);
      assert.deepEqual(localScores(restored, game, 'all', !relaxed), []);
    }
  });
}

test('replays reject malformed envelopes, private fields, score claims and impossible moves', () => {
  const valid = round('beat');
  for (const bad of [null, [], {}, Object.create(valid), {...valid, version:2}, {...valid, relaxed:0},
    {...valid, score:1}, {...valid, profile:'hidden'}, {...valid, stats:{}}, {...valid, day:1}]) {
    assert.equal(verifyRound(bad), null);
  }
  for (const invalid of [-1, 0.1, 2**32, Infinity, '0', NaN]) assert.equal(verifyRound({...valid, seed:invalid}), null);
  for (const actions of [null, {}, new Array(257).fill(0), [0,,2], [65536], [-1], [1.1], ['1'], [NaN]]) {
    assert.equal(verifyRound({...valid, actions}), null);
  }
  for (const id of games) assert.equal(verifyRound({...round(id), actions:[65535]}), null, id);
  const completed = verifyRound(valid);
  const cleaned = movesOf({...completed, privateLabel:'hidden'});
  completed.actions.length = 0;
  assert.deepEqual(cleaned, valid);
});

test('UTC challenge days cross leap day, year and Monday boundaries without local clock drift', () => {
  const day = iso => challengeDay(Date.parse(iso));
  assert.equal(challengeDay(0), 0);
  assert.equal(day('2024-02-29T23:59:59.999Z') + 1, day('2024-03-01T00:00:00Z'));
  assert.equal(day('2025-01-01T01:00:00+02:00'), day('2024-12-31T23:00:00Z'));
  const monday = day('2024-12-30T00:00:00Z');
  assert.equal(monday - 1, day('2024-12-29T23:59:59.999Z'));
  const book = emptyBook();
  finish(book, verifyRound(round('beat')), 'daily', 5);
  const row = book.recent[0];
  const entry = (offset, score) => ({...row, day:monday+offset, score});
  book.best = {};
  book.recent = [entry(-1,500), entry(0,200), entry(2,200), entry(6,100), entry(7,300)];
  const scores = (period, offset) => localScores(book, 'beat', period, false, monday + offset).map(r=>r.score);
  assert.deepEqual(scores('today', 0), [200]);
  assert.deepEqual(scores('today', 1), []);
  assert.deepEqual(scores('week', 0), [200]);
  assert.deepEqual(scores('week', 6), [200,200,100]);
  assert.deepEqual(scores('week', 7), [300]);
  assert.deepEqual(scores('all', 6), [500,200,200,100]);
  assert.equal(localScores(book,'beat','week',false,monday+6)[0].day, monday+2, 'newest tie first');
});

test('the first best survives a tie and a full history, separately for relaxed play', () => {
  const book = emptyBook();
  book.pending.mail = checkpoint('mail');
  const normal = verifyRound(round('beat'));
  const relaxed = verifyRound(round('beat', true));
  const low = verifyRound({...round('beat'), actions:Array(16).fill(0)});
  assert.ok(normal.score > low.score);
  assert.equal(finish(book, normal, 'solo', 10), true);
  assert.equal(finish(book, normal, 'solo', 12), false);
  assert.equal(finish(book, relaxed, 'relaxed', 20), true);
  for (let i=0; i<125; i++) assert.equal(finish(book, low, 'solo', 1), false);
  const saved = readBook(book);
  assert.equal(saved.recent.length, 120);
  assert.equal(saved.best.beat.seconds, 10);
  assert.deepEqual(saved.pending.mail, checkpoint('mail'));
  assert.deepEqual(saved.totals.beat, {plays:128, wins:2*Number(normal.won)+Number(relaxed.won), seconds:167});
  const top = localScores(saved,'beat','all',false);
  assert.equal(top.length, 20);
  assert.deepEqual(top[0], saved.best.beat);
  assert.equal(top[1].score, low.score);
  assert.deepEqual(localScores(saved,'beat','all',true), [saved.best['beat-relaxed']]);
});

test('an invalid game or misplaced checkpoint cannot hide a valid save or add private fields', () => {
  for (const raw of [null, false, 1, [], {}, {version:2, pending:{beat:checkpoint('beat')}}]) assert.deepEqual(readBook(raw), emptyBook());
  const clean = emptyBook();
  finish(clean, verifyRound(round('mail')), 'solo', 3);
  clean.pending.seed = checkpoint('seed');
  const raw = structuredClone(clean);
  raw.totals.beat = {wins:2, plays:1, seconds:0};
  raw.last.falling = checkpoint('falling');
  raw.pending.mail = raw.last.mail;
  raw.pending.falling = checkpoint('comet');
  raw.pending.comet = {...checkpoint('comet'), target:-1};
  raw.pending.beat = {...checkpoint('beat'), mode:'unknown'};
  raw.best['mail-relaxed'] = raw.best.mail;
  raw.recent.push({...raw.best.mail, seconds:-1}, {...raw.best.mail, day:1.5}, {...raw.best.mail, score:1e10});
  for (const obj of [raw, raw.totals.mail, raw.pending.seed, raw.last.mail, raw.recent[0]]) obj.privateLabel = 'discard';
  assert.deepEqual(readBook(raw), clean);
});

test('AI and family completions keep no decisions and reject invented quiz metrics', () => {
  for (const game of ['ai','family']) {
    const source = {version:1, game, seed:0, actions:[], relaxed:true};
    const book = emptyBook();
    assert.equal(verifyRound({...source, actions:[1]}), null);
    finish(book, verifyRound(source), 'relaxed', 0);
    const restored = readBook(book);
    assert.deepEqual(restored.last[game].round, source);
    assert.deepEqual(restored.recent[0].stats, {});
    for (const stats of [{answer:1}, {privateNumber:1}, {moves:-1}, {score:Infinity}]) {
      const invalid = {...restored.recent[0], stats};
      const loaded = readBook({version:1, recent:[invalid], best:{[category(invalid)]:invalid}});
      for (const row of [...loaded.recent,...Object.values(loaded.best)]) assert.deepEqual(row.stats,{});
    }
  }
});

test('finishing a round copies the verified moves and never trusts a supplied score or summary', () => {
  const valid = verifyRound(round('seed')), claimed = structuredClone(valid);
  claimed.score = 999999;
  claimed.stats = {privateNumber:123};
  claimed.won = !valid.won;
  const book = emptyBook();
  for (const bad of [-1, 0.1, NaN, Infinity, '0', 1e10]) {
    assert.throws(() => finish(book, claimed, 'solo', bad));
  }
  assert.throws(() => finish(book, claimed, 'unknown', 0));
  assert.throws(() => finish(book, {...claimed, actions:[]}, 'solo', 0));
  assert.deepEqual(book, emptyBook());
  finish(book, claimed, 'solo', 0);
  assert.equal(claimed.score, 999999);
  claimed.actions.length = 0;
  claimed.stats.privateNumber = 0;
  assert.equal(book.best.seed.score, valid.score);
  assert.equal(book.best.seed.won, valid.won);
  assert.deepEqual(book.best.seed.stats, valid.stats);
  assert.deepEqual(verifyRound(book.last.seed.round), valid);
  assert.deepEqual(readBook(book), book);
});

test('each game accepts its own bounded metrics, never unrelated numeric metadata', () => {
  const invalid = {
    falling: {flowers:15}, beat:{accuracy:101}, mail:{moves:121}, comet:{longest:188}, seed:{generations:91},
    flight:{hearts:4}, stars:{moves:10}, rocket:{mistakes:3}, music:{moves:9}, pairs:{moves:6},
  };
  const classic = {flight:[0,2,1,0,1], stars:[0,1,2,3,4], rocket:[0,1,2], music:[0,2,1,3], pairs:[0,5,1,3,2,4]};
  for (const [game, excess] of Object.entries(invalid)) {
    const source = isNewGame(game) ? round(game) : {game, version:1, seed:0, actions:classic[game], relaxed:false};
    const book = emptyBook();
    finish(book, verifyRound(source), 'solo', 0);
    const valid = book.recent[0];
    const key = Object.keys(valid.stats)[0];
    const bad = [[], {}, {...valid.stats, ...excess}, {...valid.stats, privateNumber:1},
      ...[-1, 1.5, '1', Infinity, NaN].map(n=>({...valid.stats, [key]:n}))];
    const restored = readBook({version:1, recent:[...bad.map(stats=>({...valid, stats})), valid]});
    assert.deepEqual(restored.recent, [valid], game);
  }
});
