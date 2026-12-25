<script lang="ts">
	// The match against Beep on a copy of a small piece of a wide world. It signs nothing and sends nothing.
	import { onMount } from 'svelte';
	import { wallet, whyNot } from '#lib/api.ts';
	import { answer, BEEP, drawFor, ground, GROUND, held, INK, keep, life, met, put, RUN, SHAPES, WILD, winner, YOU } from '#lib/beep.ts';
	import { bytes } from '#lib/board.ts';
	import { t } from '#lib/tongue.ts';
	import type { World } from '#lib/types.ts';
	import { count, square } from '#lib/words.ts';
	import Dialog from './Dialog.svelte';

	let { world, onclose }: { world: World; onclose: () => void } = $props();
	let canvas: HTMLCanvasElement;
	let start = $state.raw<Uint8Array | null>(null);
	let board = $state.raw<Uint8Array>(new Uint8Array(GROUND * GROUND));
	let left = $state(INK);
	let shape = $state(1);
	let mode = $state<'wait' | 'draw' | 'run' | 'end'>('wait');
	let news = $state('');
	let from = $state.raw({ x: 0, y: 0 });
	let place = 0;
	let turn = 0; // a match that somebody left does not go on
	let undo = $state.raw<[Uint8Array, number][]>([]);
	let at = $state({ x: GROUND >> 1, y: GROUND >> 1, keys: false }); // the square the arrow keys are on
	let joined = $state(true);
	const you = $derived(held(board, YOU));
	const his = $derived(held(board, BEEP));
	const won = $derived(mode === 'end' ? winner(board) : null);
	const title = $derived(won === 'you' ? t('You win') : won === 'beep' ? t('Beep won the round') : won ? t('A draw') : t('Beep wants to play'));
	const says = $derived(won === 'you' ? t('You win. I counted twice.') : won === 'beep' ? t('My squares win. Try again?') : won ? '' : joined ? t('You draw first. I answer.') : t('Nice world. Now I play too.'));

	$effect(() => {
		const g = canvas.getContext('2d');
		if (!g) return;
		const style = getComputedStyle(document.documentElement);
		const colour = (name: string) => style.getPropertyValue(name).trim();
		const c = canvas.width / GROUND;
		g.clearRect(0, 0, canvas.width, canvas.width);
		for (const [who, ink] of [[WILD, '--rule'], [YOU, '--c3'], [BEEP, '--beep']] as const) {
			g.fillStyle = colour(ink);
			board.forEach((v, i) => v === who && g.fillRect((i % GROUND) * c + 1, Math.floor(i / GROUND) * c + 1, c - 1, c - 1));
		}
		if (at.keys && mode === 'draw') {
			g.strokeStyle = colour('--word');
			g.lineWidth = 3;
			g.strokeRect(at.x * c - 2, at.y * c - 2, c + 4, c + 4);
		}
	});

	function begin() {
		turn++;
		if (!start) return;
		[board, left, undo, mode] = [start.slice(), INK, [], 'draw'];
		joined = Boolean(met(world.id)[world.side]);
		news = t('Choose a shape, then press the board.');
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
	function press(x: number, y: number) {
		if (mode !== 'draw') return;
		const next = board.slice();
		const used = put(next, SHAPES[shape].rows, x, y, left);
		if (!used) {
			news = SHAPES[shape].rows.join('').split('#').length - 1 > left ? t('Squares left: {0}', left) : t('Something lives there already. Press a free place.');
			return;
		}
		undo = [...undo, [board, left]];
		[board, left] = [next, left - used];
		news = t('Squares left: {0}', left);
	}
	function point(e: PointerEvent) {
		const r = canvas.getBoundingClientRect();
		const to = (v: number, size: number) => Math.max(0, Math.min(GROUND - 1, Math.floor((v / size) * GROUND)));
		at = { x: to(e.clientX - r.left, r.width), y: to(e.clientY - r.top, r.height), keys: false };
		press(at.x, at.y);
	}
	function key(e: KeyboardEvent) {
		const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
		if (!way && e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		if (!way) return press(at.x, at.y);
		at = { x: (at.x + way[0] + GROUND) % GROUND, y: (at.y + way[1] + GROUND) % GROUND, keys: true };
		news = t('Row {0}, column {1}', at.y + 1, at.x + 1) + '. ' + t('Squares left: {0}', left);
	}
	function forMe() {
		const next = board.slice();
		undo = [...undo, [board, left]];
		left = drawFor(next, left);
		board = next;
		news = t('Squares left: {0}', left);
	}
	function back() {
		const last = undo.at(-1);
		if (!last) return;
		[board, left] = last;
		undo = undo.slice(0, -1);
		news = t('Squares left: {0}', left);
	}
	const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));
	async function run() {
		if (mode !== 'draw' || left === INK) return;
		const mine = ++turn;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		mode = 'run';
		board = answer(board);
		news = t('Generation {0} of {1}', 0, RUN);
		await rest(calm ? 0 : 1300);
		const goes = life(board);
		for (let g = calm ? RUN : 1; g <= RUN; g++) {
			if (mine !== turn) return;
			board = goes.to(g);
			news = t('Generation {0} of {1}', g, RUN);
			if (!calm) await rest(45);
		}
		if (mine !== turn) return;
		mode = 'end';
		news = t('Your world stays as it was.');
		keep(world.id, world.side, winner(board) === 'you');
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
	{#if mode === 'wait' || mode === 'draw'}<p class="quiet">{t('Beep answers with no more squares than you. After {0|generation|generations}, more living squares win.', RUN)}</p>{/if}
	<p class="between both"><span>{t('You')} <b>{count(you)}</b></span><span>{t('Beep')} <b>{count(his)}</b></span></p>
	<div class="tug" style:--mine="var(--c3)" style:--w="{you + his ? (you / (you + his)) * 100 : 50}%"><i></i></div>
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role, a11y_no_noninteractive_tabindex -->
	<canvas width="768" height="768" tabindex="0" bind:this={canvas} role="application" aria-label={t('The board now')} onpointerdown={point} onkeydown={key}></canvas>
	<p role="status" class="news">{news}</p>
	{#if mode === 'draw'}
		<div class="shapes" role="group" aria-label={t('Choose a shape, then press the board.')}>
			{#each SHAPES as s, i (s.name)}
				<button type="button" class="raised" aria-pressed={i === shape} aria-label={i ? t(s.name) : t('{0|square|squares}', 1)} title={i ? t(s.name) : t('{0|square|squares}', 1)} onclick={() => (shape = i)}><span style:--n={s.rows[0].length}>{#each s.rows.join('') as c, k (k)}<i class={{ on: c === '#' }}></i>{/each}</span></button>
			{/each}
		</div>
		<div class="acts tools-of"><button type="button" class="raised" onclick={forMe}>{t('Draw for me')}</button><button type="button" class="raised" disabled={!undo.length} onclick={back}>{t('Undo')}</button><button type="button" class="raised" onclick={() => { place++; void load(); }}>{t('Another place')}</button></div>
	{/if}
	{#if start}<p class="quiet small">{t('A real piece of your world: {0}, from column {1} and row {2}.', square(GROUND), from.x + 1, from.y + 1)}</p>{/if}
	<div class="acts two last">
		{#if mode === 'end'}<button type="button" class="raised" onclick={begin}>{t('Play again')}</button><button type="button" class="go" onclick={onclose}>{t('Done')}</button>
		{:else}<button type="button" class="cancel" onclick={onclose}>{t('Leave')}</button><button type="button" class="go" disabled={mode !== 'draw' || left === INK} onclick={run}>{t('Let it live')}</button>{/if}
	</div>
</Dialog>

<style>
	.says-so { display: flex; gap: 12px; align-items: center; color: var(--beep); font-weight: 800; }
	.both span:first-child { color: var(--c3); }
	.both span:last-child { color: var(--beep); }
	.both b { font-variant-numeric: tabular-nums; }
	canvas { width: min(100%, 38dvh); margin-inline: auto; cursor: crosshair; touch-action: manipulation; }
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
