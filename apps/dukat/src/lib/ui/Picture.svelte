<script lang="ts">
	// A world as it looks now, in the colours of who holds the squares. The board changes only when the world grows, so it is asked for once.
	import { wallet } from '#lib/api.ts';
	import { paint } from '#lib/board.ts';
	import { t } from '#lib/tongue.ts';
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
				const now = got.now;
				if (canvas && now) paint(canvas, n, (i) => Number(now[i]));
			},
			() => {} // the picture stays empty, and the words beside it say the rest
		);
	});
</script>

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
<canvas width="256" height="256" bind:this={canvas} role="img" aria-label={t('The board now')}></canvas>
