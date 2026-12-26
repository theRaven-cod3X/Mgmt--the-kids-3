<script lang="ts">
	// The lantern game, the same as on the website. It runs in this window alone and needs no wallet. "finish" takes a game
	// that was played to the end, and says whether it is on the chain: then a new one begins.
	import { onMount } from 'svelte';
	import { hand } from '#lib/hand.svelte.ts';
	import { freshWorld, gameAsText, placeAsText, placeFrom, say, sharedWorld, WORLDS, type SharedState } from '#lib/lanterns.ts';
	import { play } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';

	type Played = NonNullable<ReturnType<typeof gameAsText>>;
	let { finish }: { finish?: (game: Played) => Promise<boolean> } = $props();

	const PLACE = 'dukat-lanterns'; // the game that is being played, kept by this window
	let room: HTMLElement | null;
	let game = $state.raw<ReturnType<typeof sharedWorld>>();
	let now: SharedState | null = null;
	let counted = 0; // the finished rounds that the quests know of

	function keep() {
		if (!now || now.mode === 'think' || now.mode === 'watch') return;
		try {
			localStorage.setItem(PLACE, placeAsText(now));
		} catch {
			// No room: the game lasts until the window is closed.
		}
	}
	function deeds({ rounds, won }: SharedState) {
		if (rounds.length < counted) counted = 0; // another game
		if (rounds.length === counted) return;
		counted = rounds.length;
		const last = counted === 6;
		if (won) for (const deed of ['round_pip', 'round_beep', ...(last ? ['round_last'] : [])]) play.did(deed);
		if (last) play.did('planet_round');
		if (last && rounds.every((r) => r === 'both')) play.did('clean_game');
	}
	function begin() {
		game?.stop();
		const state = placeFrom(localStorage.getItem(PLACE)) ?? freshWorld(Math.floor(Math.random() * WORLDS));
		counted = state.rounds.length;
		game = sharedWorld({
			view: 'adults',
			t: say,
			you: hand.ink,
			calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
			state,
			onState(next) {
				now = next;
				deeds(next);
				keep();
			},
			finish(done) {
				const played = finish && gameAsText(done);
				if (!played) return null;
				return {
					label: t('Put this world on the chain'),
					press: async () => {
						if (!(await finish(played))) return;
						localStorage.removeItem(PLACE);
						now = null;
						if (room) begin(); // else the world itself is on the page now
					}
				};
			}
		});
		room?.replaceChildren(game.el);
	}
	onMount(() => {
		begin();
		addEventListener('pagehide', keep);
		return () => {
			removeEventListener('pagehide', keep);
			keep();
			game?.stop();
		};
	});
	$effect(() => game?.recolour(hand.ink));
</script>

<div class="lanterns" bind:this={room}></div>

<style>
	/* The game takes this window's colours and buttons. */
	.lanterns :global(.shared-world) { --sw-room: min(100dvh, 900px); --sw-peek: 0px; --pl-here: var(--here); --pl-raise: var(--raise); --pl-word: var(--word); --pl-ground: var(--ground); max-width: none; }
	.lanterns :global(canvas.sw-shape) { width: auto; height: auto; aspect-ratio: auto; }
	.lanterns :global(.sw-go) { background: var(--go); color: var(--ink); }
	.lanterns :global(.sw-look[aria-disabled='true']) { opacity: 1; color: var(--quiet); }
</style>
