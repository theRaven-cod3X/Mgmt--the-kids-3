<script lang="ts">
	// A world as a moving picture: its life from the first game to now, over and over, in at most half a minute.
	// Where it is follows from the clock, so it goes on while another room is open.
	import { wallet } from '#lib/api.ts';
	import { colourOf, paint, replay, stagesOf } from '#lib/board.ts';
	import { t } from '#lib/tongue.ts';
	import type { Film, World } from '#lib/types.ts';
	let { world }: { world: World } = $props();
	let canvas: HTMLCanvasElement;
	let film = $state.raw<Film | null>(null);
	let seen = $state(false);
	const { id, generations } = $derived(world);
	const FRAMES = 240;

	// Only what is in view is fetched and moves.
	$effect(() => {
		const eye = new IntersectionObserver((all) => (seen = all[all.length - 1].isIntersecting));
		eye.observe(canvas);
		return () => eye.disconnect();
	});
	$effect(() => {
		if (!seen || film?.generations === generations) return;
		let old = false;
		wallet<Film>('film', { world: id }).then((got) => old || (film = got), () => {}); // the frame stays empty, and the words below it say the rest
		return () => (old = true);
	});
	const stages = $derived(film ? stagesOf(film) : []);
	const moments = $derived.by(() => {
		const all = replay(stages);
		const every = Math.ceil(all.length / FRAMES);
		return all.filter((m, i) => m.part || i % every === 0 || i === all.length - 1);
	});
	$effect(() => {
		if (!seen || !moments.length) return;
		const [PACE, STAY] = [110, 3000];
		const last = moments.length - 1;
		const show = (at: number) => {
			const m = moments[at];
			const { side, generations: known, picture } = stages[m.stage];
			const cells = picture(known.indexOf(m.generation));
			paint(canvas, side, (i) => cells[i], m.part, undefined, '', { beep: Boolean(film?.lanterns), middle: stages[m.stage + 1]?.game, world: film ?? undefined });
		};
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return show(last);
		}
		let clock: ReturnType<typeof setTimeout>;
		const go = () => {
			const now = Date.now() % (last * PACE + STAY);
			const at = Math.min(last, Math.floor(now / PACE));
			show(at);
			clock = setTimeout(go, at === last ? last * PACE + STAY - now : PACE - (now % PACE));
		};
		go();
		return () => clearTimeout(clock);
	});
</script>

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
<canvas class="board-night" width="256" height="256" bind:this={canvas} role="img" aria-label={t('The life of the world, from its first game to now')}></canvas>
