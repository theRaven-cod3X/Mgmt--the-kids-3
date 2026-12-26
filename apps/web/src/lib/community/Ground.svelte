<script module lang="ts">
	import { GROUND, groundIn, kindsOf, lampsIn } from '#lib/game/world-seed.ts';

	// The colours of the ground, as in the game (SOIL in public/shared-world.js).
	const SOIL = ['#0A1F38', '#12385C', '#5A5238', '#22593F', '#174632', '#454A5C', '#6A7488'].map(
		(colour) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16))
	);
	const STEP = { 8: 0, 16: 1, 32: 2, 64: 3, 128: 4, 256: 5 };
	export type Board = keyof typeof STEP;

	/** Paints the untouched ground of a world, with its lanterns, on a board of `side` squares. */
	function paint(canvas: HTMLCanvasElement, world: number, side: Board) {
		const g = canvas.getContext('2d');
		if (!g) return;
		const kinds = kindsOf(groundIn(world), new Uint8Array(GROUND * GROUND), side);
		const dots = new ImageData(side, side);
		kinds.forEach((kind, i) => dots.data.set([...SOIL[kind], 255], i * 4));
		canvas.width = canvas.height = side;
		g.putImageData(dots, 0, 0);
		g.fillStyle = '#FFE08A';
		const wide = Math.max(1, Math.round(side / 48));
		for (const lamp of lampsIn(world, STEP[side])) {
			g.fillRect((lamp % side) - (wide >> 1), Math.floor(lamp / side) - (wide >> 1), wide, wide);
		}
	}
	/** Paints a finished ground that came with a shared world. */
	function copy(canvas: HTMLCanvasElement, picture: string) {
		const g = canvas.getContext('2d'), side = Math.sqrt(picture.length);
		if (!g || !Number.isInteger(side)) return;
		const dots = new ImageData(side, side);
		[...picture].forEach((kind, i) => dots.data.set([...(SOIL[Number(kind)] ?? SOIL[0]), 255], i * 4));
		canvas.width = canvas.height = side;
		g.putImageData(dots, 0, 0);
	}
</script>

<script lang="ts">
	// The ground of a lantern world. It is worked out from the world's code, when it comes into view.
	let { world, side = 256, picture }: { world: number; side?: Board; picture?: string } = $props();
	let canvas: HTMLCanvasElement | undefined = $state();

	$effect(() => {
		const [on, which, wide, finished] = [canvas, world, side, picture];
		if (!on) return;
		const seen = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			seen.disconnect();
			if (finished) copy(on, finished);
			else paint(on, which, wide);
		}, { rootMargin: '200px' });
		seen.observe(on);
		return () => seen.disconnect();
	});
</script>

<canvas bind:this={canvas} width={side} height={side} aria-hidden="true"></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		background: #0a1f38;
		image-rendering: pixelated;
	}
</style>
