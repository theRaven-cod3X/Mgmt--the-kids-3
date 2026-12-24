import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOKS, bookFilename } from '../public/config.js';
import { inEveryLanguage, setLanguage } from '../public/i18n.js';
import { BOOK_WORDS } from '../public/book-words.js';
import { matchReaderLocales, numberedQuiz, pipBook, quizzes, readerLanguage, readerLanguageLink, readerLocales, readerProblem, typed, word } from '../public/book-quiz.js';
import { PIP_BOOKS, PIP_PUZZLE, readerAnswer } from '../server/book-shelf.js';

test('the numbered collection follows the attachment order and each clue fits its edition', () => {
  const keys = quizzes.map(([key]) => key);
  assert.deepEqual(keys, ['pip-christmas', 'maya', 'maya-2', 'tayo']);
  assert.deepEqual(keys.map(bookFilename), [
    'pip-christmas.pdf',
    'Maya - Crypto and Covenant.pdf',
    'Maya - Technical Companion.pdf',
    'Tayo - Book III Handbook.pdf',
  ]);
  assert.equal(bookFilename('../maya'), '');
  for (const [i, key] of keys.slice(1).entries()) {
    const book = BOOKS.find(b => b.key === key);
    assert.equal(book.title, bookFilename(key).slice(0, -4));
    assert.equal(book.sha256, undefined);
    assert.equal(readerAnswer(key), String([2 * 5 * 9, 252 / 9, 512 / 8][i]));
    assert.equal(numberedQuiz(key, readerAnswer(key)), true);
  }
  assert.equal(PIP_PUZZLE, '6<7');
  for (const key of PIP_BOOKS) assert.equal(numberedQuiz(key, PIP_PUZZLE), false);
  assert.deepEqual(PIP_BOOKS, ['pip-christmas', 'pip-omega', 'pip-sketches', 'pip-pets']);
  assert.deepEqual([...PIP_BOOKS, 'pip-little', 'maya', 'dao', 'gaia'].filter(pipBook), PIP_BOOKS, 'the page and the server agree');
  assert.equal(readerAnswer('gaia'), '');
});

test('local phone keyboards can type the number clues without changing the invitation alphabet', () => {
  for (const digits of ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '০১২৩৪৫৬৭৮৯', '๐๑๒๓๔๕๖๗๘๙', '０１２３４５６７８９']) {
    assert.equal(typed(' ' + digits + ' '), '0123456789');
    assert.equal(numberedQuiz('', digits[9] + digits[0]), true);
  }
  assert.equal(typed('  ABCft-Å  '), 'ABCft-Å');
  assert.equal(numberedQuiz('maya', '12-34'), false);
  assert.equal(numberedQuiz('maya', '12345678901234567890'), false);
});

test('each translated clue, download and wallet disclosure keeps its placeholders', () => {
  const languages = Object.keys(inEveryLanguage('Play')).sort();
  assert.ok(languages.length >= 35);
  const fields = text => Array.from(text.matchAll(/\{\w+\}/g), m => m[0]).sort();
  for (const line of Object.values(BOOK_WORDS)) {
    const lines = inEveryLanguage(line);
    assert.deepEqual(Object.keys(lines).sort(), languages, line);
    for (const [lang, text] of Object.entries(lines)) {
      assert.ok(text.trim().length, lang);
      assert.deepEqual(fields(text), fields(line), lang + ' ' + line);
    }
  }
});

test('the bookshelf lists every human locale and keeps language links local to the page', () => {
  assert.deepEqual([...readerLocales].sort(), Object.keys(inEveryLanguage('Play')).sort());
  assert.deepEqual(readerLanguage('?lang=ar'), { lang: 'ar', dir: 'rtl' });
  assert.deepEqual(readerLanguage('?lang=sk'), { lang: 'sk', dir: 'ltr' });
  assert.deepEqual(readerLanguage('?lang=cat'), { lang: 'en', dir: 'ltr' });
  assert.deepEqual(matchReaderLocales('slovencina', 'en'), ['sk']);
  assert.deepEqual(matchReaderLocales('deutsch', 'sk'), ['de']);
  assert.ok(matchReaderLocales('Japanese', 'en').includes('ja'));
  assert.deepEqual(matchReaderLocales('日本語', 'en'), ['ja']);
  assert.deepEqual(matchReaderLocales('**', 'ar'), []);
  const source = new URL('https://gameoflife.digital/books.html?slow=1&lang=en&example=ignored#maya');
  assert.equal(readerLanguageLink('sk', source), '?lang=sk&slow=1#maya');
  setLanguage('en');
});

test('readers get actionable failures without raw server text, SQL or a wallet message', () => {
  for (const lang of ['en', 'sk', 'ur']) {
    setLanguage(lang);
    assert.equal(readerProblem(429, 'unknown', true), word('wait'));
    assert.equal(readerProblem(403, 'other-book', true), word('wrong'));
    assert.equal(readerProblem(404, 'missing', true), word('unavailable'));
    assert.equal(readerProblem(503, 'fingerprint', false), word('missing'));
    assert.equal(readerProblem(403, 'adult-only', false), word('adult'));
    assert.equal(readerProblem(500, '<script>', false), word('failed'));
    assert.notEqual(word('saved'), word('existing'));
  }
  setLanguage('en');
});

test('an unlock stays in the visit and every PDF is requested separately in a POST body', () => {
  const text = readFileSync(new URL('../public/books.js', import.meta.url), 'utf8');
  for (const path of ['unlock', 'read']) {
    const start = text.indexOf("fetch('/api/books/" + path + "',");
    assert.ok(start >= 0);
    const options = text.slice(start, text.indexOf('});', start));
    assert.match(options, /method: 'POST'/);
    assert.match(options, /cache: 'no-store'/);
    assert.match(options, /credentials: 'omit'/);
    assert.match(options, /body: JSON\.stringify\(\{[^}]*\bpass\b/);
  }
  assert.doesNotMatch(text, /localStorage|sessionStorage|document\.cookie|pushState|replaceState|location\.hash\s*=[^=]/);
  assert.match(text, /window\.addEventListener\('pagehide', \(\) => choose\('', false\)\)/);
  assert.match(text, /URL\.revokeObjectURL/);
  assert.match(text, /walletVisit\.reset\(\)/);
});
