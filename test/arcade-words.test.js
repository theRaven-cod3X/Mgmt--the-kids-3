import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../public/config.js';
import { arcadeWords, arcadeText } from '../public/arcade-words.js';
import { inEveryLanguage, isAnimal, setLanguage, t, plain } from '../public/i18n.js';

test('the game catalog and arcade cover the same human languages, including dynamic titles and consent dialogs', () => {
  const locales = Object.keys(LANGUAGES).filter(code => code !== 'en' && !isAnimal(code));
  assert.deepEqual(Object.keys(arcadeWords).sort(), locales.sort());
  const keys = Object.keys(arcadeWords.cs);
  for (const required of [
    'Falling Garden', 'Bonnie’s Beat', 'Mars Mail', 'Comet Curling', 'One Seed of Life',
    'Use your game number, score and round stats on the public leaderboard?',
    'Save these moves to your private account?', 'Delete the private save?',
    'Remove this game from the public leaderboard?', 'Replace your unfinished round?',
  ]) assert.ok(keys.includes(required), required);
  for (const key of keys) {
    const labels = inEveryLanguage(key);
    assert.equal(labels.en, key);
    for (const code of locales) {
      const value = arcadeWords[code][key];
      assert.ok(value?.trim(), code + ' missing ' + key);
      assert.equal(value, value.trim());
      assert.equal(labels[code], value);
      assert.equal(arcadeText(code, key), value);
    }
  }
});

test('public and private prompts stay distinct and untranslated input falls back to English', () => {
  const prompt = 'Save these moves to your private account?';
  try {
    for (const code of Object.keys(arcadeWords)) {
      setLanguage(code);
      assert.equal(t(prompt), arcadeWords[code][prompt]);
      assert.equal(plain(prompt), t(prompt));
      assert.notEqual(t('Public'), t('Private'));
      assert.notEqual(t('Save privately'), t('Share score'));
      assert.notEqual(t('Player 1'), t('Player 2'));
    }
    assert.equal(arcadeText('en', prompt), prompt);
    assert.equal(arcadeText('zz', prompt), prompt);
    assert.equal(arcadeText('sk', 'Unknown game'), 'Unknown game');
  } finally { setLanguage('en'); }
});
