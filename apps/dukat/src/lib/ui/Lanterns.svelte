<script lang="ts">
	// The lantern game, with the page it was made on around it (lantern-page.js). With a wallet it is played on the
	// chain ("table" signs, sends and waits), and without one it can be practised.
	import { onMount } from 'svelte';
	import { app } from '#lib/app.svelte.ts';
	import { hand } from '#lib/hand.svelte.ts';
	import { lanternPage, look, say, type Chain, type Round, type State } from '#lib/lanterns.ts';
	import { play } from '#lib/play.svelte.ts';
	import { coins, t } from '#lib/tongue.ts';
	import type { Begun } from '#lib/types.ts';

	/** "round" is a board of a world that is there, whose lanterns are to be played now. "ended" hears if the wallet did not sign for it. */
	let { begun, table, costs = '', round, ended = () => {} }: { begun?: Begun; table?: Omit<Chain, 'begun' | 'words'>; costs?: string; round?: Round; ended?: () => void } = $props();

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
		game = lanternPage({ look, place: 'dukat-lanterns', you: hand.ink, t: say, onState: deeds,
			chain: table && { ...table, begun, words: { sign: t('Sign once to begin. After that every drawing, every answer of Pip and Beep, and every new board is its own transaction, and the next block decides the chance.'), cost: costs,
				begin: t('Begin on the chain'), practise: t('Practise first'), chosen: t('The chain chose this world.'), chosenRound: t('The chain chose these squares of your world, and its lanterns.'), practice: t('A practice game. It stays on this device.'),
				choosing: t('The next block chooses your world.'), waits: t('The next block decides the chance.'), elsewhere: t('This game was begun on another computer, and its key is there. Play on there, or end it and begin a new one here.'),
				leave: t('End this game'), again: t('Try again'), keep: t('Put this world on the chain'), price: coins,
				plans: [t('Beep chases your squares.'), t('Beep goes for the lanterns.'), t('Beep spreads over the whole board.'), t('Beep goes after Pip.')], fewer: t('He draws fewer squares than usual.'), more: t('He draws more squares than usual.') } } });
		place.replaceChildren(game.el);
		if (round && !begun?.on) void game.round(round).then((begins) => begins || ended());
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
