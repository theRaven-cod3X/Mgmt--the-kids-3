// Pip's built-in replies: what Pip says when no AI writer is connected, or when it does not answer in time.
// One line for every outcome (win, lose, neutral) and every age group the game knows, plus one for players
// who gave no age group. A win or a loss also depends on how the board ended. When an AI writer such as
// ChatGPT is connected on the server (see server/pip.js), its reply is shown instead and these are the fallback.
// Each line is an English key for t(), so it can be translated like any other sentence.
import { ageBand } from './gate.js';

/** @typedef {Record<string, string>} LinesByAge an English line for each age group, and `any` */
/** @type {{ win: { lives: LinesByAge, dies: LinesByAge }, lose: { lives: LinesByAge, dies: LinesByAge }, neutral: LinesByAge }} */
export const PIP_LINES = {
  win: {
    lives: {
      '16-17': 'You called it. Your world found its balance and kept going. Nicely read.',
      '18-24': 'You called it. Your world found its rhythm and never looked back.',
      '25-44': 'You were right. Your world settled into a balance and carried on without asking anyone.',
      '45+': 'You were right. Your world found a steady shape and kept it. Patience wins again.',
      any: 'You were right. Your world found its balance and kept going.',
    },
    dies: {
      '16-17': 'You called it. Your world faded out, just as you said. Knowing when things end is a skill too.',
      '18-24': 'You called it. Your world burned bright and went dark, exactly on your word.',
      '25-44': 'You were right. Your world ran its course and stopped. You saw the ending before it did.',
      '45+': 'You were right. Your world wound down quietly, just as you expected.',
      any: 'You were right. Your world faded away, just as you said.',
    },
  },
  lose: {
    lives: {
      '16-17': 'Not this time. Your world refused to fade: a few cells found each other and held on. Try another drawing.',
      '18-24': 'Not this time. You bet on the end, and your world simply would not quit.',
      '25-44': 'Not this time. Somewhere in your world a few cells found each other and held on. Life is stubborn.',
      '45+': 'Not this time. Your world had more staying power than you gave it credit for.',
      any: 'Not this time. Your world refused to fade. Somewhere in it, a few cells found each other and held on.',
    },
    dies: {
      '16-17': 'Not this time. Your world ran out of neighbours. Life needs company, so draw them closer next time.',
      '18-24': 'Not this time. Your world ran out of neighbours. Even cells need friends.',
      '25-44': 'Not this time. Your world ran out of neighbours. Life needs company, and yours ended up alone.',
      '45+': 'Not this time. Your world thinned out until nobody was left next door.',
      any: 'Not this time. Your world ran out of neighbours. Life needs company, and yours ended up alone.',
    },
  },
  neutral: {
    '16-17': 'A draw. Nobody won and nobody lost, and the world did what it wanted anyway.',
    '18-24': 'A draw. You both read it the same way. The board keeps its own counsel.',
    '25-44': 'A draw. Two prophets, one answer. The rules were never going to take sides.',
    '45+': 'A draw. You saw it the same way, which is its own kind of agreement.',
    any: 'A draw. Nobody won and nobody lost. The world did what it wanted.',
  },
};

// outcome: 'win', 'lose' or 'neutral'. alive: whether life was still going when the board stopped.
/**
 * @param {'win' | 'lose' | 'neutral'} outcome
 * @param {boolean | null} alive
 * @param {string | null | undefined} ageGroup
 * @returns {string}
 */
export function pipLine(outcome, alive, ageGroup) {
  const set = outcome === 'neutral' ? PIP_LINES.neutral : PIP_LINES[outcome][alive ? 'lives' : 'dies'];
  return set[ageBand(ageGroup) || ''] || set.any; // no age group: no such key, so the line for anyone
}
