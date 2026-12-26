// The lantern game in this window, with its own page around it (lantern-page.js), in the words that the website has for it.
import '../../../../public/board-tools.css'; // for the piece that is carried across the window
import tools from '../../../../public/board-tools.css?inline';
import world from '../../../../public/shared-world.css?inline';
import night from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/lantern-page.css?inline';
import { sharedWords } from '../../../../public/shared-words.js';
import { codeOf } from '../../../../public/world-seed.js';
import { gameWords } from './game-words.js';
import { count, tongue } from './tongue.ts';
import type { Lanterns } from './types.ts';

export { keptPage, lanternPage, type Chain, type Move, type Round, type State } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/lantern-page.js';

export type { Kept } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/kept-world.js';

/** The styles of the game's own page. */
export function look(root: ShadowRoot) {
	root.adoptedStyleSheets = [tools, world, night].map((text) => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(text);
		return sheet;
	});
}

/** One of the website's sentences. Its blanks have names: {n}. */
export const say = (text: string, values: Record<string, string | number> = {}) =>
	(sharedWords[tongue]?.[text] ?? gameWords[tongue]?.[text] ?? text).replace(/\{(\w+)\}/g, (_, key) => (typeof values[key] === 'number' ? count(values[key]) : (values[key] ?? '')));

/** What a game on the chain came to. */
export const cameTo = (g: Lanterns) => [say('Won {a} of {b}', { a: g.won, b: g.rounds.length }), say('Stars: {a} of {b}', { a: g.stars, b: 3 * g.rounds.length }), say('Land: {n}%', { n: g.land })].join(' · ');
export const codeWords = (g: Lanterns) => say('World code') + ': ' + codeOf(g.number);
