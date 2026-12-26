<script lang="ts">
	// The lantern game, with the page it was made on around it (lantern-page.js). The chain chooses its
	// world ("begin" signs for that), and without a wallet one can practise. "finish" takes a game that was played to the end, and says whether it is on the chain: then a new one begins.
	import { onMount } from 'svelte';
	import { app } from '#lib/app.svelte.ts';
	import { hand } from '#lib/hand.svelte.ts';
	import { lanternPage, look, say, type Played, type State } from '#lib/lanterns.ts';
	import { play } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import type { Begun } from '#lib/types.ts';

	let { finish, begun, begin }: { finish?: (game: Played) => Promise<boolean>; begun?: Begun; begin?: () => Promise<Begun | undefined> } = $props();

	let place: HTMLElement;
	let game = $state.raw<ReturnType<typeof lanternPage>>();
	let over = $state(0); // how much of the window is not the room's
	let counted = -1; // the finished rounds that the quests know of

	function deeds({ rounds, won }: State) {
		if (counted < 0 || rounds.length < counted) counted = rounds.length; // the game as it was found, or another one
		if (rounds.length === counted) return;
		counted = rounds.length;
		const last = counted === 6;
		if (won) for (const deed of ['round_pip', 'round_beep', ...(last ? ['round_last'] : [])]) play.did(deed);
		if (last) play.did('planet_round');
		if (last && rounds.every((r) => r === 'both')) play.did('clean_game');
	}
	onMount(() => {
		app.drawing = true;
		const room = place.closest('.room')!;
		const eye = new ResizeObserver(() => (over = Math.max(0, innerHeight < 480 ? 0 : innerHeight - room.clientHeight)));
		eye.observe(room);
		game = lanternPage({ look, place: 'dukat-lanterns', you: hand.ink, t: say, onState: deeds, finish: finish && { label: t('Put this world on the chain'), press: finish },
			chain: begin && { begun, begin, words: { sign: t('Sign to begin. That transaction and its block choose the animal, the lanterns, and how Pip and Beep draw.'), begin: t('Begin on the chain'), practise: t('Practise first'), chosen: t('The chain chose this world.'), practice: t('A practice game. It stays on this device.'),
				plans: [t('Beep chases your squares.'), t('Beep goes for the lanterns.'), t('Beep spreads over the whole board.'), t('Beep goes after Pip.')], fewer: t('He draws fewer squares than usual.'), more: t('He draws more squares than usual.') } } });
		place.replaceChildren(game.el);
		return () => {
			app.drawing = false;
			eye.disconnect();
			game?.stop();
		};
	});
	$effect(() => game?.recolour(hand.ink));
	$effect(() => game?.tell(begun));
</script>

<div class="lanterns" style:--over="{over}px" bind:this={place}></div>
