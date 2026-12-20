import test from 'node:test';
import assert from 'node:assert/strict';
import { WALLET_QUESTIONS, walletReady, walletQuestion, answerWalletQuestion } from '../public/wallet-quiz.js';
import { inEveryLanguage, setLanguage } from '../public/i18n.js';
import { handbookText } from '../public/handbook.js';

const adult = () => ({ gate: 'ok', ageGroup: '25-44', pin: {} });

test('all 81 possible four-answer sequences need four explicit yes answers to open the wallet', () => {
  const answers = ['yes', 'unsure', 'no'];
  for (let n = 0; n < 81; n++) {
    const player = adult();
    for (let i = 0; i < 4; i++) {
      const current = walletQuestion(player.cryptoQuiz);
      const answer = answers[Math.floor(n / 3 ** i) % 3];
      const saved = structuredClone(player);
      answerWalletQuestion(player, current.step, answer);
      if (answer === 'unsure' || current.stopped) assert.deepEqual(player, saved);
      assert.equal(walletReady(player), n === 0 && i === 3);
    }
  }
});

test('help leaves a step untouched, a decline stops, restart begins at one and stale clicks cannot advance', () => {
  const player = adult();
  assert.ok(answerWalletQuestion(player, 0, 'yes'));
  assert.equal(answerWalletQuestion(player, 0, 'yes'), false);
  assert.equal(answerWalletQuestion(player, 1, 'unsure'), false);
  assert.equal(walletQuestion(player.cryptoQuiz).step, 1);
  assert.ok(answerWalletQuestion(player, 1, 'no'));
  assert.equal(answerWalletQuestion(player, 0, 'yes'), false);
  assert.ok(answerWalletQuestion(player, 0, 'restart'));
  assert.deepEqual(player.cryptoQuiz, { step: 0, stopped: false });
  assert.equal(answerWalletQuestion(player, 0, 'other'), false);
  assert.equal(walletReady(player), false);
  for (const step of [-1, 0.5, '3', 4, Infinity, NaN]) assert.equal(walletQuestion({ step, stopped: false }).step, 0);
});

test('a PIN and adult band are required independently of a stored quiz flag or address', () => {
  assert.equal(walletReady(null), false);
  for (const partial of [{ ageGroup: null }, { gate: 'young' }, { ageGroup: '16-17' }, { pin: null }]) {
    const player = { ...adult(), ...partial, wallet: 'example' };
    assert.equal(answerWalletQuestion(player, 0, 'yes'), false);
    assert.equal(walletReady({ ...player, cryptoReady: true }), false);
  }
  assert.equal(walletReady({ ...adult(), cryptoReady: 'true' }), false);
  assert.equal(walletReady({ ...adult(), cryptoReady: true }), true);
});

test('the safety questions, help and guide have all 35 translations, including the actual labels', () => {
  const guide = handbookText('wallet.quiz');
  const yes = inEveryLanguage('Yes'), unsure = inEveryLanguage('Not sure');
  const locales = Object.keys(yes);
  assert.equal(locales.length, 35);
  for (const sentence of [guide, ...WALLET_QUESTIONS.flat()]) {
    assert.deepEqual(Object.keys(inEveryLanguage(sentence)), locales);
  }
  try {
    for (const code of locales) {
      setLanguage(code);
      const instruction = inEveryLanguage(guide)[code];
      assert.ok(instruction.includes(yes[code]) && instruction.includes(unsure[code]), code);
      for (const [step, [text, help]] of WALLET_QUESTIONS.entries()) {
        const question = walletQuestion({ step, stopped: false });
        assert.equal(question.text, inEveryLanguage(text)[code]);
        assert.equal(question.help, inEveryLanguage(help)[code]);
      }
    }
  } finally { setLanguage('en'); }
});
