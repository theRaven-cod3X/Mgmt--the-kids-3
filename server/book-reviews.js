// Reviews of the books, written by grown-ups on the adults' site. Under /api/books/reviews (server/book-nfts.js).
//
// Who can write one: someone who answered the book's riddle or quiz, or has a code for it, and says they are 18 or
// older. The kids' and teenagers' pages cannot reach this API and never link here.
// What is kept: the book, the stars, the words, the reading language and the day. Nothing about who wrote it: no name,
// no wallet, no address of the visitor, and the code is not kept with it.
// Who sees it: nobody but the owner, until he shows it in the back office (/api/office/reviews). He can hide or erase
// any review at any time. One that waits longer than WAITING_DAYS is erased unseen.
import { randomBytes } from 'node:crypto';

export const REVIEW_ID = /^[0-9a-f]{24}$/;
export const REVIEW_WORDS = 600;
export const WAITING_DAYS = 90;
/** How many reviews may wait for the owner at once, and how many of a book the public list gives. */
export const WAITING_MOST = 500;
export const SHOWN_MOST = 100;

export const newReviewId = () => randomBytes(12).toString('hex');

/** @typedef {{ stars: number, words: string, language: string }} ReviewText */
/**
 * What a visitor sent, made plain, or why it is not taken. Links, e-mail addresses and long numbers are refused, so
 * that a review does not carry an advertisement or somebody's contact details to the owner's list.
 * @param {Record<string, unknown>} body @returns {ReviewText | { error: string, reason: 'stars' | 'words' | 'contact' }}
 */
export function cleanReview(body) {
  const stars = body.stars;
  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'Choose one to five stars.', reason: 'stars' };
  if (typeof body.words !== 'string' || body.words.length > REVIEW_WORDS * 4) return { error: `Write up to ${REVIEW_WORDS} characters.`, reason: 'words' };
  // One line of plain text: no control or invisible direction signs, runs of spaces made one.
  const words = body.words.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\u2028\u2029]+/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (!words || [...words].length > REVIEW_WORDS) return { error: `Write a few words, up to ${REVIEW_WORDS} characters.`, reason: 'words' };
  if (/(?:https?:|www\.|:\/\/|@)|\p{L}\.(?:com|net|org|io|me|ru|de|uk)\b|(?:\p{Nd}[\s().+-]*){7,}/iu.test(words)) {
    return { error: 'Leave out links, addresses and phone numbers.', reason: 'contact' };
  }
  const language = typeof body.language === 'string' && /^[a-z]{2}$/.test(body.language) ? body.language : 'en';
  return { stars, words, language };
}
