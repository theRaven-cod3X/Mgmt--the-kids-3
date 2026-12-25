<script lang="ts">
	// A board to draw on, with the mouse, a finger or the keyboard. What it shows and what drawing does is told from outside.
	import { t } from '#lib/tongue.ts';
	import { square } from '#lib/words.ts';
	import { covered } from '#lib/patterns.ts';

	type Props = {
		n: number;
		/** Draws the squares. One is so many dots wide. */
		draw: (ctx: CanvasRenderingContext2D, size: number, colour: (name: string) => string) => void;
		/** The pattern in the hand, or null for single squares. */
		rows?: readonly string[] | null;
		on: (i: number) => boolean;
		put: (squares: number[], to: 0 | 1) => void;
		/** A hand begins to draw. */
		begins?: () => void;
		closed?: boolean;
		/** How much of the window's height other things need. */
		beside?: number;
	};
	let { n, draw, rows = null, on, put, begins, closed = false, beside = 306 }: Props = $props();

	let canvas: HTMLCanvasElement;
	/** The square under the mouse, or the one the arrow keys are on. */
	let at = $state<{ x: number; y: number } | null>(null);
	let line: 0 | 1 | null = null;
	let last: { x: number; y: number } | null = null;

	// Every square is the same whole number of the screen's own dots, so all of them look the same. Only where that would
	// leave a wide board tiny, it is drawn a little larger and shrunk to the room there is.
	let wide = $state(0);
	let high = $state(0);
	let dots = $state(1);
	const room = $derived(Math.min(wide, Math.max(240, high - beside)));
	const whole = $derived(Math.floor((room * dots) / n));
	const size = $derived(Math.max(2, whole));

	$effect(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const style = getComputedStyle(document.documentElement);
		const colour = (name: string) => style.getPropertyValue(name);
		canvas.width = canvas.height = size * n;
		draw(ctx, size, colour);
		if (size > 5) {
			ctx.fillStyle = colour('--raise');
			for (let i = 1; i < n; i++) {
				ctx.fillRect(i * size, 0, 1, canvas.height);
				ctx.fillRect(0, i * size, canvas.width, 1);
			}
		}
		if (!at || closed) return;
		ctx.globalAlpha = 0.6;
		ctx.fillStyle = colour('--word');
		for (const i of rows ? covered(rows, at.x, at.y, n) : [at.y * n + at.x]) ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
		ctx.globalAlpha = 1;
	});

	function under(e: PointerEvent) {
		const box = canvas.getBoundingClientRect();
		const [x, y] = [Math.floor(((e.clientX - box.left) / box.width) * n), Math.floor(((e.clientY - box.top) / box.height) * n)];
		return x >= 0 && y >= 0 && x < n && y < n ? { x, y } : null;
	}
	function press(x: number, y: number) {
		if (closed) return;
		begins?.();
		if (rows) return put(covered(rows, x, y, n), 1);
		line = on(y * n + x) ? 0 : 1;
		last = { x, y };
		put([y * n + x], line);
	}
	function down(e: PointerEvent) {
		const p = under(e);
		if (!p || e.button) return;
		canvas.setPointerCapture(e.pointerId);
		press(p.x, p.y);
	}
	function move(e: PointerEvent) {
		const p = under(e);
		if (p?.x !== at?.x || p?.y !== at?.y) at = p;
		if (line === null || !p || !last) return;
		// A fast hand skips squares, so all between the two are drawn.
		const steps = Math.max(Math.abs(p.x - last.x), Math.abs(p.y - last.y));
		if (!steps) return;
		const from = last;
		put(Array.from({ length: steps }, (_, i) => Math.round(from.y + ((p.y - from.y) * (i + 1)) / steps) * n + Math.round(from.x + ((p.x - from.x) * (i + 1)) / steps)), line);
		last = p;
	}
	function key(e: KeyboardEvent) {
		if (closed || e.ctrlKey || e.altKey) return;
		const go = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
		if (go) {
			const from = at ?? { x: n >> 1, y: n >> 1 };
			at = { x: (from.x + go[0] + n) % n, y: (from.y + go[1] + n) % n };
		} else if (e.key === ' ' || e.key === 'Enter') {
			if (at) press(at.x, at.y);
			line = null;
		} else return;
		e.preventDefault();
	}
</script>

<svelte:window bind:innerHeight={high} bind:devicePixelRatio={dots} />
<div bind:clientWidth={wide}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
	<canvas bind:this={canvas} tabindex="0" role="application" aria-label={t('The board, {0}.', square(n)) + (closed ? '' : ' ' + t('The arrow keys move, and the space bar draws.'))} style="touch-action:none;cursor:{closed ? 'default' : 'crosshair'};width:{whole < 2 ? room : (size * n) / dots}px;{whole < 2 ? 'image-rendering:auto' : ''}"
		onpointerdown={down} onpointermove={move} onpointerup={() => (line = null)} onpointercancel={() => (line = null)} onpointerleave={() => (at = null)} onblur={() => (at = null)} onkeydown={key}></canvas>
</div>
