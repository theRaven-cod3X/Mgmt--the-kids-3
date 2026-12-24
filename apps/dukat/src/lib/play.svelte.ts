// What the player has done. It is kept on this computer, for whoever uses it, and is sent nowhere.
import { nodeBackups, nodeBlocks, wallet } from './api.ts';
import { app } from './app.svelte.ts';
import { WIDER } from './board.ts';
import { PUZZLES, today } from './puzzles.ts';
import { CHAPTERS, hearts, levelOf, LEVELS, news, offered, QUESTS, STAR_XP, xpOf, type Facts, type Quest } from './quests.ts';
import type { Backup, Block, Game } from './types.ts';
import { nothing } from './words.ts';

const KEEP = 'dukat-play';
/** Blocks shown in the cockpit. */
const SHOWN = 24;

type Kept = {
	/** Quests that are done, and when. */
	done: Record<string, number>;
	counts: Record<string, number>;
	/** Stars of each puzzle. */
	stars: Record<string, number>;
	/** The best result in the duel of a day. Only the newest day is kept. */
	duel: { day: string; best: number; won: boolean };
	/** The newest block whose maker was counted, on which chain. */
	seen: { chain: string; height: number };
	party: boolean;
};
export type Cheer = { id: number; quests: Quest[]; stars?: { name: string; n: number }; xp: number; level?: number };

class Play {
	kept = $state<Kept>({ done: {}, counts: {}, stars: {}, duel: { day: '', best: 0, won: false }, seen: { chain: '', height: 0 }, party: true });
	/** What waits to be told, oldest first. */
	cheers = $state<Cheer[]>([]);
	blocks = $state.raw<Block[]>([]);
	backups = $state.raw<Backup[] | null>(null);
	game = $state.raw<Game | null>(null);
	#next = 0;
	#asking = false;

	constructor() {
		try {
			const kept = JSON.parse(localStorage.getItem(KEEP) ?? '{}');
			this.kept = { ...this.kept, ...kept };
		} catch {
			// then it begins anew
		}
	}
	#keep() {
		localStorage.setItem(KEEP, JSON.stringify(this.kept));
	}

	stars = $derived(PUZZLES.reduce((n, p) => n + (this.kept.stars[p.id] ?? 0), 0));
	xp = $derived(xpOf(this.kept.done, this.stars));
	level = $derived(levelOf(this.xp));
	/** The next level, or null on the last one. */
	next = $derived(LEVELS[this.level + 1] ?? null);

	hearts = $derived.by(() => {
		const { node, here } = app;
		if (!node?.chain) return [];
		const newest = this.backups?.[0]?.made;
		return hearts({
			runs: node.running,
			signs: node.power > 0 && !here?.jailed,
			missed: here?.missed ?? 0,
			window: here?.window ?? 0,
			backupAgeDays: newest ? Math.max(0, Date.now() / 1000 - newest) / 86400 : null,
			shared: node.shared,
			freeGb: node.freeGb ?? 0,
			licenceDays: here && !here.revoked ? (here.until - app.now) / 86400 : 0
		});
	});

	facts = $derived.by((): Facts => {
		const { look, node, here, network, me } = app;
		const own = this.game?.worlds.filter((w) => w.settled && w.owner === me?.address) ?? [];
		return {
			wallet: Boolean(me),
			coins: Boolean(look?.balance) && !nothing(look?.balance),
			staked: Boolean(look?.staked) && !nothing(look?.staked),
			member: Boolean(look?.member),
			voted: Boolean(look?.proposals.some((p) => p.mine)) || Boolean(this.kept.counts.vote),
			answered: Boolean(look?.juries?.cases.some((c) => c.mine)) || Boolean(this.kept.counts.answer),
			proposed: Boolean(this.kept.counts.propose),
			worlds: own.length,
			side: Math.max(0, ...own.map((w) => w.side)),
			round: Math.max(0, ...own.map((w) => (w.revision ?? 0) - WIDER + 1)),
			mail: Boolean(this.game?.mail),
			carried: own.reduce((n, w) => n + (w.carries?.carried ?? 0), 0),
			wins: this.game?.worlds.filter((w) => w.match?.player === me?.address && w.match?.winner === 'player').length ?? 0,
			node: Boolean(node?.running && node.answers),
			signs: Boolean(node && node.power > 0),
			height: node?.height ?? 0,
			clean: Boolean(node && node.power > 0 && here && here.window > 0 && here.missed === 0 && node.height > here.window),
			company: network?.seats.filter((s) => s.power > 0).length ?? 0,
			hearts: this.hearts.filter((h) => h.full).length,
			stars: this.stars,
			allStars: PUZZLES.length * 3,
			counts: { ...this.kept.counts, backup: this.backups?.length ? 1 : (this.kept.counts.backup ?? 0) }
		};
	});

	/** Something was done in this app. */
	did(what: string, times = 1) {
		this.kept.counts[what] = (this.kept.counts[what] ?? 0) + times;
		this.look();
	}

	/** Looks for quests that are done now, and tells about them. */
	look(gain: Pick<Cheer, 'stars'> & { before?: number } = {}) {
		const before = gain.before ?? this.level;
		const found = news(this.kept.done, this.facts);
		for (const q of found) this.kept.done[q.id] = Date.now();
		this.#keep();
		if (!found.length && !gain.stars) return;
		const xp = found.reduce((n, q) => n + q.xp, 0) + (gain.stars?.n ?? 0) * STAR_XP;
		this.cheers.push({ id: this.#next++, quests: found, stars: gain.stars, xp, level: this.level > before ? this.level : undefined });
	}

	/** A puzzle was solved. Only more stars than before count. */
	solved(id: string, stars: number) {
		const more = stars - (this.kept.stars[id] ?? 0);
		if (more <= 0) return;
		const before = this.level;
		if (!this.kept.stars[id]) this.kept.counts.solved = (this.kept.counts.solved ?? 0) + 1;
		this.kept.stars[id] = stars;
		this.look({ before, stars: { name: PUZZLES.find((p) => p.id === id)?.name ?? id, n: more } });
	}
	/** The result of a duel. Each day counts once. */
	dueled(day: string, mine: number, his: number) {
		const d = this.kept.duel.day === day ? this.kept.duel : { day, best: 0, won: false };
		const wins = !d.won && mine > his;
		this.kept.duel = { day, best: Math.max(d.best, mine), won: d.won || wins };
		if (wins) this.did('duel');
		else this.#keep();
	}
	/** Today's duel, as far as it was played. */
	duel = $derived(this.kept.duel.day === today() ? this.kept.duel : null);

	party(on: boolean) {
		this.kept.party = on;
		this.#keep();
	}

	open = $derived(QUESTS.filter((q) => !(q.id in this.kept.done) && offered(q, this.facts)));
	/** The open quests of each chapter that has some. */
	chapters = $derived(CHAPTERS.map((c) => c.quests.filter((q) => !(q.id in this.kept.done) && offered(q, this.facts))).filter((c) => c.length));

	async readBackups() {
		this.backups = await nodeBackups().catch(() => this.backups);
	}
	async readGame() {
		const who = app.me?.address;
		if (!who || !app.look) return;
		const game = await wallet<Game>('game', { address: who }).catch(() => null);
		if (game && who === app.me?.address) this.game = game;
	}
	/** Fetches the blocks that are new, and counts the ones this computer made. */
	async readBlocks() {
		const node = app.node;
		if (!node?.answers || !node.chainId || this.#asking) return;
		this.#asking = true;
		try {
			const chain = node.chainId;
			if (this.kept.seen.chain !== chain) this.kept.seen = { chain, height: 0 };
			const last = this.blocks.at(-1)?.height ?? 0;
			const fresh = await nodeBlocks(last > node.height ? 0 : last);
			if (!fresh.length) return;
			const joined = fresh[0].height === last + 1;
			const first = !this.blocks.length;
			this.blocks = [...(joined ? this.blocks : []), ...fresh].slice(-SHOWN);
			// What was there before the cockpit opened was not watched.
			const made = !first && joined ? fresh.filter((b) => b.ours && b.height > this.kept.seen.height).length : 0;
			this.kept.seen.height = Math.max(this.kept.seen.height, fresh[fresh.length - 1].height);
			if (made) this.did('made', made);
		} catch {
			// the next look asks again
		} finally {
			this.#asking = false;
		}
	}
}

export const play = new Play();
