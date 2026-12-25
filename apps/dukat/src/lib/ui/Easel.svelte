<script lang="ts">
	// A board to draw on, with a finger, a mouse or the keyboard. Whoever puts it on the page says what lies on it.
	import { onMount } from 'svelte';
	import { easel, hand, type Look, type Shape } from '#lib/hand.svelte.ts';
	import { t } from '#lib/tongue.ts';

	type Props = {
		n: number;
		label: string;
		/** Paints what lies there. It is called again when anything it reads has changed. */
		paint: (g: CanvasRenderingContext2D, cell: number, colour: (name: string) => string) => void;
		free?: (squares: number[]) => boolean;
		put?: (squares: number[]) => void;
		pen?: (squares: number[], first: boolean) => void;
		says?: (words: string) => void;
		open?: boolean;
		around?: boolean;
		/** A small board that comes to the front when it is pressed. */
		onfront?: () => void;
		/** What it draws with, if not with what the menu gives. */
		held?: Shape;
		/** How close the look is, for the two buttons beside the title. */
		look?: Look;
	};
	let { n, label, paint, free = () => false, put = () => {}, pen = () => {}, says = () => {}, open = true, around = false, onfront, held, look = $bindable() }: Props = $props();
	let canvas: HTMLCanvasElement;
	let board: ReturnType<typeof easel> | null = $state.raw(null);
	const small = () => getComputedStyle(canvas).getPropertyValue('--small').trim() === '1';
	onMount(() => {
		board = easel(canvas, {
			n, // svelte-ignore state_referenced_locally
			around, // svelte-ignore state_referenced_locally
			hold: () => held ?? hand.shape,
			ink: () => hand.ink,
			open: () => open && !small(),
			paint: (g, cell) => {
				const style = getComputedStyle(document.documentElement);
				paint(g, cell, (name) => style.getPropertyValue(name).trim());
			},
			free: (squares) => free(squares),
			put: (squares) => put(squares),
			pen: (squares, first) => pen(squares, first),
			zoomed: (level, most) => (look = { level, most, zoom: board!.zoom }),
			tells: (x, y) => {
				onfront?.();
				says(t('Row {0}, column {1}', y + 1, x + 1));
			}
		});
		board.zoom(0);
	});
	$effect(() => board?.draw());
	function first() {
		if (onfront && small()) onfront();
	}
</script>

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role, a11y_no_noninteractive_tabindex -->
<canvas width="768" height="768" tabindex={open ? 0 : -1} bind:this={canvas} role={open ? 'application' : 'img'} aria-label={label} class={[open && 'open']} onpointerdowncapture={first}></canvas>

<style>
	canvas { display: block; width: 100%; aspect-ratio: 1; border: 2px solid var(--rule); background: var(--well); user-select: none; -webkit-user-select: none; }
	.open { cursor: crosshair; touch-action: none; }
	canvas:focus-visible { outline: 3px solid var(--hue); outline-offset: 2px; }
</style>
