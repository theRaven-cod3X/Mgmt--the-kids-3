<script lang="ts">
	// A world's whole life, from its first game through every bigger board and every later round.
	import { onMount } from 'svelte';
	import { wallet, whyNot } from '#lib/api.ts';
	import { colourOf, paint, replay, SOLVERS, stagesOf, Walk, WIDER, type Place } from '#lib/board.ts';
	import { Tune } from '#lib/music.ts';
	import { PIP_CELL } from '#lib/rules.ts';
	import type { Film } from '#lib/types.ts';
	import { count, square } from '#lib/words.ts';
	import Dialog from './Dialog.svelte';
	import Views from './Views.svelte';

	let { world, me, onclose }: { world: Film; me?: string; onclose: () => void } = $props();
	const m = $derived(world.match);
	const mine = $derived(m?.player === me);
	const says: Record<string, string> = { lives: 'Life goes on', dies: 'It dies out' };
	const title = $derived(!m ? 'World ' + world.id.slice(0, 6) : m.winner === 'draw' ? 'A draw' : m.winner === 'pip' ? 'Pip wins' : mine ? 'You win' : 'The player wins');
	const color = $derived(colourOf(world));
	// The first part runs to the widest board. After that each round is a part, asked for when it is wanted.
	const parts = $derived(world.rounds ?? 0);
	let shown = $state.raw<{ film: Film; part: number } | null>(null);
	const part = $derived(shown?.part ?? 0);
	const walk = $derived(new Walk(stagesOf(shown?.film ?? world, part), color));
	const moments = $derived(replay(walk.stages));
	let trouble = $state('');
	let asking = $state(false);
	async function openPart(next: number, run: boolean) {
		pause();
		asking = true;
		trouble = '';
		try {
			const film = next ? await wallet<Film>('film', { world: world.id, round: next + WIDER }) : world;
			show(0);
			shown = { film, part: next };
			if (closed) return;
			if (run) play();
			else show(moments.length - 1);
		} catch (e) {
			trouble = whyNot(e);
		} finally {
			asking = false;
		}
	}
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	let closed = false;

	let canvas: HTMLCanvasElement;
	let at = $state(0);
	/** A generation there is no picture of, that somebody walked to. */
	let off = $state.raw<Place | null>(null);
	let playing = $state(false);
	let clock: ReturnType<typeof setTimeout>;
	const VIEWS: { is: 'now' | 'heat'; name: string }[] = [{ is: 'now', name: 'Living squares' }, { is: 'heat', name: 'Heat map' }];
	let view = $state<'now' | 'heat'>('now');

	const place = $derived<Place>(off ?? moments[at]);
	const part1 = $derived(off ? 1 : (moments[at].part ?? 1));
	const heat = $derived(view === 'heat' ? walk.heat(place) : null);
	const cells = $derived(heat ? heat.who : walk.at(place));
	const words = $derived(walk.words(place, part1 < 1));
	const has = $derived.by(() => {
		const all = [0, 0, 0, 0, 0, 0];
		for (const c of cells) all[c]++;
		return all;
	});
	const sides = $derived(
		[
			{ c: color, who: mine ? 'You' : 'The player', is: true },
			{ c: PIP_CELL, who: 'Pip', is: Boolean(m || world.grown?.length) },
			{ c: SOLVERS, who: 'Solvers', is: Boolean(world.grown?.some((g) => !g.own)) || parts > 0 }
		].filter((s) => s.is)
	);
	const every = $derived(walk.stages[place.stage].generations[1] || 1);
	const atEnd = $derived(!walk.onward(place, 1));

	$effect(() => {
		const { side } = walk.stages[place.stage];
		paint(canvas, side, (i) => cells[i], part1, heat ? (i) => heat.strong[i] : undefined);
	});
	function show(i: number) {
		off = null;
		at = i;
	}
	function play() {
		playing = true;
		clock = setTimeout(() => {
			if (at < moments.length - 1) show(at + 1);
			if (at < moments.length - 1) play();
			else if (part < parts) openPart(part + 1, true);
			else playing = false;
		}, moments[at].stay);
	}
	function pause() {
		clearTimeout(clock);
		playing = false;
	}
	function toggle() {
		if (playing) return pause();
		if (atEnd) show(0);
		play();
	}
	/** One generation on or back, whether or not there is a picture of it. */
	function one(step: 1 | -1) {
		pause();
		const to = walk.onward(place, step);
		if (!to) return;
		const t = walk.stages[to.stage].generations[walk.picture(to)];
		at = moments.findIndex((x) => x.stage === to.stage && x.generation === t);
		off = to;
	}
	// ---------- its tune ----------
	let tune = $state.raw<Tune | null>(null);
	let mute = $state('');
	function sing() {
		if (tune) {
			tune.end();
			tune = null;
			return;
		}
		try {
			tune = new Tune(() => ({ cells, n: walk.stages[place.stage].side }));
		} catch {
			mute = 'This computer gives the app no sound.';
		}
	}
	// Who asked for less motion sees the end, and can start it.
	onMount(() => {
		if (still()) show(moments.length - 1);
		else play();
		return () => {
			closed = true;
			pause();
			tune?.end();
		};
	});
</script>

<Dialog {title} {onclose}>
	{#if parts}
		<label>Part of its life<select value={part} disabled={asking} onchange={(e) => openPart(Number(e.currentTarget.value), !still())}>
			{#each { length: parts + 1 } as _, i (i)}<option value={i}>{i ? `Round ${count(i + 1)}` : `From the match to ${square(512)}`}</option>{/each}
		</select></label>
	{/if}
	<div style="text-align:center"><Views label="What to show" all={VIEWS} now={view} pick={(v) => (view = v)} /></div>
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas class="film" width="512" height="512" bind:this={canvas} role="img" aria-label="The life of world {world.id.slice(0, 6)}"></canvas>
	<p class="sides">{#each sides as s (s.c)}<span><i style="background:var(--c{s.c})"></i>{s.who} <b>{count(has[s.c])}</b></span>{/each}</p>
	<p class="quiet generation">{asking ? 'Working out this round.' : words}</p>
	{#if trouble}<p class="wrong" role="alert">{trouble}</p>{/if}
	<div class="walk">
		<button type="button" class="raised" onclick={() => one(-1)} disabled={!walk.onward(place, -1)} aria-label="One generation back">‹</button>
		<input type="range" min="0" max={moments.length - 1} value={at} oninput={(e) => { pause(); show(Number(e.currentTarget.value)); }} aria-label="Moment in the life of this world" aria-valuetext={words} />
		<button type="button" class="raised" onclick={() => one(1)} disabled={atEnd} aria-label="One generation on">›</button>
	</div>
	{#if heat}<p class="quiet small">Each square has the colour of who held it longest on this board. The stronger the colour, the longer it was alive{every > 1 ? `, counted once in ${count(every)} generations` : ''}.</p>{/if}
	{#if m}
		<div class="score">
			<div><b>{m.points ?? 0}</b>{mine ? 'You' : 'The player'}<p class="quiet small">“{says[m.guess]}”</p></div>
			<div><b>{m.pip_points ?? 0}</b>Pip<p class="quiet small">“{says[m.pip_guess]}”</p></div>
		</div>
		<p class="quiet small">{m.lived ? 'Life went on.' : 'It died out.'} A right prophecy is worth 10 points, and the squares left share 10 more. Up to 5 go to {mine ? 'you' : 'the player'} for how much of {mine ? 'your' : 'their'} own life survived. Points are not coins.</p>
	{/if}
	{#if world.grown?.length}<p class="quiet small">On a bigger board the chain keeps which squares live, not whose they are. Their colours follow the game’s own rule: a new square takes the colour of most of its parents.</p>{/if}
	{#if world.side > 512}<p class="quiet small">This shows its life up to {square(512)}. The chain plays the wider boards itself, and the picture beside the world shows how they look now.</p>{/if}
	{#if tune}<p class="quiet small">From left to right, every column is a moment. A square high up is a high note, and every side has its own voice.</p>{/if}
	{#if mute}<p class="wrong" role="alert">{mute}</p>{/if}
	<div class="acts three"><button type="button" class="raised" aria-pressed={Boolean(tune)} onclick={sing}>{tune ? 'Stop the tune' : 'Play its tune'}</button><button type="button" class="raised" onclick={toggle}>{playing ? 'Pause' : atEnd ? 'Watch again' : 'Play'}</button><button class="go" onclick={onclose}>Done</button></div>
</Dialog>
