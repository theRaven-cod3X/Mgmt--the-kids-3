// What the community page knows of the chain and of worlds, and how it sorts and filters them.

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
	/** Only where likes exist. */
	likes?: number;
};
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
	scope: Scope;
	mine: ReadonlySet<string>;
	side: number;
	code: string;
	order: Order;
};
const plain = (code: string) => code.toUpperCase().replace(/[^0-9A-Z]/g, '');
export const inScope = (w: World, scope: Scope, mine: ReadonlySet<string>) =>
	scope === 'all' || (scope === 'mine' ? mine.has(w.id) : w.where === scope);

/** The worlds a visitor asked for, best first. Equal ones keep their order. `side` 0 means every size. */
export const chosen = (worlds: readonly World[], { scope, mine, side, code, order }: Filter) =>
	worlds
		.filter(
			(w) =>
				inScope(w, scope, mine) &&
				(!side || w.side === side) &&
				(!code || plain(w.code ?? w.id).includes(plain(code)))
		)
		.sort((a, b) => rank[order](b) - rank[order](a));

/** Test coins, whole ones: the chain counts in millionths. */
export const coins = (micro: string) => Number(BigInt(micro) / 1_000_000n);
