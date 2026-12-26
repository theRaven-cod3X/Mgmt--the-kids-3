// The match against Beep and the way to a planet are those of the wallet's page, so both play the same game.
export { ahead, BEEP, BEEP_JOINS, drawFor, DRAWS, ground, GROUND, held, INK, join, LINES, NEXT, onward, PIP, readyGround, RUN, WILD, winner, YOU } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/beep.js';
export { first, nextStep, PLAYED, WIDTHS } from '../../../../tools/dukat-chain/cmd/dukat-wallet/page/steps.js';

/** The matches on one world, by its width: whether one was won, how many, and how many there were. */
export type Met = Record<string, { won: boolean; wins: number; played: number }>;
const KEEP = 'dukat-beep';
function all(): Record<string, Met> {
	try {
		return JSON.parse(localStorage.getItem(KEEP) ?? '{}');
	} catch {
		return {};
	}
}
export const met = (world: string): Met => all()[world] ?? {};
export function keep(world: string, side: number, won: boolean) {
	const kept = all();
	const had = kept[world]?.[side];
	kept[world] = { ...kept[world], [side]: { won: won || Boolean(had?.won), wins: (had?.wins ?? 0) + Number(won), played: (had?.played ?? 0) + 1 } };
	localStorage.setItem(KEEP, JSON.stringify(kept));
}
