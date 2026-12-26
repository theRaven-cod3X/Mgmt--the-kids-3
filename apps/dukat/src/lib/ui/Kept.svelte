<script lang="ts">
	// A world on the chain, on the lantern game's own screen (kept-world.js): how its board looks now, the one thing to do,
	// and the drawing board for every bigger one. The chain is asked again how it looks when the board has changed.
	import { onMount } from 'svelte';
	import { wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { hand } from '#lib/hand.svelte.ts';
	import { keptPage, look, say, type Kept } from '#lib/lanterns.ts';
	import type { OneWorld, World } from '#lib/types.ts';

	let { world, now, next, stage, go, fresh }: { world: World; now: Kept['now']; next: Kept['next']; stage?: number; go: NonNullable<Kept['map']>['go']; fresh: () => void } = $props();

	let place: HTMLElement;
	let screen = $state.raw<ReturnType<typeof keptPage>>();
	let over = $state(0); // how much of the window is not the room's
	onMount(() => {
		app.drawing = true;
		const room = place.closest('.room')!;
		const eye = new ResizeObserver(() => (over = Math.max(0, innerHeight < 480 ? 0 : innerHeight - room.clientHeight)));
		eye.observe(room);
		screen = keptPage({ look, you: hand.ink, t: say, fresh: () => fresh() });
		place.replaceChildren(screen.el);
		return () => {
			app.drawing = false;
			eye.disconnect();
			screen?.stop();
		};
	});
	$effect(() => screen?.recolour(hand.ink));
	const { id, side, generations, walked, settled, lanterns, map } = $derived(world);
	const done = $derived(world.playing?.done);
	$effect(() => screen?.tell({ id, side, lanterns, now, next, stage, map: map && { ...map, go } }));
	const looks = $derived(JSON.stringify([id, side, generations, walked, done, lanterns?.rounds.length]));
	$effect(() => {
		if (!settled || !screen) return;
		const asked = looks;
		wallet<OneWorld>('world', { world: id }).then(
			(got) => asked === looks && screen?.picture(got.id, got),
			() => {} // the board stays empty, and the words beside it say the rest
		);
	});
</script>

<div class="lanterns" style:--over="{over}px" bind:this={place}></div>
