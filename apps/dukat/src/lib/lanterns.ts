// The website's own lantern game (public/shared-world.js) in this window, in the words that the website has for it.
import '../../../../public/board-tools.css';
import '../../../../public/shared-world.css';
import { sharedWords } from '../../../../public/shared-words.js';
import { codeOf } from '../../../../public/world-seed.js';
import { gameWords } from './game-words.js';
import { count, tongue } from './tongue.ts';
import type { Lanterns } from './types.ts';

export { gameAsText, WORLDS } from '../../../../public/world-seed.js';
export { freshWorld, placeAsText, placeFrom, sharedWorld, type SharedState } from '../../../../public/shared-world.js';

/** One of the website's sentences. Its blanks have names: {n}. */
export const say = (text: string, values: Record<string, string | number> = {}) =>
	(sharedWords[tongue]?.[text] ?? gameWords[tongue]?.[text] ?? text).replace(/\{(\w+)\}/g, (_, key) => (typeof values[key] === 'number' ? count(values[key]) : (values[key] ?? '')));

/** What a game on the chain came to. */
export const cameTo = (g: Lanterns) => [say('Won {a} of {b}', { a: g.won, b: g.rounds.length }), say('Stars: {a} of {b}', { a: g.stars, b: 3 * g.rounds.length }), say('Land: {n}%', { n: g.land })].join(' · ');
export const codeWords = (g: Lanterns) => say('World code') + ': ' + codeOf(g.number);
