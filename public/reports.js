// Reports: notice and action, as the EU's Digital Services Act asks of any service that keeps what people share
// (Art. 16). Anyone may report a world in the public gallery, or a nickname shown to others, with one of a few fixed
// reasons and, if they like, a few words of their own. The server checks every report; once three different people
// have reported the same thing it is hidden until the owner has looked, and his decision is written down.
// Shared by the server (server/server.js) and the game (app.js), so both know the same reasons and limits.
// Pure: nothing here is kept or sent.

/** @typedef {'world' | 'name'} ReportKind a world in the gallery, or a nickname shown to others */
/** @typedef {'open' | 'kept' | 'removed'} ReportStatus open until the owner decides: the item is kept, or removed */

/** @type {readonly ReportKind[]} */
export const REPORT_KINDS = Object.freeze(['world', 'name']);
// The reasons, in the order the game offers them. Their words are in app.js, where they are translated.
/** @type {readonly string[]} */
export const REPORT_REASONS = Object.freeze(['illegal', 'hateful', 'sexual', 'personal-data', 'spam', 'other']);
// A shared lantern world. It is never hidden by reports: it is flagged as sensitive and shown after a warning.
export const LANTERN_ID = /^W-[A-Z2-9]{8}$/;
/** @type {readonly ReportStatus[]} */
export const REPORT_STATUSES = Object.freeze(['open', 'kept', 'removed']);
export const REPORT_NOTE_MAX = 300; // characters of the reporter's own words
export const REPORT_STATEMENT_MAX = 500; // characters of the owner's reasons for a decision
export const REPORTS_TO_HIDE = 3; // reports from this many different people hide an item until the owner has looked
export const REPORT_KEEP_DAYS = 180; // a decided report is kept this long as the record of the decision, then erased
// A report's receipt number: R- and eight letters or digits, easy to read out (no I, O, 0 or 1 are ever made).
export const REPORT_REF = /^R-[A-Z2-9]{8}$/;

/**
 * Words typed by a person, made safe to keep and to show: control and direction-changing characters become spaces,
 * runs of spaces become one. Gives '' for no words, and null for anything that is not acceptable (not text, or longer
 * than `max`): the server refuses those instead of cutting them short.
 * @param {unknown} text @param {number} [max] @returns {string | null}
 */
export function cleanWords(text, max = REPORT_NOTE_MAX) {
  if (text === undefined || text === null) return '';
  if (typeof text !== 'string') return null;
  const words = text.normalize('NFC').replace(/[\p{Cc}\p{Co}\p{Cs}​‪-‮⁦-⁩]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...words].length > max ? null : words;
}

/** A nickname as it is compared: the same name however it is spaced or capitalised. @param {string} name */
export const nameKey = (name) => String(name).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
