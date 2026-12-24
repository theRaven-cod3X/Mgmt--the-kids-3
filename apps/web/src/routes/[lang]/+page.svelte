<script lang="ts">
	// PROOF PAGE, not a screen of the game: test/web-words.test.js refuses a release that lists it.
	// A first page that proves the parts work together: words in each language, Tailwind,
	// Bits UI and the game's own rules. Its sentences are ones the game already says, so every
	// translation comes over from public/i18n.js. The real screens move here one at a time.
	import Action from '#lib/ui/Action.svelte';
	import { address, languageName, locales, pageLanguage } from '#lib/i18n/languages.ts';
	import { population, step } from '#lib/game/life.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const SIDE = 5;
	const blinker = () => {
		const cells = new Uint8Array(SIDE * SIDE);
		for (const i of [11, 12, 13]) cells[i] = 2;
		return cells;
	};
	let board: Uint8Array = $state(blinker());
	let generation = $state(0);
	const alive = $derived(population(board));

	function next() {
		board = step(board, SIDE);
		generation += 1;
	}
</script>

<svelte:head><title>Pip the Bot</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-4">
	<h1 class="text-2xl font-bold">Pip the Bot</h1>
	<p>There is always a next generation.</p>

	<section id="game" class="flex flex-col items-center gap-3">
		<div class="grid grid-cols-5 gap-1" dir="ltr" data-testid="board">
			{#each board as cell, i (i)}
				<span class="size-8 rounded {cell ? 'bg-go' : 'bg-white/10'}"></span>
			{/each}
		</div>
		<p aria-live="polite" data-testid="count">Generation {generation}: {alive} cells alive.</p>
		<Action kind="go" onclick={next}>Next</Action>
	</section>

	<!-- No fetching ahead here: opening a language is the visitor's choice, not the pointer's. -->
	<nav class="flex flex-wrap gap-2" aria-label="Language" data-sveltekit-preload-data="off">
		{#each locales as locale (locale)}
			<Action href={address(locale, 'game')} current={locale === data.locale}>
				<span lang={pageLanguage(locale)}>{languageName(locale)}</span>
			</Action>
		{/each}
	</nav>
</main>
