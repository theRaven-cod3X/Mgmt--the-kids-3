<script lang="ts">
	// The match against Beep on a copy of a small piece of a wide world. It signs nothing and sends nothing.
	import { onMount } from 'svelte';
	import { wallet, whyNot } from '#lib/api.ts';
	import { ahead, BEEP, drawFor, DRAWS, ground, GROUND, held, INK, join, keep, met, NEXT, onward, put, RUN, SHAPES, WILD, winner, YOU } from '#lib/beep.ts';
	import { bytes } from '#lib/board.ts';
	import { t } from '#lib/tongue.ts';
	import type { World } from '#lib/types.ts';
	import { count, square } from '#lib/words.ts';
	import Dialog from './Dialog.svelte';

	let { world, onclose }: { world: World; onclose: () => void } = $props();
	type Side = 'now' | 'next';
	const none: Uint8Array = new Uint8Array(GROUND * GROUND);
	const canvas = $state<Record<Side, HTMLCanvasElement | null>>({ now: null, next: null });
	let start = $state.raw<Uint8Array | null>(null);
	// The two boards. "later" is where the player drew on the next one, which otherwise follows from the first.
	let boards = $state.raw({ now: none, next: none, later: none, left: { now: INK, next: INK } });
	let draw = $state(0);
	let shape = $state(1);
	let mode = $state<'wait' | 'draw' | 'run' | 'end'>('wait');
	let news = $state('');
	let from = $state.raw({ x: 0, y: 0 });
	let place = 0;
	let turn = 0; // a match that somebody left does not go on
	let undo = $state.raw<(typeof boards)[]>([]);
	let at = $state({ side: 'now' as Side, x: GROUND >> 1, y: GROUND >> 1, keys: false }); // the square the arrow keys are on
	let joined = $state(true);
	let front = $state<Side>('now'); // on a phone this board is large, and the other small beside the shapes
	const you = $derived(held(boards.now, YOU));
	const drew = $derived(boards.left.now < INK || boards.left.next < INK);
	const his = $derived(held(boards.now, BEEP));
	const won = $derived(mode === 'end' ? winner(boards.now) : null);
	const title = $derived(won === 'you' ? t('You win') : won === 'beep' ? t('Beep won the round') : won ? t('A draw') : t('Beep wants to play'));
	const says = $derived(won === 'you' ? t('You win. I counted twice.') : won === 'beep' ? t('My squares win. Try again?') : won ? '' : joined ? t('You draw first. I answer.') : t('Nice world. Now I play too.'));

	function paint(host: HTMLCanvasElement | null, board: Uint8Array, keys: boolean) {
		const g = host?.getContext('2d');
		if (!host || !g) return;
		const style = getComputedStyle(document.documentElement);
		const colour = (name: string) => style.getPropertyValue(name).trim();
		const c = host.width / GROUND;
		g.clearRect(0, 0, host.width, host.width);
		for (const [who, ink] of [[WILD, '--rule'], [YOU, '--c3'], [BEEP, '--beep']] as const) {
			g.fillStyle = colour(ink);
			board.forEach((v, i) => v === who && g.fillRect((i % GROUND) * c + 1, Math.floor(i / GROUND) * c + 1, c - 1, c - 1));
		}
		if (keys) {
			g.strokeStyle = colour('--word');
			g.lineWidth = 3;
			g.strokeRect(at.x * c - 2, at.y * c - 2, c + 4, c + 4);
		}
	}
	$effect(() => {
		for (const side of ['now', 'next'] as const) paint(canvas[side], boards[side], at.keys && at.side === side && mode === 'draw');
	});

	/** The next draw, on the board as it is now. */
	function again(board: Uint8Array) {
		draw++;
		[boards, undo, mode] = [{ now: board, next: ahead(board), later: none, left: { now: INK, next: INK } }, [], 'draw'];
		front = 'now';
		news = t('Choose a shape, then press the board.');
	}
	function begin() {
		turn++;
		if (!start) return;
		draw = 0;
		joined = Boolean(met(world.id)[world.side]);
		again(start);
	}
	/** Draws on one of the boards with "how", which gives how many squares are left. */
	function drawOn(side: Side, how: (board: Uint8Array, left: number) => number) {
		const { left } = boards;
		const board = boards[side].slice();
		if (side === 'now') {
			const spare = how(board, left.now);
			const plain = ahead(board); // what the first board becomes has changed, and squares on the next one can lose their place
			const later = boards.later.map((v, i) => (v && !plain[i] ? 1 : 0));
			boards = { now: board, next: join(plain, later, YOU), later, left: { now: spare, next: INK - held(later, 1) } };
		} else {
			const spare = how(board, left.next);
			const later = boards.later.map((v, i) => (v || (board[i] && !boards.next[i]) ? 1 : 0));
			boards = { ...boards, next: board, later, left: { ...left, next: spare } };
		}
	}
	async function load() {
		const mine = place;
		news = t('Reading…');
		try {
			const got = await wallet<{ x: number; y: number; board: string }>('ground', { world: world.id, round: mine });
			if (mine !== place) return;
			start = ground(bytes(got.board));
			from = got;
			begin();
		} catch (e) {
			news = whyNot(e);
		}
	}
	const leftOn = (side: Side) => t('Squares left: {0}', boards.left[side]);
	function press(side: Side, x: number, y: number) {
		if (mode !== 'draw') return;
		const { rows } = SHAPES[shape];
		const left = boards.left[side];
		if (!put(boards[side].slice(), rows, x, y, left)) {
			news = rows.join('').split('#').length - 1 > left ? leftOn(side) : t('Something lives there already. Press a free place.');
			return;
		}
		undo = [...undo, boards];
		drawOn(side, (board, ink) => ink - put(board, rows, x, y, ink));
		news = leftOn(side);
	}
	function point(e: PointerEvent, side: Side) {
		const host = e.currentTarget as HTMLElement;
		if (getComputedStyle(host).getPropertyValue('--small').trim() === '1') return void (front = side); // a small board first becomes the large one
		const r = host.getBoundingClientRect();
		const to = (v: number, size: number) => Math.max(0, Math.min(GROUND - 1, Math.floor((v / size) * GROUND)));
		at = { side, x: to(e.clientX - r.left, r.width), y: to(e.clientY - r.top, r.height), keys: false };
		press(side, at.x, at.y);
	}
	function key(e: KeyboardEvent, side: Side) {
		const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
		if (!way && e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		front = side;
		if (!way) return press(side, at.x, at.y);
		at = { side, x: (at.x + way[0] + GROUND) % GROUND, y: (at.y + way[1] + GROUND) % GROUND, keys: true };
		news = t('Row {0}, column {1}', at.y + 1, at.x + 1) + '. ' + leftOn(side);
	}
	function forMe() {
		undo = [...undo, boards];
		drawOn('now', drawFor);
		drawOn('next', drawFor);
	}
	function back() {
		const last = undo.at(-1);
		if (!last) return;
		boards = last;
		undo = undo.slice(0, -1);
	}
	const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));
	async function run() {
		if (mode !== 'draw' || !drew) return;
		const mine = ++turn;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const all = onward(boards.now, boards.later, INK - boards.left.now);
		const live = (g: number) => {
			boards = { ...boards, now: all[g], next: all[Math.min(RUN, g + NEXT)] };
			news = t('Generation {0} of {1}', (draw - 1) * RUN + g, DRAWS * RUN);
		};
		mode = 'run';
		front = 'now';
		live(0);
		await rest(calm ? 0 : 1300);
		for (let g = calm ? RUN : 1; g <= RUN; g++) {
			if (mine !== turn) return;
			live(g);
			if (!calm) await rest(45);
		}
		if (mine !== turn) return;
		if (draw < DRAWS) return again(boards.now);
		mode = 'end';
		news = t('Your world stays as it was.');
		keep(world.id, world.side, winner(boards.now) === 'you');
	}
	onMount(() => {
		void load();
		return () => {
			turn++;
			place = -1;
		};
	});
</script>

<Dialog {title} {onclose}>
	{#if says}<p class="says-so"><svg viewBox="0 0 32 32" width="40" height="40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M16 3v5M11.5 22.5h9M2.5 15v6M29.5 15v6" /><circle cx="16" cy="3.5" r="2" /><rect x="5" y="8" width="22" height="19" rx="5" /><path fill="currentColor" stroke="none" d="M10 14h4v5h-4zM18 14h4v5h-4z" /></svg><span>“{says}”</span></p>{/if}
	{#if mode === 'wait' || mode === 'draw'}<p class="quiet">{t('Beep answers with no more squares than you. After {0|generation|generations}, more living squares win.', DRAWS * RUN)} {t('You both draw three times on two boards. The next board is 24 generations later.')}</p>{/if}
	<p class="between both"><span>{t('You')} <b>{count(you)}</b></span><span>{t('Beep')} <b>{count(his)}</b></span></p>
	<div class="tug" style:--mine="var(--c3)" style:--w="{you + his ? (you / (you + his)) * 100 : 50}%"><i></i></div>
	<div class={['arena', (mode === 'run' || mode === 'end') && 'plays']}>
	<div class="pair">
		{#each [['now', t('The board now')], ['next', t('The next board')]] as const as [side, name] (side)}
			<figure class={[side === front && 'front']}>
				<figcaption><b>{name}</b>{#if mode === 'draw'}<span>{leftOn(side)}</span>{/if}</figcaption>
				<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role, a11y_no_noninteractive_tabindex -->
				<canvas width="768" height="768" tabindex="0" bind:this={canvas[side]} role="application" aria-label={name} onpointerdown={(e) => point(e, side)} onkeydown={(e) => key(e, side)}></canvas>
			</figure>
		{/each}
	</div>
	<div class="told">{#if mode === 'draw'}<p class="quiet small">{t('Draw {0} of {1}', draw, DRAWS)}</p>{/if}<p role="status" class="news">{news}</p></div>
	{#if mode === 'draw'}
		<div class="hand">
		<div class="shapes" role="group" aria-label={t('Choose a shape, then press the board.')}>
			{#each SHAPES as s, i (s.name)}
				<button type="button" class="raised" aria-pressed={i === shape} aria-label={i ? t(s.name) : t('{0|square|squares}', 1)} title={i ? t(s.name) : t('{0|square|squares}', 1)} onclick={() => (shape = i)}><span style:--n={s.rows[0].length}>{#each s.rows.join('') as c, k (k)}<i class={{ on: c === '#' }}></i>{/each}</span></button>
			{/each}
		</div>
		<div class="acts tools-of"><button type="button" class="raised" onclick={forMe}>{t('Draw for me')}</button><button type="button" class="raised" disabled={!undo.length} onclick={back}>{t('Undo')}</button><button type="button" class="raised" onclick={() => { place++; void load(); }}>{t('Another place')}</button></div>
		</div>
	{/if}
	</div>
	{#if start}<p class="quiet small">{t('A real piece of your world: {0}, from column {1} and row {2}.', square(GROUND), from.x + 1, from.y + 1)}</p>{/if}
	<div class="acts two last">
		{#if mode === 'end'}<button type="button" class="raised" onclick={begin}>{t('Play again')}</button><button type="button" class="go" onclick={onclose}>{t('Done')}</button>
		{:else}<button type="button" class="raised" onclick={onclose}>{t('Leave')}</button><button type="button" class="go" disabled={mode !== 'draw' || !drew} onclick={run}>{t('Let it live')}</button>{/if}
	</div>
</Dialog>

<style>
	.says-so { display: flex; gap: 12px; align-items: center; color: var(--beep); font-weight: 800; }
	.both span:first-child { color: var(--c3); }
	.both span:last-child { color: var(--beep); }
	.both b { font-variant-numeric: tabular-nums; }
	/* Now and next, always both. */
	.arena { display: grid; gap: 12px; }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
	figure { margin: 0; display: grid; gap: 6px; align-content: start; justify-items: center; }
	figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 10px; width: min(100%, 42dvh); font-variant-numeric: tabular-nums; }
	canvas { width: min(100%, 42dvh); cursor: crosshair; touch-action: manipulation; }
	.told { text-align: center; }
	.hand { display: grid; gap: 10px; }
	/* A phone: one board is large enough to press, and the other stays in view beside the shapes. */
	@media (max-width: 599px) and (min-height: 481px) {
		.arena { grid-template-columns: 124px minmax(0, 1fr); align-items: start; gap: 10px 14px; }
		.pair { display: contents; }
		.front, .told { grid-column: 1 / -1; }
		.front { order: 1; }
		.told { order: 2; }
		figure:not(.front), .hand { order: 3; }
		.front :is(figcaption, canvas) { width: min(100%, 46dvh); }
		figure:not(.front) canvas { --small: 1; cursor: pointer; border: 2px solid var(--hue); }
		.hand .shapes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
		.plays figure:not(.front) { grid-column: 1 / -1; justify-self: center; width: min(56%, 26dvh); }
	}
	canvas:focus-visible { outline: 3px solid var(--hue); outline-offset: 2px; }
	.news { text-align: center; font-weight: 750; }
	.shapes { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
	.shapes button { min-height: 52px; padding: 4px; }
	.shapes span { direction: ltr; display: grid; grid-template-columns: repeat(var(--n), 7px); gap: 1px; }
	.shapes i { width: 7px; height: 7px; }
	.shapes .on { background: var(--c3); }
	.shapes [aria-pressed='true'] { background: var(--here); }
	.shapes [aria-pressed='true'] .on { background: var(--ink); }
	:global(dialog .acts.tools-of) { grid-template-columns: repeat(auto-fit, minmax(9em, 1fr)); }
	.last { position: sticky; bottom: 0; padding-block: 10px 0; background: var(--ground); }
</style>
