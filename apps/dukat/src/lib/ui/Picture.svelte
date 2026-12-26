<script lang="ts">
	// A world as it looks now, in the colours of who holds the squares. It is asked for again when the board has changed.
	import { wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { paint, sidesOf } from '#lib/board.ts';
	import { hand } from '#lib/hand.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import type { OneWorld, World } from '#lib/types.ts';
	let { world, label = t('The board now') }: { world: World; label?: string } = $props();
	let canvas: HTMLCanvasElement;
	const { id, side, generations, walked, settled } = $derived(world);
	const done = $derived(world.playing?.done);
	const mine = $derived(world.owner === app.me?.address ? hand.ink : '');

	$effect(() => {
		if (!settled) return;
		void [side, generations, walked, done];
		const ink = mine;
		wallet<OneWorld>('world', { world: id }).then(
			(got) => {
				const { now, points } = got;
				if (!canvas) return;
				if (points) {
					// A point stands for up to 1,024 squares, and few of them live at once.
					const [{ lives, whose }, color] = [sidesOf(got), got.lanterns?.color || got.match?.color || 3];
					paint(canvas, 512, (i) => (whose[i] === 1 ? color : whose[i]), 1, (i) => Math.min(1, 0.15 + Math.sqrt(lives[i] / 100)), ink, { beep: Boolean(got.lanterns), world: got, side: got.side });
				} else if (now) paint(canvas, got.side, (i) => Number(now[i]), 1, undefined, ink, { beep: Boolean(got.lanterns), world: got });
			},
			() => {} // the picture stays empty, and the words beside it say the rest
		);
	});
</script>

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
<canvas class="board-night" width="256" height="256" bind:this={canvas} role="img" aria-label={label}></canvas>
