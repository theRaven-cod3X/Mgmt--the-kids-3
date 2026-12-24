<script lang="ts">
	// A world's whole life, from its first game through every bigger board.
	import { onMount } from 'svelte';
	import { life } from '#lib/board.ts';
	import type { Film } from '#lib/types.ts';
	import Dialog from './Dialog.svelte';

	let { world, me, onclose }: { world: Film; me?: string; onclose: () => void } = $props();
	const m = $derived(world.match);
	const mine = $derived(m?.player === me);
	const says: Record<string, string> = { lives: 'Life goes on', dies: 'It dies out' };
	const title = $derived(!m ? 'World ' + world.id.slice(0, 6) : m.winner === 'draw' ? 'A draw' : m.winner === 'pip' ? 'Pip wins' : mine ? 'You win' : 'The player wins');
	const moments = $derived(life(world));

	let canvas: HTMLCanvasElement;
	let at = $state(0);
	let playing = $state(false);
	let clock: ReturnType<typeof setTimeout>;

	$effect(() => moments[at].draw(canvas));
	function play() {
		playing = true;
		clock = setTimeout(() => {
			if (at < moments.length - 1) at++;
			if (at < moments.length - 1) play();
			else playing = false;
		}, moments[at].stay);
	}
	function pause() {
		clearTimeout(clock);
		playing = false;
	}
	function toggle() {
		if (playing) return pause();
		if (at === moments.length - 1) at = 0;
		play();
	}
	// Who asked for less motion sees the end, and can start it.
	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) at = moments.length - 1;
		else play();
		return pause;
	});
</script>

<Dialog {title} {onclose}>
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas class="film" width="512" height="512" bind:this={canvas} role="img" aria-label="The life of world {world.id.slice(0, 6)}"></canvas>
	<p class="quiet generation">{moments[at].words}</p>
	<input type="range" min="0" max={moments.length - 1} value={at} oninput={(e) => { pause(); at = Number(e.currentTarget.value); }} aria-label="Moment in the life of this world" aria-valuetext={moments[at].words} />
	{#if m}
		<div class="score">
			<div><b>{m.points ?? 0}</b>{mine ? 'You' : 'The player'}<p class="quiet small">“{says[m.guess]}”</p></div>
			<div><b>{m.pip_points ?? 0}</b>Pip<p class="quiet small">“{says[m.pip_guess]}”</p></div>
		</div>
		<p class="quiet small">{m.lived ? 'Life went on.' : 'It died out.'} A right prophecy is worth 10 points, and the squares left share 10 more. Up to 5 go to {mine ? 'you' : 'the player'} for how much of {mine ? 'your' : 'their'} own life survived. Points are not coins.</p>
	{/if}
	{#if world.grown?.length}<p class="quiet small">On a bigger board the chain keeps which squares live, not whose they are. Their colours follow the game’s own rule: a new square takes the colour of most of its parents.</p>{/if}
	<div class="acts two"><button type="button" class="raised" onclick={toggle}>{playing ? 'Pause' : at === moments.length - 1 ? 'Watch again' : 'Play'}</button><button class="go" onclick={onclose}>Done</button></div>
</Dialog>
