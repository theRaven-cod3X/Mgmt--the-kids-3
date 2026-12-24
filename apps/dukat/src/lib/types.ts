// What dukat-wallet answers (tools/dukat-chain/cmd/dukat-wallet: intent.go, jury.go, game.go, desktop.go) and what the
// Rust side says about the node (src-tauri/src/node.rs).

export type Purse = { name: string; address: string; cosmos: string };
export type Purses = { wallets: Purse[]; open: boolean; hasPassphrase: boolean };

export type Validator = {
	operator: string;
	name: string;
	stake: string;
	commission: string;
	mine?: string;
	rewards?: string;
	jailed?: boolean;
	standing?: string;
};
export type Round = { opens: number; closes: number; yes: number; no: number; abstain: number };
export type Proposal = {
	id: number;
	kind: string;
	title: string;
	summary: string;
	link?: string;
	actions: unknown[];
	proposer: string;
	endorsements: number;
	endorsements_needed: number;
	rounds: Round[];
	set_aside?: Round[];
	state: string;
	round?: number;
	mine?: string;
	does: string[];
	wait?: { id: number; ready_at: number; done: boolean };
};
export type Fact = { world: string; kind: string; value: string };
export type Matter = {
	fact?: Fact;
	review?: { proposal: number; reason: string };
	double?: { keep: string; extra: string[] };
};
export type Case = {
	id: number;
	matter: Matter;
	round_at: number;
	closes: number | null;
	seats: number;
	needed: number;
	true: number;
	false: number;
	between: number;
	state: string;
	verdict?: string;
	question: string;
	about: string[];
	juror: boolean;
	mine?: string;
};
export type Look = {
	chainId: string;
	height: number;
	time: number;
	address?: string;
	balance?: string;
	staked?: string;
	leaving?: { amount: string; until: number }[];
	member: boolean;
	votes: boolean;
	founder: boolean;
	founding: boolean;
	daySeconds: number;
	members: number;
	treasury: string;
	validators: Validator[];
	proposals: Proposal[];
	juries?: { seats: number; days: number; kinds: string[]; cases: Case[] };
};

export type Seat = {
	operator: string;
	account: string;
	name: string;
	until: number;
	revoked: boolean;
	signer: string;
	power: number;
	missed: number;
	window: number;
	jailed?: string;
};
export type Network = { chainId: string; seats: Seat[]; signers: string[]; reserve: string; bond: string; letInAmount: string };
export type Happened = { hash: string; height: number; does: string[]; rides?: Ride[]; failed?: boolean };

/** What the next board has to do. "round" counts on the widest board, where the generations come on top of the world's; it is 0 before. */
export type Growth = { side: number; target: number; round: number; fee: string; maxFee: string };
export type Match = {
	player: string;
	color: number;
	guess: string;
	pip_guess: string;
	lived?: boolean;
	points?: number;
	pip_points?: number;
	winner?: string;
};
/** What a world of one's own does for payments (docs/PAYMENTS-IN-WORLDS.md). */
export type Carries = {
	carried: number;
	/** Checked generations that have carried nothing yet. */
	room: number;
	/** Its life has settled, and it carries nothing until it grows. */
	rests: boolean;
	waiting: number;
	mostWaiting: number;
	/** What the owner gets for those that wait. */
	worth: string;
	/** The owner's part of the next fee, in percent. */
	share: number;
	earned: string;
	automatic: boolean;
	deposit: string;
	/** What growing costs now, and how much of it Pip's purse gives. */
	cost?: string;
	helps?: string;
	/** Why it does not grow by itself now. */
	holds?: string;
};
/** All payments of the chain. A chain that began before they travelled in worlds has none of this. */
export type Mail = {
	carried: number;
	common: number;
	waiting: number;
	purse: string;
	groups: { upTo?: string; side: number; fee: string }[];
	validators: number;
	pip: number;
	steps: { from: number; share: number }[];
	waitDays: number;
};
/** How one payment travelled. "waits" means that its fee does: the coins arrive at once. */
export type Ride = { world?: string; how: 'carried' | 'common' | 'waits' };
export type World = {
	id: string;
	owner: string;
	side: number;
	revision: number;
	generations: number;
	players: number;
	stake?: string;
	match?: Match;
	settled: boolean;
	next?: Growth;
	asked?: Growth;
	carries?: Carries;
};
export type OneWorld = World & { board: string; boards?: string[]; now?: string };
/** A world's whole life: every generation of its first game, then each time it grew (mining/film.go). */
export type Film = OneWorld & { boards: string[]; grown: { number: number; side: number; generations: number[]; boards: string[]; pip: string[]; solvers: string[]; own: boolean }[] | null };
export type Game = {
	chainId: string;
	height: number;
	mintFee: string;
	minStake: string;
	times: number;
	burned: string;
	worlds: World[];
	mail?: Mail;
	/** The big world (docs/REALM.md), if this chain has one. nextAge is in seconds, or 0 in the last age. */
	realm?: { age: string; nextAge: number };
	search?: { world: string; address: string; tries: number; seconds: number; found: boolean; nonce: number };
};

export type Card = { name: string; operator: string; signer: string; node: string; address?: string };
export type Node = {
	program: boolean;
	newer: boolean;
	chain: boolean;
	chainId?: string;
	card?: Card;
	nextCard?: Card;
	shared: boolean;
	openAt?: string;
	letIn: number;
	running: boolean;
	answers: boolean;
	height: number;
	blockTime?: string;
	catchingUp: boolean;
	power: number;
	connected: number;
	memoryMb?: number;
	freeGb?: number;
};
/** A finished block, seen from this computer (Block in node.rs). */
export type Block = { height: number; time: string; txs: number; signers: number; signed: boolean; ours: boolean };
/** The blocks this computer made, up to the height "to". */
export type Made = { to: number; more: boolean; blocks: { height: number; hash: string }[] };
export type Backup = { file: string; mb: number; made: number };

export type Intent = {
	do: string;
	to?: string;
	amount?: string;
	validator?: string;
	from?: string;
	id?: number;
	choice?: string;
	signer?: string;
	name?: string;
	keeps?: string;
	proposal?: { kind: string; title: string; summary: string; link?: string; action?: string; who?: string; amount?: string; fact?: Fact; verdict?: string };
	matter?: Matter;
	world?: string;
	small?: string;
	big?: string;
	color?: number;
	guess?: string;
	maxFee?: string;
	nonce?: number;
	file?: string;
};
export type Draft = { draft: number; does: string[]; warning: string; fee: string; chainId: string; from: string };
export type Landed = { height: number; hash: string; fee: string; world?: string; accepted?: boolean; paid?: string; rides?: Ride[] };

/** One thing the node can have done (Task in node.rs). */
export type Task =
	| { do: 'renew'; chain: string }
	| { do: 'prepare' | 'start' | 'stop' | 'backup' | 'aside' | 'remove' | 'close' | 'next_key' | 'swap_key' }
	| { do: 'install'; name: string; address: string }
	| { do: 'restore'; file: string }
	| { do: 'open'; address: string }
	| { do: 'card'; name: string; wallet: string; address: string }
	| { do: 'let_in'; card: string }
	| { do: 'accept'; invitation: string };

/** What a land is made from (src-tauri/src/land.rs). */
export type Recipe = { seed: string; side: number; kind: 'islands' | 'mainland' | 'highlands' };
export type Land = Recipe & { sea_level: number; tile_names: string[]; tiles: string; heights: string; life: string; start: [number, number]; islands: number };
