// What every screen shares: the wallets, the last look at the chain and at the node, and the road of a transaction.
import { nodeStatus, version, wallet, whyNot } from './api.ts';
import { net, type Net } from './net.ts';
import type { Alarm, Draft, Intent, Landed, Look, Network, Node, Purses } from './types.ts';
import { written } from './words.ts';

const KEEP = 'dukat-wallet-chosen';
const EVERY = 5000;
/** Behind other windows every sixth look is enough. */
const HIDDEN = 6;

export type Signing = {
	intent: Intent;
	title: string;
	done?: (landed: Landed) => string | void;
	stage: 'locked' | 'writing' | 'review' | 'sending' | 'landed' | 'failed';
	draft?: Draft;
	landed?: Landed;
	words?: string;
	resolve: (landed: Landed | null) => void;
};

class App {
	purses = $state<Purses>({ wallets: [], open: false, hasPassphrase: false });
	chosen = $state('');
	look = $state<Look | null>(null);
	network = $state<Network | null>(null);
	node = $state<Node | null>(null);
	/** The private way to somebody else's chain, or from guests to this one. */
	net = $state<Net | null>(null);
	/** Nothing can look after the validator while this app is closed. */
	unwatched = $state(false);
	version = $state({ is: '', replaced: false });
	/** Why there is nothing to see of the chain. */
	trouble = $state('');
	ready = $state(false);
	signing = $state<Signing | null>(null);
	/** The game fills the room, so nothing else speaks up in it. */
	playing = $state(false);
	/** The lantern game is on the page, so messages wait. */
	drawing = $state(false);
	/** Told of every transaction that landed. The quests listen here (play.svelte.ts). */
	landed: ((intent: Intent, landed: Landed) => void) | null = null;
	/** The chain's clock. It goes on between two looks. */
	now = $state(Date.now() / 1000);
	#ahead = 0;
	#timers: ReturnType<typeof setInterval>[] = [];

	me = $derived(this.purses.wallets.find((w) => w.name === this.chosen) ?? this.purses.wallets[0] ?? null);
	seat = $derived(this.network?.seats.find((s) => s.account === this.me?.address) ?? null);
	/** The validator that this computer's own node signs for. */
	here = $derived(this.network?.seats.find((s) => s.signer === this.node?.card?.signer) ?? null);

	/** No block for a while, although the node answers. */
	late = $derived(Boolean(this.node?.answers && this.node.blockTime && this.now - Date.parse(this.node.blockTime) / 1000 > 60));
	/** What the validator of this computer needs somebody for. */
	alarm = $derived<Alarm | null>(!this.node?.chain ? null : this.node.next?.waits ? 'waits' : !this.node.running ? 'asleep' : this.here?.jailed ? 'jailed' : this.late ? 'late' : null);

	choose(name: string) {
		this.chosen = name;
		localStorage.setItem(KEEP, name);
		this.look = null;
		void this.refresh();
	}

	async readPurses() {
		this.purses = await wallet<Purses>('wallets');
	}

	async refresh() {
		version().then((v) => (this.version = v), () => {});
		net().then((n) => (this.net = n), () => {});
		try {
			this.node = await nodeStatus();
		} catch (e) {
			this.trouble = whyNot(e);
		}
		const who = this.me?.address;
		try {
			const [look, network, purses] = await Promise.all([
				wallet<Look>('look', { address: who ?? '' }),
				wallet<Network>('network'),
				wallet<Purses>('wallets')
			]);
			this.purses = purses;
			if (who !== this.me?.address) return; // another wallet was chosen meanwhile
			this.look = look;
			this.network = network;
			this.#ahead = look.time - Date.now() / 1000;
			this.trouble = '';
		} catch (e) {
			if (who !== this.me?.address) return;
			this.look = null;
			this.network = null;
			this.trouble = whyNot(e);
		}
	}

	begin() {
		this.chosen = localStorage.getItem(KEEP) ?? '';
		void this.readPurses()
			.catch((e) => (this.trouble = whyNot(e)))
			.then(() => this.refresh())
			.then(() => (this.ready = true));
		let looking = false;
		let hidden = 0;
		this.#timers = [
			setInterval(async () => {
				hidden = document.hidden ? hidden + 1 : 0;
				if (looking || hidden % HIDDEN || this.signing?.stage === 'sending') return;
				looking = true;
				await this.refresh();
				looking = false;
			}, EVERY),
			setInterval(() => (this.now = Date.now() / 1000 + this.#ahead), 1000)
		];
		return () => this.#timers.forEach(clearInterval);
	}

	/** Shows what a transaction does and costs, and signs it once the person says so. Gives null if they do not. */
	sign(intent: Intent, title: string, done?: Signing['done']): Promise<Landed | null> {
		return new Promise((resolve) => {
			this.signing = { intent, title, done, stage: 'writing', resolve };
			void this.write();
		});
	}

	async write() {
		const s = this.signing;
		if (!s || !this.me) return;
		await this.readPurses();
		if (!this.purses.open) {
			s.stage = 'locked';
			return;
		}
		s.stage = 'writing';
		try {
			s.draft = await wallet<Draft>('prepare', { wallet: this.me.name, intent: written(s.intent) });
			s.stage = 'review';
		} catch (e) {
			s.words = whyNot(e);
			s.stage = 'failed';
		}
	}

	async send() {
		const s = this.signing;
		if (!s?.draft) return;
		s.stage = 'sending';
		try {
			s.landed = await wallet<Landed>('send', { draft: s.draft.draft });
			s.words = s.done?.(s.landed) ?? '';
			s.stage = 'landed';
			this.landed?.(s.intent, s.landed);
			await this.refresh();
			if (s.intent.do === 'played') this.endSigning(); // the game itself says what came of it
		} catch (e) {
			s.words = whyNot(e);
			s.stage = 'failed';
		}
	}

	endSigning() {
		const s = this.signing;
		if (!s || s.stage === 'sending') return;
		if (s.stage === 'review') void wallet('drop');
		this.signing = null;
		s.resolve(s.stage === 'landed' ? (s.landed ?? null) : null);
	}
}

export const app = new App();
