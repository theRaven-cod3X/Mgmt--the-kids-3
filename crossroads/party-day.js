// Pip and the game share a birthday (PIP_BORN in roadmap.js, a test compares them). On that day Mars invites to the party;
// from the first one on the map keeps a door to it. The day is the visitor's own, and nothing is kept or sent.
import { today } from './season.js';

export const BORN = '2027-01-01';
/** Is it Pip's birthday? @param {string} [day] YYYY-MM-DD */
export const isBirthday = (day = today()) => day >= BORN && day.slice(5) === BORN.slice(5);
/** Has the first party begun? @param {string} [day] YYYY-MM-DD */
export const partyOpen = (day = today()) => day >= BORN;
