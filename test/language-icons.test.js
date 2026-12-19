import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, LANGUAGE_GROUPS } from '../public/config.js';
import { languageIcon, languageGroupIcon } from '../public/language-icons.js';

const codes = Object.keys(LANGUAGES);
const badges = LANGUAGE_GROUPS.map(([name]) => languageGroupIcon(name));
const icons = codes.map(languageIcon);
const fallback = languageIcon('');

test('every configured voice and group has its own drawing', () => {
  const members = LANGUAGE_GROUPS.flatMap(([, group]) => group);
  assert.deepEqual(members.sort(), codes.slice().sort());
  assert.equal(icons.length, 39);
  assert.equal(badges.length, 13);
  assert.equal(new Set([...icons, ...badges, fallback]).size, 53);
});

test('both menus use decorative inline vectors without fonts, links, IDs or active content', () => {
  for (const mark of [...icons, ...badges, fallback]) {
    assert.match(mark, /^<svg [^>]+>.+<\/svg>$/u);
    for (const attr of ['aria-hidden="true"', 'focusable="false"', 'viewBox="0 0 48 48"', 'width="100%"', 'height="100%"']) {
      assert.ok(mark.split('>')[0].includes(attr), attr);
    }
    assert.doesNotMatch(mark, /(?:\s(?:on\w+|id|style|href|src|tabindex)=|url\(|undefined|NaN)/iu);
    assert.equal(mark.replace(/<\/?(?:svg|g|circle|path|ellipse|rect)\b[^>]*>/gu, ''), '');
  }
});

test('unknown keys use the same globe without reprinting caller input', () => {
  for (const key of ['__proto__', 'constructor', 'toString', 'unknown', '<unexpected>', null, undefined]) {
    assert.equal(languageIcon(key), fallback);
    assert.equal(languageGroupIcon(key), fallback);
  }
  assert.equal(languageIcon('Animal'), fallback);
  assert.equal(languageGroupIcon('cat'), fallback);
});
