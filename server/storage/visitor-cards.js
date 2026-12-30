// What both stores agree on for the visitors' board (server/visitors-board.js): a card's number, its key and its place.
import { randomInt } from 'node:crypto';
import { nameKey } from '../../public/reports.js';

/** The number after the #: random, so it says nothing about the account or when it came. A name with many cards gets
 * longer numbers. @param {number} tries */
export const visitorNumber = (tries) => (tries < 40 ? randomInt(1000, 10_000) : randomInt(10_000, 1_000_000));
/** The same username with the same number is there once. An anonymous card is shown as "Visitor", so it counts as one. @param {string | null} name @param {number} number */
export const visitorKeyOf = (name, number) => `${nameKey(name ?? 'Visitor')}#${number}`;
/** The fullest cards come first: by the stamps shown, then by the stars. @param {{ stamps?: string[], stars?: number }} card */
export const filledBy = ({ stamps, stars }) => (stamps?.length ?? 0) * 100 + (stars ?? 0);
