// What dukat-wallet answers (tools/dukat-chain/cmd/dukat-wallet: intent.go, jury.go, game.go, desktop.go) and what the
// Rust side says about the node (src-tauri/src/node.rs).

export type Purse = { name: string; address: string; cosmos: string };
export type Purses = { wallets: Purse[]; open: boolean; hasPassphrase: boolean; /** They have the lock from before lock.json (tools/dukat-chain/cmd/dukat-wallet/lock.go). */ oldLock?: boolean };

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
	/** Of a recall: sealed ballots in, opened ones, and until when they are opened. */
	secret?: { sealed: number; opened: number; until: number };
	/** The first wording, when the proposer took a senator's. */
	original?: { title: string; summary: string };
	/** This wallet handed in a sealed ballot. */
	handed?: boolean;
	/** This computer opened it, without a name. */
	shown?: boolean;
	/** A jury found that this new code cannot wait: one vote of seven days, still by two thirds. */
	urgent?: boolean;
};
/** What a node found when it carried a proposal out on a copy of the chain. `says` is one change in words, and `needs` is the vote a draft takes. */
export type Tried = { height: number; works: boolean; why?: string; wait: number; changes: { what: string; before: string; after: string; says: string }[]; needs?: 'ordinary' | 'charter' | 'recall'; needsWhy?: string };
export type Fact = { world: string; kind: string; value: string };
export type Matter = {
	fact?: Fact;
	review?: { proposal: number; reason: string };
	double?: { keep: string; extra: string[] };
	panel?: { proposal: number };
	grant?: { grant: number; reason?: string };
	honour?: { to: string; honour: string; fact: string };
	mosaic?: { term: number; entry: number };
	urgent?: { proposal: number; reason: string };
};
export type Case = {
	id: number;
	matter: Matter;
	round_at: number;
	closes: number | null;
	/** A jury seals its answers until then, or until all are in, and then opens them. A panel seals nothing. */
	seal_until?: number;
	sealed?: number;
	/** Too few of the first jury answered, and this is the second. */
	redrawn?: boolean;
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
	/** This wallet's sealed answer is in, and not open yet. */
	handed?: boolean;
	advice?: string[];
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
	/** An opened ballot says nobody’s name. */
	nameless?: boolean;
	votes: boolean;
	/** The game's server gave notice: the membership ends then, unless the member says that they stay. */
	endsFrom?: number;
	/** The rules in force, on a chain where a member can leave. */
	rules?: unknown;
	founder: boolean;
	founding: boolean;
	daySeconds: number;
	members: number;
	treasury: string;
	validators: Validator[];
	proposals: Proposal[];
	/** "pay" is what a juror who answers gets for a case, and "owed" waits for this wallet. Older chains have neither. */
	juries?: { seats: number; days: number; kinds: string[]; cases: Case[]; pay?: string; owed?: string; short?: boolean };
	senate?: Senate;
	civic?: Civic;
	/** The Senate sleeps, because the Assembly has not decided for long. */
	asleep?: boolean;
	sleepsFrom?: number;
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
/** "play" is how long the chain plays the whole board once it is found, or 0 up to 512 by 512. */
/** "drawing" is what the owner drew on the next board (hand.js on the wallet's page). */
export type Growth = { drawing?: string; side: number; target: number; round: number; play?: number; fee: string; maxFee: string };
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
/** What a lantern game came to (cmd/dukat-wallet/game.go). "number" is what the code of its world stands for. */
export type Lanterns = { player: string; number: number; color: number; rounds: { yours: number; pips: number; beeps: number; won: boolean; lit: number }[]; won: number; lit: number; stars: number; land: number };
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
	/** How far its board went on after those. */
	walked?: number;
	players: number;
	stake?: string;
	match?: Match;
	/** The game it began with. */
	lanterns?: Lanterns;
	settled: boolean;
	/** The lanterns of its board, from 512 by 512 on. They are played before it can grow. "board" counts from 0. */
	waits?: { board: number; cost: string; aside: string };
	/** How often it grew without getting wider, on 512 by 512. */
	rounds?: number;
	/** The board that the chain plays now. */
	playing?: { side: number; done: number; of: number };
	next?: Growth;
	asked?: Growth;
	carries?: Carries;
	/** It can open a planet of the big world (docs/REALM.md), its owner asks for one, or it has opened one. */
	opens?: boolean;
	sought?: { name: string; fee: string; mine: boolean };
	planet?: { id: number; name: string };
	/** Where an own world lies among the others, once the chain has given it its place. */
	map?: { here: { e: number; s: number }; spots: { planet: number; e: number; s: number; kind: 'common' | 'player'; seed: string; name: string; block?: number }[] };
};
export type OneWorld = World & { board: string; boards?: string[]; now?: string; /** A wider board as 512 by 512 points: how much lives there, 0 to 255. */ points?: string; /** The same for Pip's squares and for Beep's, how many each side holds, and the corner where the next drawing begins. */ pips?: string; beeps?: string; held?: number[]; corner?: string; /** Where life has been in its lantern game (lantern-land.js). */ land?: string; /** Whose life lit each lantern of its last board. */ lamps?: string };
/** A world's whole life: every generation of a match, or the six boards of a lantern game, then each time it grew (mining/film.go). */
export type Film = OneWorld & { grown: { number: number; side: number; generations: number[]; boards: string[]; pip: string[]; solvers: string[]; own: boolean }[] | null };
/** An open lantern game, as the chain has it. */
export type Begun = import('../../../../tools/dukat-chain/cmd/dukat-wallet/page/lantern-again.js').Begun;
export type Game = {
	/** How many squares a player may draw on the next board at each growth, on a chain where Pip draws on the next board only. */
	hand?: number;
	/** The world that the chain chose for this wallet's next lantern game, until that game is over. */
	begun?: Begun;
	/** What the boards of a lantern game cost, and what is set aside for them and the fees. */
	lanternCost: string;
	lanternAside: string;
	chainId: string;
	height: number;
	mintFee: string;
	minStake: string;
	/** Stakes of this wallet that left a world and have not arrived yet. */
	leaving?: { amount: string; until: number }[];
	times: number;
	burned: string;
	worlds: World[];
	mail?: Mail;
	/** The big world (docs/REALM.md), if this chain has one. nextAge is in seconds, or 0 in the last age. */
	/** The big world. `waits` is the wallet whose first six boards make its land, as long as it has none. */
	realm?: { age: string; nextAge: number; waits?: string; /** What Beep did to the first planet today, by number (tools/dukat-chain/realm/event.go). */ beep?: number };
	search?: { world: string; address: string; tries: number; usual?: number; seconds: number; found: boolean; nonce: number; planet?: boolean };
	/** What opening a planet costs: the fee for whoever finds it, and that for the first land. Empty on a chain without planets. */
	planetFee?: string;
	landFee?: string;
};

export type Card = { name: string; operator: string; signer: string; node: string; address?: string };
export type Node = {
	program: boolean;
	newer: boolean;
	/** The version the members decided on. "waits": the chain stands still for it. "here": this app brings it. */
	next?: { name: string; height: number; waits: boolean; here: boolean };
	/** A newer version in this app that the chain could go on with, by its name and its program's SHA-256. */
	offer?: { name: string; program: string };
	chain: boolean;
	chainId?: string;
	card?: Card;
	nextCard?: Card;
	shared: boolean;
	openAt?: string;
	letIn: number;
	running: boolean;
	/** Seconds since 1970, when the service last started. */
	since?: number;
	answers: boolean;
	height: number;
	blockTime?: string;
	catchingUp: boolean;
	power: number;
	connected: number;
	memoryMb?: number;
	freeGb?: number;
	machines: Machine[];
	miners: Miner[];
};
/** A validator in a container of this computer (Machine in node.rs). */
export type Machine = { name: string; title: string; operator: string; running: boolean; failing: boolean; answers: boolean; height: number; catchingUp: boolean; power: number; memoryMb?: number };
/** A machine that only mines (Miner in node.rs). `stand` is what it wrote down last, and `silent` says that it was long ago. */
export type Miner = { name: string; running: boolean; failing: boolean; silent: boolean; stand?: Mining };
/** A finished block, seen from this computer (Block in node.rs). */
export type Block = { height: number; time: string; txs: number; hash: string; signers: number; signed: boolean; ours: boolean };
/** The block that is being made now (Making in node.rs): 0 collects, 1 is proposed, 2 is signed.
 * It has a seed from the moment it is proposed, at "start". "sealed" is the finished block just before it. */
export type Making = { height: number; step: 0 | 1 | 2; ours: boolean; waiting: number; seed: string | null; start: string; sealed: { height: number; hash: string; ours: boolean } | null };
/** The blocks this computer made, up to the height "to". */
export type Made = { to: number; more: boolean; blocks: { height: number; hash: string }[] };
export type Backup = { file: string; mb: number; made: number };

export type Drafted = { kind: string; title: string; summary: string; link?: string; action?: string; who?: string; amount?: string; fact?: Fact; verdict?: string; seat?: number; days?: number; grants?: { to: string; amount: string; purpose: string }[]; text?: string };
/** What the mining by itself is at (mine.go). `address` is missing until the first switch makes its wallet. */
export type Mining = {
	address?: string;
	balance?: string;
	stake: string;
	on: boolean;
	half: boolean;
	others: boolean;
	home?: string;
	found: number;
	paid: string;
	/** Stakes that left a world and have not arrived yet. */
	leaving?: { amount: string; until: number }[];
	state: 'off' | 'battery' | 'yours' | 'coins' | 'nothing' | 'looking' | 'handing' | 'trouble';
	trouble?: string;
	world?: string;
	tries?: number;
	seconds?: number;
};

export type Intent = {
	do: string;
	each?: string[];
	to?: string;
	amount?: string;
	validator?: string;
	from?: string;
	id?: number;
	choice?: string;
	signer?: string;
	name?: string;
	keeps?: string;
	proposal?: Drafted;
	matter?: Matter;
	world?: string;
	small?: string;
	big?: string;
	color?: number;
	guess?: string;
	maxFee?: string;
	drawing?: string;
	nonce?: number;
	file?: string;
	// the Senate and the common life
	seat?: number;
	text?: string;
	link?: string;
	ballot?: string;
	stage?: number;
	honour?: string;
	fact?: string;
	entries?: number[];
	/** What this validator's computer does for Pip. None ends the offer. */
	jobs?: string[];
	/** played: what the game in this window wrote (ui/Game.svelte). dukat-wallet reads it and says what it is. */
	body?: string;
};
/** `nameless`: an opened ballot, which nobody signs. */
export type Draft = { free?: boolean; nameless?: boolean; draft: number; does: string[]; warning: string; fee: string; chainId: string; from: string };
export type Landed = { height: number; hash: string; fee: string; world?: string; accepted?: boolean; paid?: string; planet?: number; rides?: Ride[] };

/** The practice members (src-tauri/src/practice.rs). */
export type Crowd = { members: { name: string; character: string; address: string }[]; at_work: boolean; said: string[] };

/** The page for the phone (src-tauri/src/phone.rs). A code lets one phone in and is gone then. */
export type PhonePage = { open: boolean; url: string; code: string | null; until: number; came: number };

/** One thing the node can have done (Task in node.rs). */
export type Task =
	| { do: 'renew'; chain: string }
	| { do: 'machine_start' | 'machine_stop' | 'miner_start' | 'miner_stop' | 'miner_back'; name: string }
	| { do: 'prepare' | 'upgrade' | 'keep_version' | 'start' | 'stop' | 'backup' | 'aside' | 'remove' | 'close' | 'next_key' | 'swap_key' }
	| { do: 'install'; name: string; address: string; members: string[] }
	| { do: 'restore'; file: string }
	| { do: 'open'; address: string }
	| { do: 'card'; name: string; wallet: string; address: string }
	| { do: 'let_in'; card: string }
	| { do: 'accept' };

/** What a land is made from (src-tauri/src/land.rs). */
export type Recipe = { seed: string; side: number; kind: 'islands' | 'mainland' | 'highlands' };
/** A piece of a planet as it stands on the map. */
export type Piece = { seed: string; x: number; y: number; step: number; tiles: number[]; heights: number[] };
export type Land = Recipe & { sea_level: number; tile_names: string[]; tiles: string; heights: string; life: string; start: [number, number]; islands: number };

// ---------- the Senate (senate.go) ----------
export type Holder = { addr: string; name: string; from: number; left: number | null };
export type SenateSeat = { seat: number; name: string; holder: Holder | null };
export type Candidate = {
	number: number;
	addr: string;
	seat: number;
	name: string;
	statement: string;
	link: string | null;
	endorsements: number;
	needed: number;
	stood_down: boolean;
	approvals: number;
	runoff_votes: number;
	backed: boolean;
};
export type SeatResult = { seat: number; ballots: number; runoff_ballots: number; runoff: number[] | null; state: 'open' | 'tie' | 'empty' | 'won'; won?: number };
export type Election = {
	id: number;
	occasion: string;
	term: number;
	seats: number[];
	opens: number;
	closes: number;
	votes_end: number;
	opened_by: number;
	runoff_ends: number;
	runoff_opened_by: number;
	takes_seat: number;
	candidates: Candidate[];
	results: SeatResult[];
	sealed: [number, number];
	opened: [number, number];
	lots: { stage: number; round_at: number; drawn: boolean }[];
	state: 'soon' | 'nominations' | 'voting' | 'opening' | 'ready' | 'counted';
	vote?: 1 | 2;
	may: boolean;
	handed: boolean;
	shown: boolean;
	kept?: string;
};
export type Stance = 'for' | 'against' | 'amended' | 'interest';
export type Opinion = {
	opinion: Stance | null;
	positions: { by: string; seat: number | null; stance: Stance; reasons: string; at: number }[];
	suggestions: { by: string; seat: number | null; title: string; summary: string; link: string | null; reasons: string; taken: boolean }[];
};
export type Petition = { id: number; by: string; text: string; link: string | null; at: number; due: number; answer: { by: string; seat: number | null; text: string; at: number } | null };
export type Paper = { id: number; paper: 'agenda' | 'report'; term: number; by: string; seat: number | null; text: string; link: string | null; at: number };
export type Senate = {
	founder: string;
	founding: boolean;
	term: number;
	term_starts: number;
	term_ends: number;
	seated: number;
	seats: SenateSeat[];
	elections: Election[];
	opinions: Record<string, Opinion>;
	petitions: Petition[];
	papers: Paper[];
	pause: { paused: boolean; until: number; reason: string; ratified: boolean; next_from: number; asked: number[]; asked_reason: string; needed: number };
	/** The seat this wallet holds, the one it won, and whether it speaks for the Senate. */
	seat: number | null;
	next: number | null;
	steers: boolean;
};

// ---------- the common life (senate.go) ----------
export type Honour = { to: string; honour: string; fact: string; at: number; ended: string | null; name: string; for: string };
export type Grant = {
	id: number;
	seat: number;
	to: string;
	amount: string;
	purpose: string;
	granted: number;
	due: number;
	link: string | null;
	objections_until: number | null;
	stage: string;
};
export type Games = {
	term: number;
	opens: number;
	closes: number;
	on: boolean;
	long_life: { by: string; world: string; generations: number; cells: number; at: number }[];
	shared_world: { world: string; members: string[]; generations: number; last: number }[];
	mosaics: { id: number; by: string; title: string; squares: string; approvals: number; struck: boolean }[];
	best_mosaic: number | null;
	tie: number[] | null;
	approved: number[] | null;
};
export type Civic = {
	rules: { fields_share: string; max_grant_share: string; games_days: number };
	games: Games[];
	grants: Grant[];
	honours: Honour[];
	earned: Honour[];
	watching: boolean;
	may_watch: boolean;
};

/** What the desktop is told about. The words are in src-tauri/src/program.rs. */
/** The jobs for Pip (work.go). "pip" says why there is nothing to report from this computer now, and "before"
 * what this wallet's validator still lacks until it is paid: "world", "board" or both. */
export type Jobs = { pool: string; pip?: string; before?: string[]; /** The app does them by itself on this computer, and what is in its way. */ self?: boolean; snag?: string; mine?: { jobs: string[]; duty: string; reported: boolean; earned: string } };
/** The planet that all validators grow (planet.go). Number 0: this chain has none yet. */
export type Planet = {
	number: number;
	generation: number;
	side: number;
	left: number;
	readyAt: number;
	race?: { side: number; target: number; until: number; won: boolean };
	grounds: { side: number; name?: string; paid?: string }[];
	/** x and y are the squares of its top left corner. */
	planted: { world: string; owner: string; x: number; y: number; side: number; generation: number }[];
	/** Validators that handed in false drawings, on all planets. */
	faults: { name: string; mine: boolean; count: number; planet: number; burned?: string; topUpBy?: number }[];
};
export type Alarm = 'asleep' | 'waits' | 'jailed' | 'late';

/** The world of the day (tools/dukat-chain/cmd/dukat-wallet/today.go). "alive" counts the red, green and blue squares. */
export type Day = { number: number; first: number; newest: number; side: number; generation: number; generations: number; settled: number; alive: number[]; board: string; film?: string[] };
