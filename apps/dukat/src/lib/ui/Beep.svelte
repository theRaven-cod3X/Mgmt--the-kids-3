<script lang="ts">
	// The match against Beep on a copy of a small piece of a wide world, or for practice on a ready piece without a world. It signs nothing and sends nothing.
	import { onMount } from 'svelte';
	import { wallet, whyNot } from '#lib/api.ts';
	import { ahead, BEEP, drawFor, DRAWS, ground, GROUND, held, INK, join, keep, met, NEXT, onward, PIP, readyGround, RUN, WILD, winner, YOU } from '#lib/beep.ts';
	import { bytes } from '#lib/board.ts';
	import { hand, lines, type Look, type Table } from '#lib/hand.svelte.ts';
	import { trimmed } from '#lib/patterns.ts';
	import { t } from '#lib/tongue.ts';
	import type { World } from '#lib/types.ts';
	import { count, square } from '#lib/words.ts';
	import Dialog from './Dialog.svelte';
	import Easel from './Easel.svelte';
	import ShapeMenu from './ShapeMenu.svelte';
	import Zoom from './Zoom.svelte';

	let { world, onclose }: { world?: World; onclose: () => void } = $props();
	type Side = 'now' | 'next';
	const none: Uint8Array = new Uint8Array(GROUND * GROUND);
	let start = $state.raw<Uint8Array | null>(null);
	// The two boards. "later" is where the player drew on the next one, which otherwise follows from the first.
	let boards = $state.raw({ now: none, next: none, later: none, left: { now: INK, next: INK } });
	let draw = $state(0);
	let mode = $state<'wait' | 'draw' | 'run' | 'end'>('wait');
	let news = $state('');
	let from = $state.raw({ x: 0, y: 0 });
	let place = 0;
	let turn = 0; // a match that somebody left does not go on
	let undo = $state.raw<(typeof boards)[]>([]);
	let told = $state(''); // beside the shapes
	let joined = $state(true);
	let front = $state<Side>('now'); // on a phone this board is large, and the other small beside the shapes
	const looks = $state<{ now?: Look; next?: Look }>({});
	const you = $derived(held(boards.now, YOU));
	const drew = $derived(boards.left.now < INK || boards.left.next < INK);
	const sides = $derived([{ who: t('You'), has: you, ink: hand.ink }, { who: t('Pip'), has: held(boards.now, PIP), ink: 'var(--c4)' }, { who: t('Beep'), has: held(boards.now, BEEP), ink: 'var(--beep)' }]);
	const won = $derived(mode === 'end' ? winner(boards.now) : null);
	const title = $derived(won === 'you' ? t('You win') : won === 'pip' ? t('Pip wins') : won === 'beep' ? t('Beep won the round') : won ? t('A draw') : t('Beep wants to play'));
	const says = $derived(won === 'you' ? t('You win. I counted twice.') : won === 'beep' ? t('My squares win. Try again?') : won || mode === 'run' ? '' : joined ? t('You draw first. I answer.') : t('Nice world. Now I play too.'));

	const paint = (board: Uint8Array) => (g: CanvasRenderingContext2D, c: number, colour: (name: string) => string) => {
		for (const [who, ink] of [[WILD, '#8C8791'], [YOU, hand.ink], [PIP, colour('--c4')], [BEEP, colour('--beep')]] as const) {
			g.fillStyle = ink;
			board.forEach((v, i) => v === who && g.fillRect((i % GROUND) * c + 1, Math.floor(i / GROUND) * c + 1, c - 1, c - 1));
		}
		lines(g, GROUND, colour('--rule'));
	};

	/** The next draw, on the board as it is now. */
	function again(board: Uint8Array) {
		draw++;
		[boards, undo, mode] = [{ now: board, next: ahead(board), later: none, left: { now: INK, next: INK } }, [], 'draw'];
		front = 'now';
		looks.now?.zoom(0);
		looks.next?.zoom(0);
		news = '';
		told = t('Choose a shape, then press the board.');
	}
	function begin() {
		turn++;
		if (!start) return;
		draw = 0;
		joined = !world || Boolean(met(world.id)[world.side]);
		again(start);
	}
	/** Puts the player's squares on one of the boards. */
	function lay(side: Side, squares: number[]) {
		const left = { ...boards.left, [side]: boards.left[side] - squares.length };
		const board = boards[side].slice();
		for (const i of squares) board[i] = YOU;
		if (side === 'now') {
			const plain = ahead(board); // what the first board becomes has changed, and squares on the next one can lose their place
			const later = boards.later.map((v, i) => (v && !plain[i] ? 1 : 0));
			boards = { now: board, next: join(plain, later, YOU), later, left: { ...left, next: INK - held(later, 1) } };
		} else {
			const later = boards.later.slice();
			for (const i of squares) later[i] = 1;
			boards = { ...boards, next: board, later, left };
		}
	}
	async function load() {
		const mine = place;
		if (!world) {
			start = readyGround(mine);
			return begin();
		}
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
	const free = (side: Side) => (squares: number[]) => squares.length <= boards.left[side] && squares.every((i) => !boards[side][i]);
	const put = (side: Side) => (squares: number[]) => {
		if (!free(side)(squares)) return void (told = squares.length > boards.left[side] ? leftOn(side) : t('Something lives there already. Press a free place.'));
		told = '';
		undo = [...undo, boards];
		lay(side, squares);
	};
	const pen = (side: Side) => (squares: number[], first: boolean) => {
		const open = squares.filter((i) => !boards[side][i]).slice(0, boards.left[side]);
		if (!open.length) return void (first && (told = boards.left[side] ? t('Something lives there already. Press a free place.') : leftOn(side)));
		if (first) [undo, told] = [[...undo, boards], ''];
		lay(side, open);
	};
	const table: Table = {
		most: INK,
		zooms: true,
		undo: () => {
			const last = undo.at(-1);
			if (last) [boards, undo] = [last, undo.slice(0, -1)];
		},
		canUndo: () => undo.length > 0,
		forMe: () => {
			undo = [...undo, boards];
			for (const side of ['now', 'next'] as const) {
				const [was, board] = [boards[side], boards[side].slice()];
				drawFor(board, boards.left[side]);
				lay(side, [...board.keys()].filter((i) => board[i] && !was[i]));
			}
		},
		keep: () => trimmed(boards.now.map((v) => (v === YOU ? 1 : 0)), GROUND)
	};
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
		news = t('Pip and Beep have drawn on the next board.');
		await rest(calm ? 0 : 1600);
		for (let g = calm ? RUN : 1; g <= RUN; g++) {
			if (mine !== turn) return;
			live(g);
			if (!calm) await rest(45);
		}
		if (mine !== turn) return;
		if (draw < DRAWS) return again(boards.now);
		mode = 'end';
		news = world ? t('Your world stays as it was.') : '';
		if (world) keep(world.id, world.side, winner(boards.now) === 'you');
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
	{#if mode === 'wait' || mode === 'draw'}<p class="quiet">{t('Pip and Beep draw only on the next board, each with up to 5% fewer squares than you. After {0|generation|generations}, the most living squares win.', DRAWS * RUN)}</p>{/if}
	<ul class="sides">{#each sides as s (s.who)}<li style:--ink={s.ink} style:flex-grow={1 + (6 * s.has) / Math.max(1, held(boards.now, YOU) + held(boards.now, PIP) + held(boards.now, BEEP))}>{s.who} <b>{count(s.has)}</b></li>{/each}</ul>
	<div class={['arena', (mode === 'run' || mode === 'end') && 'plays']}>
		<div class="pair">
			{#each [['now', t('The board now')], ['next', t('The next board')]] as const as [side, name] (side)}
				<figure class={[side === front && 'front']}>
					<figcaption><b>{name}</b>{#if mode === 'draw'}<span>{leftOn(side)}</span><Zoom look={looks[side]} />{/if}</figcaption>
					<Easel n={GROUND} label={name} around open={mode === 'draw'} paint={paint(boards[side])} free={free(side)} put={put(side)} pen={pen(side)} says={(x) => (told = x)} onfront={() => (front = side)} bind:look={looks[side]} />
				</figure>
			{/each}
		</div>
		<p role="status" class="news">{news || (mode === 'draw' ? t('Draw {0} of {1}', draw, DRAWS) : '')}</p>
		{#if mode === 'draw'}
			<div class="tools"><ShapeMenu {table} bind:says={told} />{#if draw === 1 && !drew}<button type="button" class="raised" onclick={() => { place++; void load(); }}>{t('Another place')}</button>{/if}</div>
		{/if}
	</div>
	{#if !world}<p class="quiet small">{t('A practice match on a ready board. You need no wallet, and nothing is kept or sent.')}</p>
	{:else if start}<p class="quiet small">{t('A real piece of your world: {0}, from column {1} and row {2}.', square(GROUND), from.x + 1, from.y + 1)}</p>{/if}
	<div class="acts two last">
		{#if mode === 'end'}<button type="button" class="raised" onclick={begin}>{t('Play again')}</button><button type="button" class="go" onclick={onclose}>{t('Done')}</button>
		{:else}<button type="button" class="raised" onclick={onclose}>{t('Leave')}</button><button type="button" class="go" disabled={mode !== 'draw' || !drew} onclick={run}>{t('Let it live')}</button>{/if}
	</div>
</Dialog>

<style>
	.says-so { display: flex; gap: 12px; align-items: center; color: var(--beep); font-weight: 800; }
	.sides { list-style: none; padding: 0; display: flex; gap: 3px; font-variant-numeric: tabular-nums; }
	.sides li { flex: 1 1 0; min-width: max-content; padding: 4px 8px; border-top: 8px solid var(--ink); background: var(--well); transition: flex-grow .3s; }
	/* Now and next, always both. */
	.arena { display: grid; gap: 12px; }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
	figure { margin: 0; display: grid; gap: 6px; align-content: start; justify-items: center; min-width: 0; }
	figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; width: min(100%, 46dvh); font-variant-numeric: tabular-nums; }
	figure :global(canvas) { width: min(100%, 46dvh); }
	.tools { display: grid; gap: 8px; min-width: 0; }
	.news { text-align: center; font-weight: 750; }
	/* A phone: one board is large enough to press, and the other stays in view beside the news. */
	@media (max-width: 599px) and (min-height: 481px) {
		.arena { grid-template-columns: 124px minmax(0, 1fr); align-items: center; gap: 10px 14px; }
		.pair { display: contents; }
		.front, .tools { grid-column: 1 / -1; }
		.front { order: 1; }
		figure:not(.front), .news { order: 2; }
		.tools { order: 3; }
		.front figcaption, .front :global(canvas) { width: min(100%, 50dvh); }
		figure:not(.front) :global(canvas) { --small: 1; cursor: pointer; border-color: var(--hue); }
		figure:not(.front) figcaption :global(span) { display: none; }
	}
	.last { position: sticky; bottom: 0; padding-block: 10px 0; background: var(--ground); }
</style>
