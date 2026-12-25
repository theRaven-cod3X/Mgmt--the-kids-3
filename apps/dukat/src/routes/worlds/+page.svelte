<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { wallet, whyNot, worldDrawn, worldOpen } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { BEEP_JOINS, first, met, nextStep, WIDTHS } from '#lib/beep.ts';
	import { paint, PLANET } from '#lib/board.ts';
	import { CORNER, Drawing, HAND, hand, handCells, handText, inside, KINDS, lines, onChain, onNew, type Look, type Table } from '#lib/hand.svelte.ts';
	import { hint, stopAt, tour, tourEnds } from '#lib/hint.ts';
	import { trimmed } from '#lib/patterns.ts';
	import { play as player } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import type { Carries, Film, Game, OneWorld, World } from '#lib/types.ts';
	import { count, nice, nothing, number, square, until } from '#lib/words.ts';
	import Beep from '#lib/ui/Beep.svelte';
	import Copy from '#lib/ui/Copy.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Easel from '#lib/ui/Easel.svelte';
	import Form from '#lib/ui/Form.svelte';
	import InkPicker from '#lib/ui/InkPicker.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Payments from '#lib/ui/Payments.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Rich from '#lib/ui/Rich.svelte';
	import ShapeMenu from '#lib/ui/ShapeMenu.svelte';
	import Zoom from '#lib/ui/Zoom.svelte';
	import Views from '#lib/ui/Views.svelte';
	import Watch from '#lib/ui/Watch.svelte';

	type View = 'play' | 'growing' | 'payments';
	const VIEWS: { is: View; name: string }[] = [{ is: 'play', name: t('Your worlds') }, { is: 'growing', name: t('Help others grow') }, { is: 'payments', name: t('Payments') }];
	const view = $derived(VIEWS.find((v) => v.is === page.url.searchParams.get('view'))?.is ?? 'play');
	$effect(() => {
		void view;
		return tourEnds;
	});
	const show = (v: View) => goto('/worlds?view=' + v, { replace: true, reset: false });

	let room = $state<HTMLElement>();
	let game = $state<Game | null>(null);
	let wrong = $state(''); // of the last thing somebody pressed
	let unread = $state(''); // the chain does not answer
	const me = $derived(app.me?.address);

	async function look() {
		const who = me;
		try {
			const next = await wallet<Game>('game', { address: who ?? '' });
			if (who === me) [game, unread] = [next, ''];
			if (who && who === me) player.game = next;
		} catch (e) {
			unread = whyNot(e);
		}
	}
	// With every new block, and every second while this computer looks for a board.
	const block = $derived(app.look?.height);
	$effect(() => {
		void [block, me];
		void look();
	});
	const searching = $derived(Boolean(game?.search && !game.search.found));
	$effect(() => {
		if (!searching) return;
		const clock = setInterval(look, 1000);
		return () => clearInterval(clock);
	});

	const worlds = $derived((game?.worlds ?? []).toSorted((a, b) => Number(a.settled) - Number(b.settled) || b.generations - a.generations || (a.id < b.id ? -1 : 1)));
	const own = $derived(worlds.filter((w) => w.owner === me));
	const others = $derived(worlds.filter((w) => w.owner !== me && (w.asked || w.stake)));
	const matches = $derived(worlds.filter((w) => w.match?.player === me && w.match?.winner));
	const time = (s: number) => until(Math.max(2, s), 0);

	// ---------- your world, one step at a time ----------
	const CHOSEN = 'dukat-world';
	let chosen = $state(localStorage.getItem(CHOSEN) ?? ''); // the world on the page, or "new" for the drawing
	function choose(id: string) {
		chosen = id;
		localStorage.setItem(CHOSEN, id);
	}
	const world = $derived(chosen === 'new' ? undefined : (own.find((w) => w.id === chosen) ?? first(own, game?.search)));
	const quest = $derived(game?.search?.address === me ? game?.search : undefined);
	let beeps = $state(0); // counts the matches against Beep, which this computer keeps
	let beep = $state.raw<World | null>(null);
	const scores = $derived.by(() => {
		void beeps;
		return world ? met(world.id) : {};
	});
	const step = $derived(world && nextStep(world, quest, scores));
	type Now = { title: string; says: string; press?: string; act?: () => unknown };
	/** The one thing to do now: a title, a sentence, and at most one button. */
	const now = $derived.by((): Now | null => {
		const w = world;
		if (!w || !step) return null;
		const s = quest;
		const again = { press: t('Begin another world'), act: () => choose('new') };
		const tried = s ? t('Tries: {0}. Time: {1}.', s.tries, time(s.seconds)) : '';
		const all: Record<typeof step, () => Now> = {
			pip: () => ({ title: t('Pip is drawing…'), says: t('Pip answers in the next block.') }),
			grow: () => ({ title: t('Ready to grow'), says: draws ? t('Draw on the next board, then let it grow.') : w.next && w.next.side > w.side ? t('The next board is {0}.', square(w.next.side)) : t('Round {0}', w.next?.round ?? 0), press: t('Grow it'), act: () => open('grow', w) }),
			stake: () => ({ title: t('Your world wants to grow'), says: t('Nothing happens until a computer finds the board. Yours can look for it.'), press: t('Start the search'), act: () => open('join', w) }),
			look: () => ({ title: t('Your world wants to grow'), says: t('You are in. Your computer can look for the board now.'), press: t('Start the search'), act: () => search(w.id) }),
			looking: () => ({ title: t('A computer searches'), says: tried + (s?.usual && s.tries > 9 && s.seconds ? ' ' + t('On average it takes about {0} tries: {1} on this computer. Luck decides, so it can end at once or take several times longer.', s.usual, time((s.usual * s.seconds) / s.tries)) : '') + ' ' + t('It goes on while this app is open, and from here when you open the app again.') }),
			finish: () => ({ title: t('Found. It waits here until you sign it.'), says: t('Your computer has found it. Sign once more, and it happens. Whoever found the bigger board gets the fee.'), press: t('Finish growing'), act: solve(w, s?.nonce ?? 0) }),
			playing: () => ({ title: t('It is growing now.'), says: w.playing ? t('The chain plays the new board of {0}: generation {1} of {2}.', square(w.playing.side), count(w.playing.done), count(w.playing.of)) : '' }),
			beep: () => ({ title: t('Beep wants to play'), says: t('Board: {0}', square(w.side)) + '. ' + t('Pip') + ': “' + t('That is Beep. He only wants more squares than you. Nothing here can be lost.') + '”', press: t('Play Beep'), act: () => (beep = w) }),
			vote: () => ({ title: t('This is the biggest board on this chain.'), says: t('This board is as wide as your chain allows today: {0}. Boards up to {1} come with a later version of the chain, and the members vote on it.', square(w.side), square(PLANET)), ...again }),
			empty: () => ({ title: t('Nothing lived here, so it cannot grow.'), says: '', ...again }),
			planet: () => ({ title: t('As wide as it gets'), says: t('Your world becomes the first land of a new planet in the big world. You see the fee first.'), press: t('Open its planet'), act: () => open('planet', w) }),
			'planet-look': () => ({ title: t('Now look for your planet'), says: t('Your computer can look for the planet. It often takes less than a minute.'), press: t('Start the search'), act: () => search(w.id, true) }),
			'planet-looking': () => ({ title: t('A computer searches'), says: tried }),
			'planet-found': () => ({ title: t('Found. It waits here until you sign it.'), says: '', press: t('Open its planet'), act: find(w, s?.nonce ?? 0) }),
			visit: () => ({ title: t('As wide as it gets'), says: t('This board is as wide as a planet, and finished. It stays yours, and you can begin another world.'), press: t('Go there'), act: () => visit(w.planet?.id ?? 0) }),
			done: () => ({ title: t('As wide as it gets'), says: t('This board is as wide as a planet, and finished. It stays yours, and you can begin another world.'), ...again })
		};
		return all[step]();
	});

	// ---------- a match ----------
	const SIZES = [8, 16];
	// A chain with the version “fairer-pip” gives "hand". An older one asks only whether anything lives.
	const fair = $derived(Boolean(game?.hand));
	/** The most squares on each board. A newer chain takes no more, because Pip needs room for his answer. */
	const mostDrawn = $derived(fair ? [32, 96] : [32, 128]);
	const answers = $derived(fair ? ([['few', t('Far fewer')], ['same', t('About as many')], ['more', t('Clearly more')]] as const) : ([['lives', t('Life goes on')], ['dies', t('It dies out')]] as const));
	const first2 = new Drawing(SIZES);
	const drawn = $derived(first2.count(0) + first2.count(1));
	let told = $state(''); // beside the shapes
	let film = $state<Film | null>(null);
	let waiting = $state('');

	type Paint = (g: CanvasRenderingContext2D, cell: number, colour: (name: string) => string) => void;
	function fill(g: CanvasRenderingContext2D, c: number, cells: Uint8Array, colour: string, who = 1) {
		g.fillStyle = colour;
		const n = Math.sqrt(cells.length);
		cells.forEach((v, i) => v === who && g.fillRect((i % n) * c, Math.floor(i / n) * c, c, c));
	}
	const paintFirst = (k: number): Paint => (g, c, colour) => {
		fill(g, c, first2.boards[k], hand.ink);
		lines(g, SIZES[k], colour('--rule'), 4);
	};
	const putFirst = (k: number) => (squares: number[]) => {
		told = squares.length ? '' : t('This shape is too large for this board.');
		const [more, room] = [squares.filter((i) => !first2.boards[k][i]).length, mostDrawn[k] - first2.count(k)];
		if (more > room) told = t('Squares left: {0}', room);
		else if (more) first2.put(k, squares);
	};
	const forPlay: Table = {
		undo: first2.undo,
		canUndo: first2.canUndo,
		clear: first2.clear,
		forMe: () => first2.all(SIZES.map((n) => Uint8Array.from({ length: n * n }, () => (Math.random() < 0.25 ? 1 : 0)))),
		keep: () => trimmed(first2.boards[1], 16) ?? trimmed(first2.boards[0], 8)
	};
	async function play(guess: (typeof answers)[number][0]) {
		if (!first2.count(0) || !first2.count(1)) return void (wrong = t('Draw on both boards, now and next.'));
		if (first2.count(0) > mostDrawn[0] || first2.count(1) > mostDrawn[1]) return void (wrong = t('Squares left: {0}', 0));
		if (fair && drawn < 3) return void (wrong = t('Draw 3 to 128 squares.'));
		if (!fair && (drawn < 12 || drawn > 128)) return void (wrong = t('Draw 12 to 128 squares.')); // fewer or more beat Pip nearly every time there
		const landed = await app.sign({ do: 'play', small: first2.boards[0].join(''), big: first2.boards[1].join(''), color: onChain(hand.ink), guess }, t('Your drawing is on the chain'), () => t('Pip answers in the next block.'));
		wrong = '';
		if (!landed?.world) return;
		first2.forget();
		choose(landed.world);
		// Pip's squares come out of the block after the player's.
		waiting = landed.world;
		try {
			for (let tries = 0; tries < 60 && waiting; tries++) {
				const w = await wallet<OneWorld>('world', { world: waiting });
				if (w.settled) {
					await watch(w.id);
					break;
				}
				await new Promise((r) => setTimeout(r, 1000));
			}
		} catch (x) {
			wrong = whyNot(x);
		}
		waiting = '';
		await look();
	}
	async function watch(id: string) {
		wrong = '';
		try {
			film = await wallet<Film>('film', { world: id });
		} catch (e) {
			wrong = whyNot(e);
		}
	}

	// ---------- drawing on the next board, at every growth ----------
	// A close-up of the corner where the old board ends. The chain says how many squares it takes ("hand"), if any.
	const draws = $derived(Boolean(world && step === 'grow' && game?.hand && world.next && world.next.side > world.side));
	const plot = $derived(draws ? world!.id + '/' + world!.next!.side : '');
	const sown = $derived(plot ? new Drawing([HAND]) : null);
	const given = $derived(world?.asked?.drawing ? handCells(world.asked.drawing) : null); // one that is signed already
	const left = $derived((game?.hand ?? 0) - (sown?.count(0) ?? 0));
	let corner = $state.raw<Uint8Array | null>(null); // the old board's last squares
	const cornerOf = $derived(draws || given ? world!.id + '/' + world!.side : '');
	$effect(() => {
		const key = cornerOf;
		corner = null;
		told = '';
		if (!key) return;
		wallet<OneWorld>('world', { world: key.split('/')[0] }).then(
			({ now, side }) => {
				if (key !== cornerOf || !now || key !== world!.id + '/' + side) return; // of a wide board there is only a small picture
				const cells = new Uint8Array(HAND * HAND);
				for (let i = 0; i < CORNER * CORNER; i++) {
					const who = Number(now[(side - CORNER + Math.floor(i / CORNER)) * side + side - CORNER + (i % CORNER)]);
					cells[Math.floor(i / CORNER) * HAND + (i % CORNER)] = who && who < 4 ? 1 : who;
				}
				corner = cells;
			},
			() => {}
		);
	});
	const paintNext: Paint = (g, c, colour) => {
		if (corner) for (const [who, ink] of [[1, hand.ink], [4, colour('--c4')], [5, colour('--c5')]] as const) fill(g, c, corner, ink, who);
		else {
			g.save();
			g.beginPath();
			g.rect(0, 0, CORNER * c, CORNER * c);
			g.clip();
			g.strokeStyle = colour('--rule');
			g.lineWidth = 2;
			g.beginPath();
			for (let k = -CORNER; k < CORNER; k += 2) {
				g.moveTo(k * c, 0);
				g.lineTo((k + CORNER) * c, CORNER * c);
			}
			g.stroke();
			g.restore();
		}
		fill(g, c, sown?.boards[0] ?? given ?? new Uint8Array(1), hand.ink);
		lines(g, HAND, colour('--rule'));
		g.strokeStyle = colour('--hue');
		g.lineWidth = 4;
		g.strokeRect(-4, -4, CORNER * c + 4, CORNER * c + 4);
	};
	const freeNext = (squares: number[]) => squares.length <= left && squares.every((i) => onNew(i) && !sown?.boards[0][i]);
	function putNext(squares: number[]) {
		if (freeNext(squares)) sown?.put(0, squares);
		told = freeNext(squares) || squares.every((i) => sown?.boards[0][i]) ? '' : squares.length > left ? t('Squares left: {0}', left) : squares.some((i) => !onNew(i)) ? t('Your world lives there. Choose new ground.') : t('Something lives there already. Press a free place.');
	}
	function penNext(squares: number[], first: boolean) {
		if (first) told = onNew(squares[0]) ? '' : t('Your world lives there. Choose new ground.');
		sown?.pen(0, squares.filter(onNew), first, game?.hand);
	}
	/** One animal and a few seeds, on free places. */
	function sowByChance() {
		const cells = new Uint8Array(HAND * HAND);
		const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
		let more = game?.hand ?? 0;
		for (let turn = 0; turn < 60 && more > 4; turn++) {
			const { rows } = turn ? any([...KINDS.seeds, ...KINDS.conway.slice(0, 3)]) : any(KINDS.zodiac);
			const at = inside(rows, Math.floor(Math.random() * HAND), Math.floor(Math.random() * HAND), HAND) ?? [];
			if (at.length > more || at.some((i) => !onNew(i) || cells[i])) continue;
			for (const i of at) cells[i] = 1;
			more -= at.length;
		}
		sown?.all([cells]);
	}
	let near = $state.raw<Look>();
	const forNext: Table = {
		zooms: true,
		get most() {
			return game?.hand;
		},
		undo: () => sown?.undo(),
		canUndo: () => Boolean(sown?.canUndo()),
		clear: () => sown?.clear(),
		forMe: sowByChance,
		keep: () => (sown ? trimmed(sown.boards[0], HAND) : null)
	};

	// ---------- growing ----------
	type Form = 'grow' | 'join' | 'give' | 'bring' | 'auto' | 'planet';
	let form = $state<{ is: Form; world?: World } | null>(null);
	let amount = $state('');
	let to = $state('');
	function open(is: Form, world?: World) {
		amount = is === 'join' ? number(game?.minStake) : is === 'auto' ? wanting(world) : '';
		to = name = '';
		looks = true;
		saved = null;
		form = { is, world };
	}
	/** What the deposit still needs for the next growth. */
	const wanting = (w?: World) => {
		const k = w?.carries;
		if (!k?.cost) return '';
		const more = Number(number(k.cost)) - Number(number(k.helps)) - Number(number(k.deposit));
		return more > 0 ? String(Math.ceil(more * 1e4) / 1e4) : '0';
	};
	const HOLDS: Record<string, string> = { alive: t('It still has room for payments, so it does not ask yet. To grow it now, press “Grow it”.'), growing: t('It is growing now.'), waiting: t('The waiting fees do not cover the cost yet.'), deposit: t('The deposit is too small. Add to it.') };
	async function search(world: string, planet = false) {
		wrong = '';
		try {
			await wallet('search', { address: me, world, planet });
			await look();
		} catch (e) {
			wrong = whyNot(e);
		}
	}
	const act = (intent: Parameters<typeof app.sign>[0], title: string, done?: Parameters<typeof app.sign>[2]) => async () => {
		form = null;
		wrong = '';
		if (await app.sign(intent, title, done)) await look();
	};
	/** Asks for the bigger board. If this computer looks for it, the same transaction stakes for it, and the search begins. */
	let looks = $state(true);
	const grow = (w: World) => async () => {
		const amount = looks && !w.stake ? number(game?.minStake) : undefined;
		const drawing = (w.id === world?.id && sown && handText(sown.boards[0])) || undefined;
		form = null;
		wrong = '';
		if (!(await app.sign({ do: 'open_world', world: w.id, maxFee: w.next?.maxFee, amount, drawing }, t('Your world wants to grow')))) return;
		await (looks ? search(w.id) : look());
	};
	const join = (w: World) => async () => {
		form = null;
		wrong = '';
		if (await app.sign({ do: 'join_world', world: w.id, amount }, t('You are in'))) await search(w.id);
	};
	const solve = (w: World, nonce: number) =>
		act({ do: 'solve_world', world: w.id, nonce }, t('Done'), (l) => (l.accepted ? t('The world has grown, and you were paid {0} DUKT.', nice(l.paid)) : t('That was no answer: the board settled too early. A part of your stake was burned.')));

	// ---------- its planet in the big world ----------
	let name = $state('');
	const find = (w: World, nonce: number) =>
		act({ do: 'find_planet', world: w.id, nonce }, t('Open its planet'), (l) => t('It is planet {0} in the big world, and its first land is yours.', l.planet ?? 0));
	let opening = $state(false);
	async function visit(planet: number) {
		wrong = '';
		opening = true;
		try {
			await worldOpen((await worldDrawn()) ? 'drawn' : 'all', planet);
		} catch (e) {
			wrong = whyNot(e);
		} finally {
			opening = false;
		}
	}

	// ---------- a world from the website's game ----------
	let saved = $state<{ text: string; words: string; side: number; end: string } | null>(null);
	let badFile = $state(false);
	async function pick(e: Event & { currentTarget: HTMLInputElement }) {
		saved = null;
		badFile = false;
		const file = e.currentTarget.files?.[0];
		if (!file) return;
		try {
			// A real one is far smaller. dukat-wallet and the chain check what is in it.
			const text = file.size < 200_000 ? await file.text() : '';
			const list = JSON.parse(text);
			const last = list.at(-1);
			const side = 32 * 2 ** last.level;
			if (last.end.length !== side * side) throw new Error('not a board');
			saved = {
				text,
				side,
				end: last.end,
				words: t('Board: {0}', square(side)) + ' · ' + t('{0|generation|generations}', last.generations) + (list.length > 1 ? '. ' + t('Your NFT is the {0} board it began with. The bigger ones are kept as its history.', square(32)) : '')
			};
		} catch {
			badFile = true;
		}
	}
</script>

{#snippet carries(w: World, k: Carries)}
	<details class="carries">
		<summary>{t('What it carries and earns')}</summary>
		<p class="between"><span>{t('Payments carried: {0}', k.carried)}</span><b>{k.rests ? t('It rests until it grows') : t('Room for {0} more', k.room)}</b></p>
		<p class="between"><span class="quiet">{t('You get {0}% of each carrying fee', k.share)}</span><span><Rich text={t('Earned: **{0} DUKT**', nice(k.earned))} /></span></p>
		{#if k.cost}
			<p class="quiet small">{k.waiting ? t('Fees that wait here: {0}. Once it has grown, they are worth {1} DUKT to you.', k.waiting, nice(k.worth)) : t('No fees wait here.')} {nothing(k.helps) ? t('Growing costs {0} DUKT.', nice(k.cost)) : t('Growing costs {0} DUKT, and Pip’s purse gives {1} of it.', nice(k.cost), nice(k.helps))}</p>
			{#if k.automatic}<p><Rich text={t('**Grows by itself.** Deposit: {0} DUKT.', nice(k.deposit))} /> {HOLDS[k.holds ?? ''] ?? ''}</p>{/if}
			<div class="acts">
				<button onclick={() => open('auto', w)} {@attach hint(t('The world asks for bigger boards by itself and pays from a deposit. You can stop at any time.'))}>{k.automatic ? t('Add to the deposit') : t('Grow automatically')}</button>
				{#if k.automatic}<button onclick={act({ do: 'pause_world', world: w.id }, t('Your coins are back'))}>{t('Stop growing automatically')}</button>{/if}
			</div>
		{/if}
	</details>
{/snippet}
<!-- What this computer does for a world that wants a bigger board or its planet. -->
{#snippet looking(w: World, planet: boolean)}
	{const s = $derived(game?.search?.world === w.id && game.search.address === me && Boolean(game.search.planet) === planet ? game.search : null)}
	<div class="search">
		{#if !s}<p>{planet ? t('Your computer can look for the planet. It often takes less than a minute.') : t('You are in. Your computer can look for the board now.')}</p><div class="acts"><button class="go" onclick={() => search(w.id, planet)}>{t('Start the search')}</button></div>
		{:else if s.found}<p>{t('Found. It waits here until you sign it.')}</p><p class="quiet">{t('Tries: {0}. Time: {1}.', s.tries, time(s.seconds))}</p><div class="acts"><button class="go" onclick={planet ? find(w, s.nonce) : solve(w, s.nonce)} {@attach hint(t('Your computer has found it. Sign once more, and it happens. Whoever found the bigger board gets the fee.'))}>{planet ? t('Open its planet') : t('Finish growing')}</button></div>
		{:else}
			<p>{t('Tries: {0}. Time: {1}.', s.tries, time(s.seconds))}</p>
			{#if !planet && w.asked}<p>{t('Each try plays a new board, which has to live for {0|generation|generations}.', w.asked.target)}</p>{/if}
			{#if s.usual && s.tries > 9 && s.seconds}<p>{t('On average it takes about {0} tries: {1} on this computer. Luck decides, so it can end at once or take several times longer.', s.usual, time((s.usual * s.seconds) / s.tries))}</p>{/if}
			<p class="quiet small">{t('It goes on while this app is open, and from here when you open the app again.')}</p>
			<div class="acts"><button class="cancel" onclick={() => wallet('search_end').then(look)}>{t('Stop')}</button></div>
		{/if}
	</div>
{/snippet}
<!-- The chain itself says how wide the next board is. When it is no wider than this one, the chain knows no wider one yet. -->
{#snippet widest(w: World)}
	{#if w.side === 512 && !w.playing && (w.next ?? w.asked ?? w).side <= w.side}<p>{t('This board is as wide as your chain allows today: {0}. Boards up to {1} come with a later version of the chain, and the members vote on it.', square(w.side), square(16384))}</p>{/if}
{/snippet}
<!-- How far a world has come on its way to a bigger board. -->
{#snippet stages(w: World)}
	{const found = $derived(game?.search?.world === w.id && !game.search.planet && game.search.found)}
	{const now = $derived(found ? 2 : 1)}
	<ol class="stages" style="margin:10px 0 12px">{#each [t('Asked'), t('A computer searches'), t('Finish growing')] as name, i (name)}<li class={i < now ? 'done' : i === now ? 'now' : ''} aria-current={i === now ? 'step' : undefined}>{name}</li>{/each}</ol>
{/snippet}
<!-- What there is to know about a world, and everything else its owner can do. On the stage the next step stands beside it. -->
{#snippet about(w: World, stage = false)}
	{const mine = $derived(w.owner === me)}
	{#if !w.settled}<p class="quiet">{t('Pip answers in the next block.')}</p>{:else}
		<p class="quiet">{t('Board: {0}', square(w.side))} · {w.rounds && w.side === 512 ? t('Round {0}', w.rounds + 1) + ' · ' : ''}{t('{0|generation|generations}', w.generations)}</p>
		{#if w.match}<p class="quiet">{w.match.player === me ? t('You') : t('The player')} {w.match.points ?? 0} · {t('Pip')} {w.match.pip_points ?? 0}</p>{/if}
		{#if w.playing && !stage}
			{const p = $derived(w.playing)}
			<label class="playing">{t('The chain plays the new board of {0}: generation {1} of {2}.', square(p.side), count(p.done), count(p.of))}<progress max={p.of} value={p.done}></progress></label>
		{/if}
		{#if w.asked}
			{#if mine && !stage}{@render stages(w)}{/if}
			<p>{w.asked.round > 1 ? t('Wants round {0}: new squares that keep it developing for {1|generation|generations} more.', w.asked.round, w.asked.target) : t('Wants a {0} board that develops for {1|generation|generations}.', square(w.asked.side), w.asked.target)}</p>
			<p class="quiet">{mine ? t('You set {0} DUKT aside', nice(w.asked.fee)) : t('Pays {0} DUKT', nice(w.asked.fee))} · {t('Players with a stake here: {0}', w.players)}</p>
			{#if mine && !w.stake && !stage}<p>{t('Nothing happens until a computer finds the board. Yours can look for it.')}</p>{/if}
		{:else if stage}<!-- the step says it -->
		{:else if mine && w.side === PLANET}
			<p class="quiet">{t('This board is as wide as a planet, and finished. It stays yours, and you can begin another world.')}</p>
		{:else if mine && !w.next && !w.playing}
			<p class="quiet">{w.generations ? t('This is the biggest board on this chain.') : t('Nothing lived here, so it cannot grow.')}</p>
		{/if}
		{#if mine && !stage}{@render widest(w)}{/if}
		{#each Object.entries(stage ? scores : {}) as [side, r] (side)}<p class="quiet">{t('Beep on {0}: won {1} of {2}', square(Number(side)), r.wins, r.played)}</p>{/each}
		{#if mine && w.carries}{@render carries(w, w.carries)}{/if}
		{#if w.stake}<p class="quiet">{t('Your stake: {0} DUKT', nice(w.stake))}</p>{/if}
		{#if w.asked && w.stake && me && !stage}{@render looking(w, false)}{/if}
		{#if w.sought}
			<p>{t('Wants its planet “{0}”, with at least six big continents.', w.sought.name)}</p>
			{#if w.sought.mine}<p class="quiet">{t('You set {0} DUKT aside', nice(w.sought.fee))}</p>{#if !stage}{@render looking(w, true)}{/if}{/if}
		{/if}
		{#if w.planet}<p><Rich text={t('Its planet in the big world: **{0}**', w.planet.name)} /></p>{/if}
		<div class="acts">
			{#if w.planet && step !== 'visit'}{const id = $derived(w.planet.id)}<button class="go" disabled={opening} onclick={() => visit(id)}>{opening ? t('Opening…') : t('Go there')}</button>{/if}
			{#if mine && w.opens && step !== 'planet'}<button class={stage ? '' : 'go'} onclick={() => open('planet', w)} {@attach hint(t('Your world becomes the first land of a new planet in the big world. You see the fee first.'))}>{t('Open its planet')}</button>{/if}
			{#if mine && w.next && step !== 'grow'}<button onclick={() => open('grow', w)} {@attach hint(t('Asks for a bigger board on which life goes on longer. Your computer then searches for it. You see the fee first.'))}>{t('Grow it')}</button>{/if}
			{#if me && w.asked && !w.stake && !stage}<button class="go" onclick={() => open('join', w)} {@attach hint(t('You stake a little, and your computer searches for the bigger board. If it finds one first, the fee is yours.'))}>{mine ? t('Start the search') : t('Help it grow')}</button>{/if}
			{#if mine && w.carries && !nothing(w.carries.earned)}<button onclick={act({ do: 'collect_world', world: w.id }, t('Collected'))} {@attach hint(t('Brings what this world has earned into your wallet.'))}>{t('Collect {0} DUKT', nice(w.carries.earned))}</button>{/if}
			{#if stage && w.side >= BEEP_JOINS && !w.playing && step !== 'beep'}<button onclick={() => (beep = w)}>{t('Play Beep')}</button>{/if}
			{#if stage && (step === 'looking' || step === 'planet-looking')}<button onclick={() => wallet('search_end').then(look)}>{t('Stop')}</button>{/if}
			<button onclick={() => watch(w.id)} {@attach hint(t('Plays the whole life of this world, from the match until now. It costs nothing.'))}>{t('Watch its life')}</button>
			<button class="ask" onclick={(e) => tour(e.currentTarget.closest('.world')!)}>{t('What do these buttons do?')}</button>
		</div>
		<details class="rest" open={stage}>
			<summary>{t('More')}</summary>
			<div class="acts">
				{#if mine && w.asked}<button onclick={act({ do: 'close_world', world: w.id }, t('Your coins are back'))} {@attach hint(t('Takes the request back. The fee you set aside returns to you, and the world stays as it is.'))}>{t('Take the request back')}</button>{/if}
				{#if w.sought?.mine}<button onclick={act({ do: 'drop_planet', world: w.id }, t('Your coins are back'))} {@attach hint(t('Takes the request back. The fee you set aside returns to you, and the world stays as it is.'))}>{t('Take the request back')}</button>{/if}
				{#if w.stake}<button onclick={act({ do: 'leave_world', world: w.id }, t('Your coins are back'))} {@attach hint(t('Your stake returns to your wallet. Without it you cannot finish a search here.'))}>{t('Take your stake back')}</button>{/if}
				{#if mine && !w.asked && !w.playing}<button onclick={() => open('give', w)} {@attach hint(t('It then belongs to them, and only they can give it back.'))}>{t('Give it away')}</button>{/if}
				<button onclick={() => goto(resolve('/land') + '?seed=' + w.id)} {@attach hint(t('Draws a landscape from this world’s number, only to look at. The world stays as it is.'))}>{t('Show it in World maker')}</button>
				<Copy text={w.id} label={t('Copy its ID')} />
			</div>
		</details>
	{/if}
{/snippet}
{#snippet card(w: World)}
	<li class="block world">
		<Picture world={w} />
		<div>
			<h3>{t('World {0}', w.id.slice(0, 6))}</h3>
			{@render about(w)}
		</div>
	</li>
{/snippet}

<div class="head">
	<h1>{t('Create the block world')}</h1>
		{#if me && game && view === 'play' && !world}<div class="acts"><button class={matches.length ? 'raised' : 'go'} onclick={() => tour(room!)}>{t('Show me how to play')}</button></div>{/if}
	<p>{t('You draw, you say how it ends, and Pip answers in the next block. The world is then yours, and other computers can make it grow.')}</p>
</div>
{#if !app.look || !game}{#if app.look && !unread}<p class="quiet">{t('Reading…')}</p>{:else if unread && app.look}<p class="wrong" role="alert">{unread}</p>{:else}<NoChain />{/if}{:else}
	{#if wrong || unread}<p class="wrong" role="alert" style="margin-bottom:14px">{wrong || unread}</p>{/if}
	<div bind:this={room}><div style="margin-bottom:20px" {@attach view === 'play' && stopAt(t('Your worlds'), t('After the match you find your world here. You can make it bigger, and you see what it earns.'), true)}><Views label={t('View')} all={VIEWS} now={view} pick={show} /></div>
	{#if view === 'payments'}<Payments mail={game.mail} />{:else if view === 'play' && me}
	{const wide = $derived(world?.side ?? 0)}
	<ol class="way" aria-label={t('A planet at {0}', square(PLANET))}>{#each WIDTHS as n (n)}<li class={[n < wide && 'done', n === wide && 'now', n === BEEP_JOINS && 'beep', n === PLANET && 'planet']} title={square(n)} aria-label={square(n)} aria-current={n === wide ? 'step' : undefined}>{#if n === BEEP_JOINS}<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3v5M2.5 15v6M29.5 15v6" /><rect x="5" y="8" width="22" height="19" rx="5" /><path class="eyes" d="M10 14h4v5h-4zM18 14h4v5h-4z" /></svg>{:else if n === PLANET}<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="9" /><path d="M8.5 21C3 24.5 1 26 2 27.5c2 2.5 27-15 27.5-19C30 6 26 7.5 23 9.3" /></svg>{/if}</li>{/each}</ol>
	<p class="quiet way-says">{t('Board: {0}', square(wide || WIDTHS[0]))}{wide < BEEP_JOINS ? ' · ' + t('Beep joins at {0}', square(BEEP_JOINS)) : ''}{wide < PLANET ? ' · ' + t('A planet at {0}', square(PLANET)) : ''}</p>
	{#if world && now}
		{const w = $derived(world)}
		{const n = $derived(now)}
		{const wider = $derived((w.playing || w.asked || w.next)?.side ?? 0)}
		<section class="block stage">
			<div class="states" style:--mine={hand.ink}>
				<figure><figcaption><b>{t('The board now')}</b> <span class="quiet">{square(w.side)}</span></figcaption><Picture world={w} /></figure>
				{#if wider > w.side}<figure class="next"><figcaption><b>{t('The next board')}</b> <span class="quiet">{square(wider)}</span>{#if sown}<span role="status">{t('Squares left: {0}', left)}</span><Zoom look={near} />{/if}</figcaption>{#if sown || given}{#key plot + cornerOf}<Easel n={HAND} label={t('The next board')} open={Boolean(sown)} paint={paintNext} free={freeNext} put={putNext} pen={penNext} says={(x) => (told = x)} bind:look={near} />{/key}{:else}<div class="ground"><Picture world={w} label={t('The next board')} /></div>{/if}</figure>{/if}
			</div>
			<div>
				<h2>{n.title}</h2>
				<p role="status">{n.says}</p>
				{#if sown}<p class="quiet">{t('The corner of your world. Draw on the new ground, and Pip answers there with up to 5% fewer squares.')}</p><InkPicker /><ShapeMenu table={forNext} bind:says={told} />{/if}
				{#if w.playing}<progress max={w.playing.of} value={w.playing.done} aria-label={n.title}></progress>{/if}
				{#if n.press}<div class="acts"><button class="go main" disabled={opening} onclick={n.act}>{n.press}</button></div>{/if}
				<details><summary>{t('More')}</summary><h3>{t('World {0}', w.id.slice(0, 6))}</h3>{@render about(w, true)}</details>
			</div>
		</section>
	{:else}
		<div class="block draw" style:--mine={hand.ink}>
			<section {@attach stopAt(t('Draw your squares'), t('Press a square to bring it to life, or draw a line. Both boards become part of your world, beside Pip’s squares.'))}>
				<div class="over"><h2>{t('Draw your squares')}</h2><p class="quiet" role="status">{t('{0|square|squares}', drawn)}</p></div>
				<div class="boards">
					<div><h3>{t('The board now')} <span class="quiet">{square(8)}</span></h3><Easel n={8} label={t('The board now')} paint={paintFirst(0)} free={() => true} put={putFirst(0)} pen={(s, b) => first2.pen(0, s, b, mostDrawn[0])} says={(x) => (told = x)} /></div>
					<div class="tools-of"><InkPicker /></div>
					<div class="second"><h3>{t('The next board')} <span class="quiet">{square(16)}</span></h3><Easel n={16} label={t('The next board')} paint={paintFirst(1)} free={() => true} put={putFirst(1)} pen={(s, b) => first2.pen(1, s, b, mostDrawn[1])} says={(x) => (told = x)} /></div>
				</div>
				<p class="quiet small">{game.hand ? t('Pip answers only on the next board: with as many squares as you drew on both, or up to 5% fewer.') : t('Pip gets no more squares than you, and he sees yours only after you have sent them.')}</p>
				<ShapeMenu table={forPlay} bind:says={told} />
			</section>
			<section {@attach stopAt(t('Say how it ends'), t('A right prophecy is worth 10 points. The squares that are left at the end bring more, and most points win.'))}>
				<h3 id="ask">{fair ? t('Your prophecy: how many squares live after 24 generations?') : t('Your prophecy: is anything alive after 24 generations?')}</h3>
				<div class="ends" role="group" aria-labelledby="ask">{#each answers as [is, name] (is)}<button type="button" onclick={() => play(is)} {@attach hint(t('You see the cost first and sign with your wallet. Pip answers in the next block, and then the match plays.'))}>{name}</button>{/each}</div>
				{#if fair}<p class="quiet small">{t('Beside the start: far fewer is less than two thirds, clearly more is over a quarter more.')}</p>{/if}
				<p class="quiet small">{t('A match costs {0} DUKT, which is burned, and the network’s fee. You win points, never coins.', nice(game.mintFee))}{nothing(app.look.balance) ? ' ' + t('A match costs a little, so somebody with test coins has to send you some first.') : ''}</p>
				<div class="acts"><button type="button" onclick={() => open('bring')} {@attach hint(t('For a world you finished in the website’s game. You need the file it saved.'))}>{t('Bring a finished world')}</button></div>
			</section>
		</div>
	{/if}
	{#if own.length}
		<h2>{t('Your worlds')}</h2>
		<ul class="shelf">
			{#each own as w (w.id)}<li><button type="button" aria-pressed={w.id === world?.id} onclick={() => choose(w.id)}><Picture world={w} /><span>{square(w.side)}</span></button></li>{/each}
			<li><button type="button" aria-pressed={!world} onclick={() => choose('new')}><b aria-hidden="true">+</b><span>{t('Begin another world')}</span></button></li>
		</ul>
	{/if}
	{:else if view === 'play'}<p class="quiet">{t('You need a wallet first.')}</p>
	{:else}
		<h2>{t('Help others grow')}</h2>
		<p class="quiet">{t('A bigger board has to develop for {0} times as many generations as the world has lived.', game.times)} {game.mail ? t('From {0} on, each step is about four times as hard to find as the one before, until the board is as wide as a planet: {1}.', square(512), square(PLANET)) + ' ' : ''}{t('Whoever finds one is paid the owner’s fee.')}</p>
		<ul class="list" style="margin-top:12px">{#each others as w (w.id)}{@render card(w)}{:else}<li class="block quiet">{t('Nobody else asks for a bigger board now.')}</li>{/each}</ul>
	{/if}</div>
{/if}

{#if waiting && !film}
	<Dialog title={t('Pip is drawing…')} onclose={() => (waiting = '')}><p class="quiet" role="status">{t('Pip answers in the next block.')}</p></Dialog>
{/if}
{#if beep}<Beep world={beep} onclose={() => { beep = null; beeps++; }} />{/if}
{#if film}<Watch world={film} {me} onclose={() => { film = null; }} />{/if}
{#if form?.is === 'grow' && form.world?.next && game}
	{const w = $derived(form.world)}
	<Form title={t('Grow it')} go={t('Go on')} act={grow(w)} onclose={() => (form = null)}>
		<p><b>{t('You set {0} DUKT aside', nice(form.world.next.fee))}</b></p>
		<p class="quiet">{t('The fee waits on the chain and goes to whoever finds the board. You can close the request and take the fee back until then.')}</p>
		<details><summary>{t('More')}</summary>
		{@render widest(w)}
		<p>{form.world.next.play ? t('The new board is {0}. Some computer has to find squares that go on developing for {1|generation|generations}. Each step is about four times as hard as the one before.', square(form.world.next.side), form.world.next.target) : form.world.next.round > 1 ? t('The board stays {0}. New squares join a quarter of it, and life has to develop for {1|generation|generations} more. The more rounds, the longer the search and the higher the fee.', square(form.world.next.side), form.world.next.target) : form.world.next.round ? t('The new board is {0}. Life on it has to develop for {1|generation|generations}.', square(form.world.next.side), form.world.next.target) : t('The new board is {0}. Life on it has to develop for {1|generation|generations}, {2} times as many as now.', square(form.world.next.side), form.world.next.target, game.times)}</p>
		{#if form.world.next.play}
			<p>{t('The chain then plays the whole board for {0|generation|generations}, a little in every block. The world is wider when that is done.', form.world.next.play)}</p>
			<p class="quiet">{t('On the planet that all validators grow, only its first {0} squares are planted.', square(512))}</p>
		{/if}
		<label class="tick"><input type="checkbox" bind:checked={looks} /><span>{t('My computer looks for it')}</span></label>
		<p class="quiet">{t('Some computer has to find the new board. If yours finds it, the fee comes back to you.')} {#if looks && !w.stake}{t('For that, {0} DUKT is staked behind this world. You can take it back at any time.', nice(game.minStake))}{/if}</p>
		</details>
	</Form>
{:else if form?.is === 'planet' && form.world && game}
	{const w = $derived(form.world)}
	<Form title={t('Open its planet')} go={t('Go on')} act={async () => act({ do: 'ask_planet', world: w.id, name }, t('Now look for your planet'))()} onclose={() => (form = null)}>
		<p>{t('This world opens a planet of {0} in the big world, with continents and oceans. Its board becomes the first land there, and that land is yours.', square(16384))}</p>
		<p class="quiet">{t('You set {0} DUKT aside, and can take it back until the planet opens. Then half is burned, and half goes to Pip’s purse. Your computer looks for the planet. The NFT of the first land costs {1} DUKT, and the network’s fee comes on top. A world opens one planet, once, and lives on as before.', nice(game.planetFee), nice(game.landFee))}</p>
		<label>{t('The planet’s name')}<small>{t('2 to 24 letters. Everyone sees it, and it stays for good')}</small><input bind:value={name} required minlength="2" maxlength="24" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'auto' && form.world?.carries}
	{const w = $derived(form.world)}
	{const k = $derived(form.world.carries)}
	<Form title={k.automatic ? t('Add to the deposit') : t('Let it grow by itself')} go={t('Go on')} act={async () => act({ do: 'automate_world', world: w.id, amount }, k.automatic ? t('Done') : t('It grows by itself now'))()} onclose={() => (form = null)}>
		<p>{t('As soon as your part of the waiting fees covers what growing costs, this world asks for a bigger board. Growing costs {0} DUKT now.', nice(k.cost))} {nothing(k.helps) ? t('Your deposit pays for it.') : t('Pip’s purse gives {0} DUKT of it, and your deposit pays the rest.', nice(k.helps))}</p>
		<p class="quiet">{t('Half of what the world earns refills the deposit. You can pause at any time, and the unused deposit comes back at once. Somebody’s computer still has to find the board.')}</p>
		<label>{t('How many DUKT into the deposit')}<small>{t('In it now: {0}', nice(k.deposit))}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'join' && form.world && game}
	{const w = $derived(form.world)}
	<Form title={w.owner === me ? t('Start the search') : t('Help it grow')} go={t('Go on')} act={join(w)} onclose={() => (form = null)}>
		<p class="quiet">{t('Only who stakes at least {0} DUKT can hand in an answer. You can take it back at any time. A false answer burns {1}% of it, and this program checks each answer before you sign.', nice(game.minStake), game.burned)}</p>
		<label>{t('How many DUKT')}<input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'give' && form.world}
	{const w = $derived(form.world)}
	<Form title={t('Give it away')} go={t('Go on')} act={async () => act({ do: 'give_world', world: w.id, to }, t('Done'))()} onclose={() => (form = null)}>
		<p class="quiet">{t('It then belongs to them, and only they can give it back.')}</p>
		<label>{t('To')}<small>{t('An address that starts with dukat1 or cosmos1')}</small><input bind:value={to} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	</Form>
{:else if form?.is === 'bring' && game}
	<Form title={t('Bring a finished world')} go={t('Go on')} disabled={!saved} act={async () => act({ do: 'bring_world', file: saved?.text }, t('Your world is on the chain'))()} onclose={() => (form = null)}>
		<p class="quiet">{t('In the game, open a finished world and choose “{0}”. Then pick the saved file here.', t('Export world replay'))}</p>
		<label>{t('The saved world')}<input type="file" accept=".json,application/json" onchange={pick} /></label>
		{#if badFile}<p class="wrong" role="alert">{t('This is not a world the game saved.')}</p>{/if}
		{#if saved}
			{const s = $derived(saved)}
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas width="256" height="256" style="width:200px" {@attach (c: HTMLCanvasElement) => paint(c, s.side, (i) => Number(s.end[i]))} role="img" aria-label={t('The board now')}></canvas>
			<p role="status">{saved.words}</p>
		{/if}
		<p class="quiet"><Rich text={t('**Its drawings and your address stay on the chain for good, and everyone can see them.** The NFT costs {0} DUKT, which is burned, and the network’s fee.', nice(game.mintFee))} /></p>
	</Form>
{/if}

<style>
	/* The way to a planet: a road of steps, with Beep and the planet standing on it. */
	.way { list-style: none; padding: 5px 5px 0; display: flex; align-items: center; gap: 5px; }
	.way li { flex: 1; display: grid; place-items: center; height: 12px; background: var(--raise); }
	.way .done { background: var(--go-edge); }
	.way .now { height: 20px; background: var(--here); outline: 2px solid var(--hue); outline-offset: 2px; }
	.way :is(.beep, .planet) { flex: 0 0 38px; height: 38px; }
	.way .planet { border-radius: 50%; }
	.way svg { width: 24px; height: 24px; fill: none; stroke: var(--quiet); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
	.way .beep svg { stroke: var(--beep); }
	.way .beep :global(.eyes) { fill: var(--beep); stroke: none; }
	.way .done svg { stroke: #fff; }
	.way .done :global(.eyes) { fill: #fff; }
	.way .now svg { stroke: var(--ink); }
	.way .now :global(.eyes) { fill: var(--ink); }
	.way-says { margin: 8px 0 18px; }
	.stage, .draw { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 28px; margin-bottom: 28px; align-items: start; }
	.draw { grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); }
	.stage > div:last-child, .draw section { display: grid; gap: 14px; }
	/* Now and next, always both. On the drawing boards a square is as large on one as on the other. */
	.states { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 12px; align-items: start; }
	.states figure:only-child { grid-column: 1 / -1; }
	.states figure { margin: 0; min-width: 0; }
	.states figcaption { display: grid; justify-items: start; gap: 2px; margin-bottom: 6px; }
	.states .next figcaption { grid-template-columns: minmax(0, 1fr) auto; }
	.states .next figcaption :global(.zoom) { grid-area: 1 / 2 / span 3; align-self: end; }
	.states figcaption b { padding: 1px 10px 2px; background: var(--here); color: var(--ink); font-size: .92rem; }
	.states figure + figure b { background: var(--well); color: var(--word); outline: 1px solid var(--rule); outline-offset: -1px; }
	.states figure > :global(canvas), .ground { border: 2px solid var(--rule); }
	.ground { direction: ltr; aspect-ratio: 1; background: repeating-linear-gradient(45deg, var(--well) 0 9px, var(--rule) 9px 10px); }
	.ground :global(canvas) { width: 50%; }
	.boards { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 14px 18px; align-items: start; max-width: 660px; }
	.boards h3 { margin-bottom: 8px; }
	.boards h3 span { display: block; white-space: nowrap; }
	.second { grid-column: 2; grid-row: 1 / span 2; }
	.over { display: flex; justify-content: space-between; align-items: end; gap: 12px; }
	.over p { margin-bottom: 8px; }
	.tools-of { min-width: 0; }
	/* A phone: a square stays as large on both boards, so the tools stand beside the first one. */
	@media (max-width: 599px) {
		.boards { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
		.boards h3 { font-size: 1.15rem; }
		.tools-of { align-self: end; }
		.second { grid-column: 1 / -1; grid-row: auto; }
		.states:has(:global(.open)) { grid-template-columns: 1fr; }
		.states:has(:global(.open)) figure:first-child { width: 45%; }
	}
	.stage progress { appearance: none; width: 100%; height: 18px; border: 0; background: var(--well); outline: 1px solid var(--rule); }
	.stage progress::-webkit-progress-bar { background: var(--well); }
	.stage progress::-webkit-progress-value { background: var(--go-edge); }
	.stage progress::-moz-progress-bar { background: var(--go-edge); }
	.main { min-height: 58px; width: 100%; font-size: 1.15rem; }
	.stage .acts:has(.main) { display: grid; }
	.ends { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9.5rem, 100%), 1fr)); gap: 8px; }
	.ends button { min-height: 60px; background: var(--here); color: var(--ink); }
	.shelf { list-style: none; padding: 0; margin-top: 12px; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
	.shelf button { width: 100%; height: 100%; padding: 10px; display: grid; gap: 8px; align-content: space-between; background: var(--raise); }
	.shelf [aria-pressed='true'] { background: var(--here); color: var(--ink); }
	.shelf b { display: grid; place-items: center; aspect-ratio: 1; font-size: 2.4rem; }
</style>
