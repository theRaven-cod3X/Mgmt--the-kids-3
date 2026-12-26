<script lang="ts">
	// A moving picture of whole squares. It rests while nobody sees it, and stands still for whoever wants less motion.
	import { play } from '#lib/play.svelte.ts';
	import { alone, ANIMALS, parade, stroll, type Animal } from '#lib/animals.ts';
	import { brush, type Brush } from '#lib/pixels.ts';
	import { SCENES, type SceneName } from '#lib/scenes.ts';

	type Props = {
		name: SceneName | 'parade' | 'stroll' | Animal;
		/** How high it is, in its own squares, and how wide one of them is on the screen. */
		high?: number;
		dot?: number;
		/** The step or the age that it shows. The clock begins anew with each. */
		at?: number;
		of?: number;
		walks?: boolean;
		/** Lies over something else, so that it has no edge of its own. */
		over?: boolean;
	};
	let { name, high = 40, dot = 3, at = 0, of, walks = false, over = false }: Props = $props();

	const EACH = 90;
	/** How many squares a picture needs from side to side. On a phone its squares are smaller instead. */
	const wide = $derived(name === 'journey' ? 190 : 108);
	/** A moment in which every picture has something to show. */
	const STILL = 2300;
	const draw = (b: Brush) => (name === 'parade' ? parade(b) : name === 'stroll' ? stroll(b) : name in SCENES ? SCENES[name as SceneName](b, at, of) : alone(b, name as Animal, walks));

	function scene(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d')!;
		const calm = !play.kept.moving || matchMedia('(prefers-reduced-motion: reduce)').matches;
		const began = performance.now();
		void at;
		let seen = false;
		const paint = () => {
			const each = over || (ANIMALS as readonly string[]).includes(name) ? dot : Math.min(dot, Math.max(1, canvas.clientWidth / wide));
			const [w, h] = [Math.max(1, Math.round(canvas.clientWidth / each)), Math.max(high, Math.round(canvas.clientHeight / each))];
			if (canvas.width !== w) canvas.width = w;
			if (canvas.height !== h) canvas.height = h;
			ctx.clearRect(0, 0, w, h);
			// Two pictures of one animal, or the same one on two pages, do not have to agree, so each counts for itself.
			draw(brush(ctx, w, h, calm ? STILL : performance.now() - began));
		};
		const size = new ResizeObserver(paint);
		size.observe(canvas);
		if (calm) return () => size.disconnect();
		const eye = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
		eye.observe(canvas);
		const clock = setInterval(() => seen && !document.hidden && paint(), EACH);
		return () => (clearInterval(clock), eye.disconnect(), size.disconnect());
	}
</script>

<canvas class={['scene', over && 'over', name === 'journey' && 'journey']} height={high} style:height="{high * dot}px" {@attach scene} aria-hidden="true"></canvas>

<style>
	.scene {
		display: block;
		width: 100%;
		aspect-ratio: auto;
		background: #0b1030;
		image-rendering: pixelated;
		clip-path: var(--steps);
	}
	@media (max-width: 860px) {
		.journey {
			max-height: 116px;
		}
	}
	.over {
		position: absolute;
		inset: 0;
		background: none;
		clip-path: none;
	}
</style>
