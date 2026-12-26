<script lang="ts">
	// A world's whole life, from its first game through every bigger board and every later round.
	import { onMount } from 'svelte';
	import { wallet, whyNot } from '#lib/api.ts';
	import { colourOf, paint, replay, SOLVERS, stagesOf, Walk, WIDER, type Place } from '#lib/board.ts';
	import { cameTo } from '#lib/lanterns.ts';
	import { hand } from '#lib/hand.svelte.ts';
	import { Tune } from '#lib/music.ts';
	import { PIP_CELL } from '#lib/rules.ts';
	import { t } from '#lib/tongue.ts';
	import type { Film } from '#lib/types.ts';
	import { count, square } from '#lib/words.ts';
	import Dialog from './Dialog.svelte';
	import Views from './Views.svelte';

	let { world, me, onclose }: { world: Film; me?: string; onclose: () => void } = $props();
	const m = $derived(world.match);
	const played = $derived(world.lanterns);
	const mine = $derived((m ?? played)?.player === me);
	const says: Record<string, string> = { few: t('Far fewer'), same: t('About as many'), more: t('Clearly more'), lives: t('Life goes on'), dies: t('It dies out') }; // the last two are from before the chain's version "fairer-pip"
	const title = $derived(!m ? t('World {0}', world.id.slice(0, 6)) : m.winner === 'draw' ? t('A draw') : m.winner === 'pip' ? t('Pip wins') : mine ? t('You win') : t('The player wins'));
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
	const VIEWS: { is: 'now' | 'heat'; name: string }[] = [{ is: 'now', name: t('Living squares') }, { is: 'heat', name: t('Heat map') }];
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
	const others = $derived(Boolean(world.grown?.some((g) => !g.own)) || parts > 0);
	const sides = $derived(
		[
			{ c: color, who: mine ? t('You') : t('The player'), is: true },
			{ c: PIP_CELL, who: t('Pip'), is: Boolean(m || world.grown?.length) },
			{ c: SOLVERS, who: played ? t('Beep') : t('Solvers'), is: Boolean(played) || others }
		].filter((s) => s.is)
	);
	const inkOf = (c: number) => (c < 4 && mine ? hand.ink : c === SOLVERS && played ? 'var(--beep)' : `var(--c${c})`);
	const every = $derived(walk.stages[place.stage].generations[1] || 1);
	const atEnd = $derived(!walk.onward(place, 1));

	$effect(() => {
		const { side } = walk.stages[place.stage];
		paint(canvas, side, (i) => cells[i], part1, heat ? (i) => heat.strong[i] : undefined, mine ? hand.ink : '', { beep: Boolean(played), middle: walk.stages[place.stage + 1]?.game, world: heat ? undefined : world });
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
		const drawn = walk.stages[to.stage].generations[walk.picture(to)];
		at = moments.findIndex((x) => x.stage === to.stage && x.generation === drawn);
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
			mute = t('This computer gives the app no sound.');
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
		<label>{t('Part of its life')}<select value={part} disabled={asking} onchange={(e) => openPart(Number(e.currentTarget.value), !still())}>
			{#each { length: parts + 1 } as _, i (i)}<option value={i}>{i ? t('Round {0}', i + 1) : square(played ? 8 : 32) + ' – ' + square(512)}</option>{/each}
		</select></label>
	{/if}
	<div style="text-align:center"><Views label={t('View')} all={VIEWS} now={view} pick={(v) => (view = v)} /></div>
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas class="film board-night" width="512" height="512" bind:this={canvas} role="img" aria-label={t('World {0}', world.id.slice(0, 6))}></canvas>
	<p class="sides">{#each sides as s (s.c)}<span><i style="background:{inkOf(s.c)}"></i>{s.who} <b>{count(has[s.c])}</b></span>{/each}</p>
	<p class="quiet generation">{asking ? t('Working out this round.') : words}</p>
	{#if trouble}<p class="wrong" role="alert">{trouble}</p>{/if}
	<div class="walk">
		<button type="button" class="raised" onclick={() => one(-1)} disabled={!walk.onward(place, -1)} aria-label={t('One generation back')}>‹</button>
		<input type="range" min="0" max={moments.length - 1} value={at} oninput={(e) => { pause(); show(Number(e.currentTarget.value)); }} aria-label={t('Moment in the life of this world')} aria-valuetext={words} />
		<button type="button" class="raised" onclick={() => one(1)} disabled={atEnd} aria-label={t('One generation on')}>›</button>
	</div>
	{#if heat}<p class="quiet small">{t('Each square has the colour of who held it longest on this board. The stronger the colour, the longer it was alive.')}{every > 1 ? ' ' + t('Counted once in {0|generation|generations}.', every) : ''}</p>{/if}
	{#if m}
		<div class="score">
			<div><b>{m.points ?? 0}</b>{mine ? t('You') : t('The player')}<p class="quiet small">{says[m.guess]}</p></div>
			<div><b>{m.pip_points ?? 0}</b>{t('Pip')}<p class="quiet small">{says[m.pip_guess]}</p></div>
		</div>
		<p class="quiet small"><b>{m.lived ? t('Life goes on') : t('It dies out')}</b> · {t('A right prophecy is worth 10 points, and the squares left share 10 more.')} {m.guess === 'lives' || m.guess === 'dies' ? t('Up to 5 go to whoever drew against Pip, for how much of their own life survived.') : t('Each side gets up to 5 for how much of its own life survived.')} {t('Points are not coins.')}</p>
	{/if}
	{#if played}<p class="quiet small">{cameTo(played)}</p>{/if}
	{#if (world.grown?.length ?? 0) > (played?.rounds.length ?? 0)}<p class="quiet small">{played ? t('Their colours follow the game’s own rule: a new square takes the colour of most of its parents.') : t('On a bigger board the chain keeps which squares live, not whose they are. Their colours follow the game’s own rule: a new square takes the colour of most of its parents.')}</p>{/if}
	{#if world.side > 512}<p class="quiet small">{t('This shows its life up to {0}. The chain plays the wider boards itself, and the picture beside the world shows how they look now.', square(512))}</p>{/if}
	{#if tune}<p class="quiet small">{t('From left to right, every column is a moment. A square high up is a high note, and every side has its own voice.')}</p>{/if}
	{#if mute}<p class="wrong" role="alert">{mute}</p>{/if}
	<div class="acts three"><button type="button" class="raised" aria-pressed={Boolean(tune)} onclick={sing}>{tune ? t('Stop the tune') : t('Play its tune')}</button><button type="button" class="raised" onclick={toggle}>{playing ? t('Pause it') : atEnd ? t('Watch again') : t('Play it')}</button><button class="go" onclick={onclose}>{t('Done')}</button></div>
</Dialog>
