import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../public/config.js';
import { inEveryLanguage, isAnimal, setLanguage, t, plain } from '../public/i18n.js';
import { inviteWords } from '../public/invite-words.js';

test('invite prompts, including dynamic game choices, are available in every human language', () => {
  const locales = Object.keys(LANGUAGES).filter(code => code !== 'en' && !isAnimal(code));
  assert.deepEqual(Object.keys(inviteWords).sort(), locales.sort());
  const keys = Object.keys(inviteWords.cs);
  assert.ok(!keys.includes('Invite a friend'), 'reuse the main catalog for the existing button');
  for (const key of ['Invite a friend', ...keys]) {
    const labels = inEveryLanguage(key);
    assert.equal(labels.en, key);
    for (const code of locales) {
      assert.ok(labels[code]?.trim(), code + ' missing ' + key);
      assert.equal(labels[code], labels[code].trim());
      if (key !== 'Invite a friend') assert.equal(labels[code], inviteWords[code][key]);
    }
  }
});

test('each locale distinguishes the three access modes, expiry and cancellation from closing', () => {
  const expiry = 'One signed-in friend. One use. Expires in 24 hours.';
  const privacy = 'Anyone with the link can play. No profile or score is included.';
  const site = 'For private invites, open gameoflife.digital in your browser.';
  const retention = 'A private invite stores both player IDs, the board, a code digest and an expiry time. It expires after 24 hours. Daily cleanup removes expired invites.';
  try {
    for (const [locale, words] of Object.entries(inviteWords)) {
      setLanguage(locale);
      assert.equal(new Set([t('Public online'), t('Private online'), t('Private offline')]).size, 3, locale);
      assert.notEqual(t('Close invite'), t('Cancel invite'), locale);
      assert.notEqual(t('Open invite'), t('Create invite'), locale);
      assert.equal(plain(expiry), words[expiry]);
      assert.match(t(expiry), /24/, locale);
      assert.equal(plain(privacy), words[privacy]);
      assert.notEqual(plain(privacy), privacy, locale);
      assert.notEqual(plain(site), site, locale);
      assert.match(plain(site), /gameoflife\.digital/, locale);
      assert.notEqual(plain(retention), retention, locale);
      assert.match(plain(retention), /24/, locale);
      assert.notEqual(t('Copy code'), 'Copy code', locale);
      assert.notEqual(t('Choose a QR image'), 'Choose a QR image', locale);
      assert.notEqual(t('Choose a QR image'), t('Scan QR code'), locale);
      assert.notEqual(t('Play together'), t('Play alone'), locale);
    }
  } finally { setLanguage('en'); }
});
