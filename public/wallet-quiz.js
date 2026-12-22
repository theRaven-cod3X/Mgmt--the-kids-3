// The wallet quiz is optional. Only an explicit Yes advances one question.
// A saved step is progress on this device. It cannot prove age or ownership.
import { plain } from './speak.js';
import { isAdult } from './gate.js';

/** @typedef {import('./store.js').Player} Player */
/** @param {Player | null} player */
export const walletReady = player => !!player?.pin && isAdult(player) && player.cryptoReady === true;

// Exact labels for the safety flow, even with animal sounds selected.
export const WALLET_WORDS = {
  yes: 'Yes', unsure: 'Not sure', no: 'No', restart: 'Start over later',
  progress: 'Question {n} of {m}', motto: 'Your crypto wallet, your funds, your fun.',
  paused: 'Crypto is not for you right now. You can still play, and your player is safe. You can come back to this later.',
};

export const WALLET_QUESTIONS = [
  ['Do you understand that crypto can lose value, and that you can lose all of it?',
    'A coin can lose all its value. You can play without buying anything.'],
  ['Will you write your secret words down, keep them offline, and never type them into a website?',
    'Anyone with your secret words can control your wallet. Keep them private and offline.'],
  ['Do you know that we cannot recover your wallet if you lose access?',
    'Pip cannot reset a wallet. Your game PIN only unlocks your local player.'],
  ['Are you playing for fun, with money you can afford to lose?',
    'There is no prize money. You can play for free without a wallet.'],
];

/** @param {Player['cryptoQuiz']} saved */
export function walletQuestion(saved) {
  const total = WALLET_QUESTIONS.length;
  const step = saved && saved.stopped === false && Number.isInteger(saved.step) && saved.step >= 0 && saved.step < total ? saved.step : 0;
  const [text, help] = WALLET_QUESTIONS[step].map(line => plain(line));
  return { text, help, step, total, stopped: saved?.stopped === true };
}

/** @param {Player} player @param {number} step @param {'yes' | 'unsure' | 'no' | 'restart'} answer */
export function answerWalletQuestion(player, step, answer) {
  if (!player.pin || !isAdult(player) || walletReady(player)) return false;
  const current = walletQuestion(player.cryptoQuiz);
  if (current.step !== step || current.stopped !== (answer === 'restart')) return false;
  if (answer === 'restart' || answer === 'no') {
    player.cryptoQuiz = { step: 0, stopped: answer === 'no' };
    return true;
  }
  if (answer !== 'yes') return false;
  player.cryptoQuiz = { step: step + 1, stopped: false };
  if (step + 1 === current.total) player.cryptoReady = true;
  return true;
}
