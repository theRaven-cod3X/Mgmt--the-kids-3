// Games 8 to 12. Codex wrote these five for the arcade (19 Dec 2026, f24a37b).
// Each module is deterministic: simulate(seed, actions) replays a round and
// mount(root, ctx) draws it. Here they play in the same dialog as games 1 to 7,
// with the same promise: no account, no saved answers, no requests.
import { t } from './speak.js';
import { sound } from './sound.js';
import { challengeDay, dailyRound } from './game-scores.js';
import * as falling from './arcade-falling.js';
import * as beat from './arcade-beat.js';
import * as mail from './arcade-mail.js';
import * as comet from './arcade-comet.js';
import * as seed from './arcade-seed.js';

/** @typedef {'falling'|'beat'|'mail'|'comet'|'seed'} ArcadeId */
/** @typedef {{done: boolean, won: boolean, score: number, stats: Record<string, number>}} Outcome */
/** @typedef {{simulate: (seed: number, actions: number[], relaxed: boolean) => Outcome | null,
 *  mount: (root: HTMLElement, ctx: import('./arcade-types.js').ArcadeContext) => () => void}} ArcadeModule */

/** @type {Record<ArcadeId, ArcadeModule>} */
const GAMES = { falling, beat, mail, comet, seed };
/** @type {ArcadeId[]} */
export const ARCADE_IDS = ['falling', 'beat', 'mail', 'comet', 'seed'];

/** @param {string} id @returns {id is ArcadeId} */
export const isArcade = id => Object.hasOwn(GAMES, id);

/** English keys: translated in arcade-words.js. */
export function arcadeTitles() {
  return {
    falling: t('Falling Garden'), beat: t('Bonnie’s Beat'), mail: t('Mars Mail'),
    comet: t('Comet Curling'), seed: t('One Seed of Life'),
  };
}

/** One line per game, in the same voice as the rules of games 1 to 7. */
export function arcadeRules() {
  return {
    falling: t('Match four seeds. Plant 24 pairs.'),
    beat: t('Tap the glowing paw'),
    mail: t('Turn the paths to connect Mars and Earth.'),
    comet: t('Pull back and release'),
    seed: t('Plant one seed to keep life going.'),
  };
}

// The score words the games report, in the order they are shown.
/** @type {Record<string, string>} */
const MEASURES = { flowers: 'Flowers', chains: 'Chains', accuracy: 'Accuracy', streak: 'Streak', perfect: 'Perfect',
  precision: 'Precision', longest: 'Longest throw', deliveries: 'Deliveries', rescued: 'Rescued',
  generations: 'Generations', population: 'Population', moves: 'Moves', turns: 'Turns' };

// A new board each day, and Replay deals the next one. The same seed always
// gives the same round, so two people on the same day play the same garden.
// Only the first board of the day is the daily challenge that can be shared.

/**
 * @param {HTMLElement} stage
 * @param {ArcadeId} id
 * @param {number} variant
 * @param {(result: {score: number, actions?: number[]}) => void} done
 * @param {AbortSignal} signal
 * @param {number} [seed] an invited board: the same starting number on every device, never a daily challenge
 */
export function mountArcade(stage, id, variant, done, signal, seed) {
  const game = GAMES[id];
  const day = challengeDay(), round = seed ?? dailyRound(day, variant);
  /** @type {number[]} */
  const actions = [];
  let state = game.simulate(round, actions, false);
  if (!state) return;

  const wrap = document.createElement('div');
  wrap.className = 'arcade-stage';
  wrap.dataset.arcade = id;
  const rule = Object.assign(document.createElement('p'), { className: 'arcade-rule', textContent: arcadeRules()[id] });
  const bar = Object.assign(document.createElement('div'), { className: 'arcade-bar' });
  const score = Object.assign(document.createElement('strong'), { className: 'arcade-score' });
  const music = Object.assign(document.createElement('button'), { type: 'button', className: 'arcade-sound' });
  music.textContent = music.dataset.tip = t('Game sound');
  music.setAttribute('aria-pressed', 'false');
  bar.append(score, music);
  const board = Object.assign(document.createElement('div'), { className: 'arcade-board' });
  const summary = Object.assign(document.createElement('dl'), { className: 'arcade-summary' });
  summary.setAttribute('aria-label', t('Score'));
  summary.hidden = true;
  // Four of the five games already print their own instruction above the board.
  rule.hidden = id !== 'falling';
  wrap.append(rule, bar, board, summary);
  stage.append(wrap);

  const showScore = () => { score.textContent = t('Score') + ' ' + (state?.score ?? 0); };
  showScore();

  /** @type {AudioContext | null} */
  let audio = null;
  music.addEventListener('click', async () => {
    if (audio) { void audio.close().catch(() => {}); audio = null; music.setAttribute('aria-pressed', 'false'); return; }
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      await audio.resume();
      music.setAttribute('aria-pressed', 'true');
      note(523);
    } catch { audio = null; music.disabled = true; }
  }, { signal });
  /** @param {number} hz @param {number} [seconds] */
  function note(hz, seconds = .22) {
    if (!audio || signal.aborted || document.hidden || !Number.isFinite(hz)) return;
    const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.0012 * Math.max(sound.volume(), 10), now + .01);
    gain.gain.exponentialRampToValueAtTime(.0001, now + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start(); osc.stop(now + seconds + .02);
  }

  let timer = 0;
  /** @param {number} action */
  function act(action) {
    if (signal.aborted || !state || state.done) return false;
    const next = game.simulate(round, [...actions, action], false);
    if (!next) return false;
    actions.push(action);
    state = next;
    showScore();
    if (next.done) timer = window.setTimeout(finish, id === 'seed' ? 1200 : 680);
    return true;
  }
  function finish() {
    if (signal.aborted || !state) return;
    summary.replaceChildren();
    for (const [key, value] of Object.entries(state.stats)) {
      if (!Object.hasOwn(MEASURES, key)) continue;
      const term = Object.assign(document.createElement('dt'), { textContent: t(MEASURES[key]) });
      const detail = Object.assign(document.createElement('dd'),
        { textContent: String(value) + (key === 'accuracy' || key === 'precision' ? '%' : '') });
      const pair = document.createElement('div');
      pair.append(term, detail);
      summary.append(pair);
    }
    summary.hidden = !summary.childElementCount;
    // Leave the final pattern and results together, without a stale tap prompt.
    if (id === 'beat') {
      const call = board.querySelector('.beat-call');
      if (call) call.textContent = '✓ ' + t('Done');
    }
    // The moves count for the daily challenge only on the day they were played.
    const daily = seed === undefined && variant === 0 && challengeDay() === day;
    done({ score: state.score, ...(daily ? { actions: actions.slice() } : {}) });
  }

  const unmount = game.mount(board, { seed: round, relaxed: false, actions, act, note, t });
  // Keep the original controls, keyboard handlers and SVG coordinate systems.
  // The setting provides the scenery independently of each game's controls.
  const field = board.querySelector('.fg-field, .beat-pads, .pam-board, .comet-rink, .pas-board');
  if (field) {
    const setting = document.createElement('div');
    setting.className = 'arcade-setting';
    field.before(setting);
    setting.append(field);
  }
  for (const button of board.querySelectorAll('button')) {
    button.dataset.tip ||= button.getAttribute('aria-label') || button.textContent || arcadeRules()[id];
  }
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    unmount();
    void audio?.close().catch(() => {});
  }, { once: true });
}
