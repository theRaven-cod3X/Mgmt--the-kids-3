// The game around the app: quests, XP and levels. A quest is done when something really happened, on the chain, on this
// computer's node or on a board. XP is kept on this computer, is no coin, and never depends on how many coins are moved
// or on which way somebody votes. No quest asks for anything that could cost a stake or a chain.

import { t } from './tongue.ts';

/** What the app knows about the player. A count is of things done in this app, by the names below. */
export type Facts = {
	wallet: boolean;
	coins: boolean;
	staked: boolean;
	member: boolean;
	voted: boolean;
	answered: boolean;
	proposed: boolean;
	worlds: number;
	/** The side of the biggest world of one's own. */
	side: number;
	/** How far one's own worlds came from 512 by 512 on: 1 there, and one more for each later round or wider board. */
	round: number;
	/** This chain's worlds carry payments and grow without end. */
	mail: boolean;
	/** Finished games open planets of the big world on this chain. */
	planets: boolean;
	/** Planets that one's own worlds have opened. */
	opened: number;
	/** Payments that one's own worlds have carried. */
	carried: number;
	/** Rounds won with Pip against Beep in all worlds on the chain, and the most rounds, lanterns and stars of one world. */
	wins: number;
	won: number;
	lit: number;
	lights: number;
	node: boolean;
	signs: boolean;
	height: number;
	/** Nothing was missed in a whole window of blocks. */
	clean: boolean;
	/** Validators that sign on this chain, this one among them. */
	company: number;
	hearts: number;
	/** Kinds of fossils found in own blocks (fossils.ts). */
	kinds: number;
	/** Stars from the puzzles, all together. */
	stars: number;
	allStars: number;
	counts: Record<string, number>;
};

export type Quest = {
	id: string;
	name: string;
	/** What to do, in one sentence. */
	how: string;
	xp: number;
	/** The room where it happens. */
	at: string;
	/** Only a chain whose worlds carry payments can do it. */
	mail?: true;
	/** Only a chain with planets can do it. */
	planets?: true;
	/** How far it is, and how far it goes. Done when the first reaches the second. */
	far: (f: Facts) => [number, number];
};
export type Chapter = { name: string; says: string; quests: Quest[] };

const yes = (test: (f: Facts) => boolean) => (f: Facts): [number, number] => [test(f) ? 1 : 0, 1];
const did = (what: string, times = 1) => (f: Facts): [number, number] => [f.counts[what] ?? 0, times];

export const CHAPTERS: Chapter[] = [
	{
		name: 'First steps',
		says: 'Your purse, and what it can do.',
		quests: [
			{ id: 'wallet', name: 'A purse of your own', how: 'Make a wallet, or bring one back.', xp: 10, at: '/wallet', far: yes((f) => f.wallet) },
			{ id: 'coins', name: 'Something in it', how: 'Hold a few test coins.', xp: 10, at: '/wallet', far: yes((f) => f.coins || f.staked) },
			{ id: 'send', name: 'A gift', how: 'Send test coins to somebody.', xp: 15, at: '/wallet', far: did('send') },
			{ id: 'stake', name: 'Stand behind someone', how: 'Stake with a validator.', xp: 20, at: '/stake', far: yes((f) => f.staked) },
			{ id: 'collect', name: 'Pay day', how: 'Collect the rewards of your stake.', xp: 15, at: '/stake', far: did('collect') }
		]
	},
	{
		name: 'The Assembly',
		says: 'Every member has one vote, however many coins they hold.',
		quests: [
			{ id: 'member', name: 'One of us', how: 'Become a member. The Assembly decides about it.', xp: 20, at: '/assembly', far: yes((f) => f.member) },
			{ id: 'vote', name: 'Your word counts', how: 'Vote on a proposal. Yes, no and abstain are all worth the same here.', xp: 25, at: '/assembly', far: yes((f) => f.voted) },
			{ id: 'propose', name: 'An idea', how: 'Put a proposal before the Assembly.', xp: 25, at: '/assembly', far: yes((f) => f.proposed) },
			{ id: 'answer', name: 'On the jury', how: 'Answer a case when the lot falls on you.', xp: 30, at: '/juries', far: yes((f) => f.answered) }
		]
	},
	{
		name: 'Worlds',
		says: 'Boards that live on the chain and belong to you.',
		quests: [
			{ id: 'world', name: 'Let there be life', how: 'Play the lantern game and put your world on the chain. It is yours afterwards.', xp: 20, at: '/worlds', far: (f) => [f.worlds, 1] },
			{ id: 'win', name: 'Better than Beep', how: 'Win four of the six rounds in one world on the chain.', xp: 25, at: '/worlds', far: (f) => [f.won, 4] },
			{ id: 'three', name: 'A small sky', how: 'Own three worlds.', xp: 25, at: '/worlds', far: (f) => [f.worlds, 3] },
			{ id: 'grow', name: 'A row of lights', how: 'Light ten lanterns in one world on the chain.', xp: 30, at: '/worlds', far: (f) => [f.lit, 10] },
			{ id: 'planet', name: 'Ten stars', how: 'Win ten of the 18 stars in one world on the chain.', xp: 60, at: '/worlds', far: (f) => [f.lights, 10] },
			{ id: 'opened', name: 'A planet of its own', how: 'Let one of your worlds open its planet in the big world.', xp: 70, at: '/worlds?view=mine', planets: true, far: (f) => [f.opened, 1] },
			{ id: 'widest', name: 'As wide as it gets', how: 'Get one of your worlds to 512 × 512.', xp: 70, at: '/worlds?view=mine', mail: true, far: yes((f) => f.side >= 512) },
			{ id: 'forever', name: 'And on, and on', how: 'Get one of your worlds to 1,024 × 1,024.', xp: 80, at: '/worlds?view=mine', mail: true, far: (f) => [Math.max(0, f.round), 2] },
			{ id: 'solve', name: 'The finder', how: 'Find a bigger board for a world and hand it in.', xp: 40, at: '/worlds?view=growing', far: did('solve') }
		]
	},
	{
		name: 'The post',
		says: 'Every payment travels in a world and uses up one generation that all validators have checked.',
		quests: [
			{ id: 'carried', name: 'The first letter', how: 'One of your worlds carries a payment.', xp: 20, at: '/worlds?view=mine', mail: true, far: (f) => [f.carried, 1] },
			{ id: 'earned', name: 'Postage paid', how: 'Collect what a world has earned.', xp: 20, at: '/worlds?view=mine', mail: true, far: did('earned') },
			{ id: 'round', name: 'A busy round', how: 'Your worlds carry 24 payments.', xp: 30, at: '/worlds?view=payments', mail: true, far: (f) => [f.carried, 24] }
		]
	},
	{
		name: 'The six boards',
		says: 'Six boards, each twice as wide. In every round you and Pip play against Beep.',
		quests: [
			{ id: 'withpip', name: 'Side by side', how: 'Win a round together with Pip.', xp: 15, at: '/life?play=grow', far: did('round_pip') },
			{ id: 'withworld', name: 'You and the world', how: 'Win a round on the biggest board.', xp: 20, at: '/life?play=grow', far: did('round_last') },
			{ id: 'withbeep', name: 'Beep beaten', how: 'Win three rounds against Beep.', xp: 20, at: '/life?play=grow', far: did('round_beep', 3) },
			{ id: 'sixth', name: 'From seed to planet', how: 'Play all six rounds of a game.', xp: 30, at: '/life?play=grow', far: did('planet_round') },
			{ id: 'allsix', name: 'Six out of six', how: 'Win every round of one game.', xp: 60, at: '/life?play=grow', far: did('clean_game') }
		]
	},
	{
		name: 'The validator',
		says: 'Your computer helps to write the chain.',
		quests: [
			{ id: 'exam', name: 'The validator’s exam', how: 'Answer all five questions under “How it works”.', xp: 30, at: '/node?view=learn', far: did('exam') },
			{ id: 'node', name: 'Switched on', how: 'Run a node on this computer.', xp: 20, at: '/node', far: yes((f) => f.node) },
			{ id: 'signs', name: 'My name under it', how: 'Sign blocks as a validator.', xp: 40, at: '/node', far: yes((f) => f.signs) },
			{ id: 'made', name: 'This one is mine', how: 'Watch your validator make ten blocks in the cockpit.', xp: 20, at: '/node?view=cockpit', far: did('made', 10) },
			{ id: 'backup', name: 'Safe is safe', how: 'Write a backup.', xp: 20, at: '/node', far: did('backup') },
			{ id: 'hearts', name: 'Five hearts', how: 'Have all five hearts of your validator at once.', xp: 25, at: '/node?view=cockpit', far: (f) => [f.hearts, 5] },
			{ id: 'thousand', name: 'A thousand blocks', how: 'Sign on a chain that has 1,000 blocks.', xp: 20, at: '/node', far: (f) => [f.signs ? f.height : 0, 1000] },
			{ id: 'clean', name: 'Never away', how: 'Miss nothing in a whole window of blocks.', xp: 50, at: '/node', far: yes((f) => f.clean) },
			{ id: 'fossil', name: 'Stone by stone', how: 'Find five kinds of fossils in the blocks you make.', xp: 20, at: '/museum', far: (f) => [f.kinds, 5] },
			{ id: 'company', name: 'Not alone', how: 'Sign together with a second validator.', xp: 50, at: '/network', far: (f) => [f.signs ? f.company : 0, 2] },
			{ id: 'four', name: 'One may sleep', how: 'Be one of four validators. Then the chain goes on without one.', xp: 80, at: '/network', far: (f) => [f.signs ? f.company : 0, 4] }
		]
	},
	{
		name: 'The laboratory',
		says: 'The Game of Life, with nothing at stake.',
		quests: [
			{ id: 'hundred', name: 'Watch it live', how: 'Let a board run for 100 generations.', xp: 10, at: '/life?play=free', far: did('hundred') },
			{ id: 'gun', name: 'Fire!', how: 'Put a glider gun on the board and run it.', xp: 15, at: '/life?play=free', far: did('gun') },
			{ id: 'solved', name: 'Puzzle head', how: 'Get a star in three puzzles.', xp: 20, at: '/life?play=puzzles', far: did('solved', 3) },
			{ id: 'stars', name: 'Every star there is', how: 'Get three stars in every puzzle.', xp: 60, at: '/life?play=puzzles', far: (f) => [f.stars, f.allStars] },
			{ id: 'duel', name: 'Duel at noon', how: 'Beat Pip in the duel of the day.', xp: 25, at: '/life?play=duel', far: did('duel') },
			{ id: 'duels', name: 'Seven duels', how: 'Beat Pip on seven different days, whenever you like.', xp: 50, at: '/life?play=duel', far: did('duel', 7) },
			{ id: 'land', name: 'Land in sight', how: 'Save a land for Godot.', xp: 15, at: '/land', far: did('land') },
			{ id: 'homeland', name: 'From chain to coast', how: 'Make a land from a world of the chain.', xp: 20, at: '/worlds?view=mine', far: did('homeland') }
		]
	}
];
export const QUESTS = CHAPTERS.flatMap((c) => c.quests);
/** Each star of a puzzle. */
export const STAR_XP = 5;

/** The levels are creatures of the Game of Life, from the simplest to the one that never ends. */
export type Level = { name: string; from: number; says: string; rows: string[]; side: number; every: number };
export const LEVELS: Level[] = [
	{ name: 'Block', from: 0, says: 'It stands still, and it is hard to break.', rows: ['##', '##'], side: 6, every: 1 },
	{ name: 'Blinker', from: 30, says: 'It moves for the first time.', rows: ['###'], side: 7, every: 2 },
	{ name: 'Toad', from: 80, says: 'It breathes in and out.', rows: ['.###', '###.'], side: 8, every: 2 },
	{ name: 'Beacon', from: 150, says: 'It gives light to others.', rows: ['##..', '##..', '..##', '..##'], side: 8, every: 2 },
	{ name: 'Glider', from: 230, says: 'It leaves home.', rows: ['.#.', '..#', '###'], side: 8, every: 32 },
	{ name: 'Spaceship', from: 330, says: 'It flies straight ahead.', rows: ['.#..#', '#....', '#...#', '####.'], side: 10, every: 20 },
	{ name: 'Pulsar', from: 450, says: 'It beats like a star.', rows: ['..###...###..', '.............', '#....#.#....#', '#....#.#....#', '#....#.#....#', '..###...###..', '.............', '..###...###..', '#....#.#....#', '#....#.#....#', '#....#.#....#', '.............', '..###...###..'], side: 17, every: 3 },
	{ name: 'Big spaceship', from: 560, says: 'Nothing holds it up.', rows: ['...##..', '.#....#', '#......', '#.....#', '######.'], side: 12, every: 24 },
	{ name: 'Pentadecathlon', from: 690, says: 'Fifteen steps, and it begins again.', rows: ['..#....#..', '##.####.##', '..#....#..'], side: 18, every: 15 },
	{ name: 'Glider gun', from: 820, says: 'It makes new life for ever.', rows: ['........................#...........', '......................#.#...........', '............##......##............##', '...........#...#....##............##', '##........#.....#...##..............', '##........#...#.##....#.#...........', '..........#.....#.......#...........', '...........#...#....................', '............##......................'], side: 38, every: 30 },
	{ name: 'Galaxy', from: 950, says: 'It turns, and never comes to rest.', rows: ['######.##', '######.##', '.......##', '##.....##', '##.....##', '##.....##', '##.......', '##.######', '##.######'], side: 17, every: 8 }
];
export const levelOf = (xp: number) => LEVELS.findLastIndex((l) => xp >= l.from);

export const offered = (q: Quest, f: Facts) => (!q.mail || f.mail) && (!q.planets || f.planets);
export const isDone = (q: Quest, f: Facts) => {
	const [now, all] = q.far(f);
	return now >= all;
};
/** Quests that are done now and were not known to be. */
export const news = (known: Record<string, unknown>, f: Facts) => QUESTS.filter((q) => !(q.id in known) && isDone(q, f));
export const xpOf = (known: Record<string, unknown>, stars: number) => QUESTS.reduce((sum, q) => sum + (q.id in known ? q.xp : 0), 0) + stars * STAR_XP;

/** The hearts of a validator: five things that keep it well. */
export type Care = { runs: boolean; signs: boolean; missed: number; window: number; backupAgeDays: number | null; shared: boolean; freeGb: number; licenceDays: number };
export type Heart = { id: string; name: string; full: boolean; says: string };
export function hearts(c: Care): Heart[] {
	const share = c.window ? c.missed / c.window : 0;
	return [
		{ id: 'awake', name: t('Awake'), full: c.runs && c.signs, says: !c.runs ? t('The node stands still. Start it.') : c.signs ? t('It runs and signs.') : t('It runs, and signs nothing.') },
		{ id: 'steady', name: t('Steady'), full: c.signs && share <= 0.01, says: !c.signs ? t('It signs nothing now.') : c.missed ? t('It missed {0} of the last {1} blocks. One in a hundred is fine.', c.missed, c.window) : t('It missed no block that counts.') },
		{
			id: 'safe',
			name: t('Backed up'),
			// Of a chain others share a backup cannot be put back, so its age says nothing there.
			full: c.shared || (c.backupAgeDays !== null && c.backupAgeDays <= 7),
			says: c.shared ? t('Other computers have the whole chain too.') : c.backupAgeDays === null ? t('There is no backup yet.') : c.backupAgeDays <= 7 ? t('There is a backup from this week.') : t('The last backup is {0} days old.', Math.floor(c.backupAgeDays))
		},
		{ id: 'room', name: t('Room to grow'), full: c.freeGb >= 20, says: t('{0} GB are free. A chain wants 20.', c.freeGb) },
		{ id: 'licence', name: t('Licensed'), full: c.licenceDays >= 90, says: c.licenceDays > 0 ? t('The licence lasts {0} more days.', Math.floor(c.licenceDays)) + (c.licenceDays < 90 ? ' ' + t('Ask the Assembly for a new one.') : '') : t('There is no valid licence.') }
	];
}
