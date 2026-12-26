// What the player has done. It is kept on this computer, for whoever uses it, and is sent nowhere.
import { nodeBackups, nodeBlocks, nodeMade, nodeMaking, wallet } from './api.ts';
import { app } from './app.svelte.ts';
import { coins, GONE, gone, news as since, type News, type Visit } from './away.ts';
import { WIDER } from './board.ts';
import { dig, newest, SPECIES, type Now } from './fossils.ts';
import { PUZZLES, today } from './puzzles.ts';
import { CHAPTERS, hearts, levelOf, LEVELS, news, offered, QUESTS, STAR_XP, xpOf, type Facts, type Quest } from './quests.ts';
import { STORY, type Chapter } from './story.ts';
import type { Backup, Block, Game, Making } from './types.ts';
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
	/** Pip speaks. */
	guide: boolean;
	/** The looks follow the seasons. */
	seasons: boolean;
	/** The pictures above the pages move. */
	moving: boolean;
	/** The desktop is told when the validator needs somebody. */
	alarms: boolean;
	/** The fossils found so far: how many of each kind, and the first block that had one. */
	fossils: Record<string, { n: number; height: number; chain: string; hash: string; at: number }>;
	/** The newest block that was dug through, on which chain, and how many there were. */
	dug: { chain: string; height: number; n: number };
	/** Chapters of the keeper's story that are open, and since when. */
	story: Record<string, number>;
	/** The last look before the app was closed. */
	visit: Visit | null;
};
/** What the app tells somebody who was away. */
export type Away = { gone: string; news: News[] };
export type Cheer = { id: number; quests: Quest[]; stars?: { name: string; n: number }; xp: number; level?: number; chapters?: Chapter[]; fossil?: string };

class Play {
	kept = $state<Kept>({ done: {}, counts: {}, stars: {}, duel: { day: '', best: 0, won: false }, seen: { chain: '', height: 0 }, party: true, guide: true, seasons: true, moving: true, alarms: true, fossils: {}, dug: { chain: '', height: 0, n: 0 }, story: {}, visit: null });
	/** What waits to be told, oldest first. */
	cheers = $state<Cheer[]>([]);
	blocks = $state.raw<Block[]>([]);
	backups = $state.raw<Backup[] | null>(null);
	game = $state.raw<Game | null>(null);
	/** The block in the making. */
	making = $state.raw<Making | null>(null);
	/** The block that grows on the screen. */
	now = $state.raw<Now | null>(null);
	away = $state.raw<Away | null>(null);
	#next = 0;
	#digging = false;
	#greeted = false;
	#asking = false;

	constructor() {
		try {
			// "stones" and "show" are of an older version.
			const { stones: _, show: __, ...kept } = JSON.parse(localStorage.getItem(KEEP) ?? '{}');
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
		const games = (this.game?.worlds ?? []).flatMap((w) => (w.lanterns && w.lanterns.player === me?.address ? [w.lanterns] : []));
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
			round: Math.max(0, ...own.filter((w) => w.side >= 512).map((w) => (w.rounds ?? 0) + 1 + Math.log2(w.side / 512))),
			mail: Boolean(this.game?.mail),
			planets: Boolean(this.game?.planetFee),
			opened: own.filter((w) => w.planet).length,
			carried: own.reduce((n, w) => n + (w.carries?.carried ?? 0), 0),
			wins: games.reduce((n, g) => n + g.won, 0),
			won: Math.max(0, ...games.map((g) => g.won)),
			lit: Math.max(0, ...games.map((g) => g.lit)),
			lights: Math.max(0, ...games.map((g) => g.stars)),
			node: Boolean(node?.running && node.answers),
			signs: Boolean(node && node.power > 0),
			height: node?.height ?? 0,
			clean: Boolean(node && node.power > 0 && here && here.window > 0 && here.missed === 0 && node.height > here.window),
			company: network?.seats.filter((s) => s.power > 0).length ?? 0,
			hearts: this.hearts.filter((h) => h.full).length,
			kinds: Object.keys(this.kept.fossils).length,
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
		const pages = STORY.filter((c) => !(c.id in this.kept.story) && c.is(this.facts));
		for (const c of pages) this.kept.story[c.id] = Date.now();
		if (pages.length) this.cheers.push({ id: this.#next++, quests: [], xp: 0, chapters: pages });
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

	/** Turns something on or off. */
	set(what: 'party' | 'guide' | 'seasons' | 'moving' | 'alarms', on: boolean) {
		this.kept[what] = on;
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

	/** Grows the fingerprint of every block this computer made since the last time, a few at a time so the window stays quick. */
	async digUp() {
		const node = app.node;
		if (!node?.answers || !node.chainId || !node.height || this.#digging) return;
		this.#digging = true;
		try {
			const chain = node.chainId;
			if (this.kept.dug.chain !== chain) {
				this.kept.dug = { chain, height: 0, n: this.kept.dug.n };
			}
			const before = this.kept.dug.height;
			const made = await nodeMade(before);
			const known = Object.keys(this.kept.fossils).length;
			const fresh: string[] = [];
			const began = Date.now();
			for (const b of made.blocks) {
				for (const [id, n] of Object.entries(dig(b.hash)?.finds ?? {})) {
					const old = this.kept.fossils[id];
					if (!old) fresh.push(id);
					this.kept.fossils[id] = old ? { ...old, n: old.n + n } : { n, height: b.height, chain, hash: b.hash, at: Date.now() };
				}
				this.kept.dug.n++;
				this.kept.dug.height = b.height;
				// Many blocks take a while, and who comes back should not wait for all of them.
				if (Date.now() - began > 2000) this.#greet(made.blocks.length, made.more, fresh);
				await new Promise((go) => setTimeout(go, 8));
			}
			this.kept.dug.height = made.to;
			this.#keep();
			this.#greet(made.blocks.length, made.more, fresh);
			// The first ones come all at once, and a cheer for each would be too much.
			if (known) for (const id of fresh) this.cheers.push({ id: this.#next++, quests: [], xp: 0, fossil: id });
			if (fresh.length) this.look();
		} catch {
			// the next block asks again
		} finally {
			this.#digging = false;
		}
	}

	/** Seconds from one block to the next, on average over the blocks that are shown. */
	usual = $derived(this.blocks.length > 2 ? Math.max(1, (Date.parse(this.blocks[this.blocks.length - 1].time) - Date.parse(this.blocks[0].time)) / 1000 / (this.blocks.length - 1)) : 5);
	#makes = false;
	async readMaking() {
		if (this.#makes) return;
		this.#makes = true;
		this.making = await nodeMaking().catch(() => null);
		this.now = this.making && newest(this.now, this.making, this.usual * 1000, Date.now());
		this.#makes = false;
	}

	/** This moment, to be held against the next visit. */
	#visit(): Visit | null {
		const { look, node, network, me } = app;
		if (!look || !node?.answers || !me || !this.game) return null;
		const f = this.facts;
		return {
			at: Date.now() / 1000,
			chain: look.chainId,
			height: look.height,
			address: me.address,
			balance: coins(look.balance),
			staked: coins(look.staked),
			members: look.members,
			worlds: f.worlds,
			side: f.side,
			carried: f.carried,
			signers: network?.seats.filter((s) => s.power > 0).length ?? 0,
			proposals: look.proposals.map((p) => p.id)
		};
	}
	/** Told once, when the app opens and somebody was away for a while. */
	#greet(made: number, more: boolean, fresh: string[]) {
		if (this.#greeted) return;
		const now = this.#visit();
		if (!now) return;
		this.#greeted = true;
		const was = this.kept.visit;
		if (was && now.at - was.at >= GONE) {
			const { here } = app;
			const names = fresh.map((id) => SPECIES.find((s) => s.id === id)?.name.toLowerCase() ?? id);
			const news = since(was, now, { made, more, signs: this.facts.signs, missed: here?.missed ?? 0, finds: names });
			if (news.length) this.away = { gone: gone(now.at - was.at), news };
		}
		this.remember();
	}
	remember() {
		const now = this.#greeted && this.#visit();
		if (!now) return;
		this.kept.visit = now;
		this.#keep();
	}
}

export const play = new Play();
