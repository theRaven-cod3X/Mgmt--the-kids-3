// What the community page knows of the chain and of worlds, and how it sorts and filters them.

import { codeOf, GROUND, STEPS } from '#lib/game/world-seed.ts';

/** The answer of GET /api/community/chain (server/community.js). */
export type ChainStatus =
	| { state: 'none' | 'silent' }
	| {
			state: 'running';
			chainId: string;
			height: string;
			at: string;
			blockAge: number;
			isNetwork: boolean;
			validators: Validator[];
			worlds: ChainWorld[];
			more: boolean;
	  };
export type Validator = {
	name: string;
	stake: string;
	working: boolean;
	jailed: boolean;
	licensed: boolean;
};
type ChainWorld = {
	id: string;
	side: number;
	generations: number;
	players: number;
	growing: boolean;
	lanterns: { code: string; won: number; rounds: number; land: number; stars: number } | null;
};

/** A world as a card shows it, wherever it is kept. */
export type World = {
	id: string;
	where: 'chain' | 'web';
	/** The six-board game it began with, if it did. */
	code: string | null;
	side: number;
	generations: number;
	stars: number;
	land: number;
	won: number;
	growing: boolean;
	/** A name fit for everyone: its own, or a made-up one. Worlds without a name go by their code. */
	name?: string;
	/** Its own name where that is sensitive. Only for its maker and for visitors who asked for sensitive content. */
	ownName?: string;
	/** Its own name is 18+. */
	adultName?: boolean;
	/** Its maker gave it a name. Only the maker sees this. */
	named?: boolean;
	/** Only where likes exist. */
	likes?: number;
	/** The finished ground of a shared world, 64 by 64, one digit a square. */
	picture?: string;
	/** Reported by three people: covered until a visitor chooses to look. */
	sensitive?: boolean;
	/** The owner of the site took it away. Only its maker still sees this. */
	removed?: boolean;
};

/** A world as GET /api/community/worlds gives it (server/lantern-api.js). */
export type SharedWorld = {
	id: string;
	name: string;
	ownName?: string;
	adultName: boolean;
	named?: boolean;
	number: number;
	land: number;
	stars: number;
	won: number;
	picture: string;
	likes: number;
	sensitive: boolean;
	removed?: boolean;
};
const GENERATIONS = STEPS.reduce((sum, step) => sum + step.gens, 0);
export const webWorlds = (shared: readonly SharedWorld[]): World[] =>
	shared.map(({ number, ...w }) => ({ ...w, where: 'web', code: codeOf(number), side: GROUND, generations: GENERATIONS, growing: false }));

/** What a signed-in player can do here. Each action throws when it did not work. */
export type Members = {
	/** Players of this device with a game account. */
	players: () => { name: string }[];
	/** Opens one of them with the PIN. A number is how many seconds to wait after too many wrong tries. */
	open: (which: number, pin: string) => Promise<'open' | 'wrong' | number>;
	/** The new number of likes. */
	like: (id: string, on: boolean) => Promise<number>;
	takeBack: (id: string) => Promise<void>;
	/** Sends a finished game (gameAsText in public/world-seed.js). false: this world cannot be shared. */
	share: (game: object) => Promise<boolean>;
	/** An empty name gives the made-up one back. */
	rename: (id: string, name: string, adultName: boolean) => Promise<void>;
};
/** Sends a report and gives its number. */
export type Report = (id: string, reason: string, note: string) => Promise<string>;
export type Scope = 'all' | 'chain' | 'web' | 'mine';
export type Order = 'widest' | 'oldest' | 'stars' | 'land' | 'likes';

export const chainWorlds = (status: ChainStatus): World[] =>
	status.state !== 'running'
		? []
		: status.worlds.map(({ id, side, generations, growing, lanterns }) => ({
				id,
				where: 'chain',
				code: lanterns?.code ?? null,
				side,
				generations,
				growing,
				stars: lanterns?.stars ?? 0,
				land: lanterns?.land ?? 0,
				won: lanterns?.won ?? 0
			}));

/** A block comes about every five seconds. After a minute without one something is wrong. */
export const QUIET = 60;

const rank: Record<Order, (w: World) => number> = {
	widest: (w) => w.side,
	oldest: (w) => w.generations,
	stars: (w) => w.stars,
	land: (w) => w.land,
	likes: (w) => w.likes ?? 0
};

export type Filter = {
	sensitive: boolean;
	scope: Scope;
	mine: ReadonlySet<string>;
	side: number;
	code: string;
	order: Order;
};
const plain = (code: string) => code.toUpperCase().replace(/[^0-9A-Z]/g, '');
const letters = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export const inScope = (w: World, scope: Scope, mine: ReadonlySet<string>) =>
	scope === 'all' || (scope === 'mine' ? mine.has(w.id) : w.where === scope);

/** The worlds a visitor asked for, best first. Equal ones keep their order. `side` 0 means every size. */
export const chosen = (worlds: readonly World[], { scope, mine, side, code, order, sensitive }: Filter) =>
	worlds
		.filter(
			(w) =>
				inScope(w, scope, mine) &&
				(sensitive || !w.sensitive) &&
				(!side || w.side === side) &&
				(!code || (plain(w.code ?? w.id).includes(plain(code) || '?') || letters(w.name ?? '').includes(letters(code))))
		)
		.sort((a, b) => rank[order](b) - rank[order](a));

/** Test coins, whole ones: the chain counts in millionths. */
export const coins = (micro: string) => Number(BigInt(micro) / 1_000_000n);
