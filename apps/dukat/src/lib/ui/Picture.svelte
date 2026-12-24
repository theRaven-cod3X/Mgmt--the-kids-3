<script lang="ts">
	// A world as it looks now. The board changes only when the world grows, so it is asked for once.
	import { wallet } from '#lib/api.ts';
	import { alive, bytes, paint } from '#lib/board.ts';
	import type { OneWorld, World } from '#lib/types.ts';
	let { world }: { world: World } = $props();
	let canvas: HTMLCanvasElement;
	const { id, side, generations, settled } = $derived(world);

	$effect(() => {
		if (!settled) return;
		void generations;
		const n = side;
		wallet<OneWorld>('world', { world: id }).then(
			(got) => {
				if (!canvas) return;
				const cells = bytes(got.board);
				const last = n === 32 ? got.boards?.at(-1) : undefined;
				paint(canvas, n, (i) => (last ? Number(last[i]) : alive(cells, i) ? 3 : 0));
			},
			() => {} // the picture stays empty, and the words beside it say the rest
		);
	});
</script>

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
<canvas width="256" height="256" bind:this={canvas} role="img" aria-label="The board now"></canvas>
