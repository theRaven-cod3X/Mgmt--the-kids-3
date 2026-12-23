<script lang="ts">
	// A first page that proves the parts work together: words in each language, Tailwind,
	// Bits UI and the game's own rules. The real screens move here one at a time.
	import Action from '#lib/ui/Action.svelte';
	import { LANGUAGE_NAMES, address, locales } from '#lib/i18n/languages.ts';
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

<svelte:head><title>PIP the Bot</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-4">
	<h1 class="text-2xl font-bold">The new build works</h1>
	<p>This page is made with SvelteKit, and its words come from the translation files.</p>

	<section id="game" class="flex flex-col items-center gap-3" aria-labelledby="life">
		<h2 id="life" class="text-lg font-semibold">A small world</h2>
		<div class="grid grid-cols-5 gap-1" data-testid="board">
			{#each board as cell, i (i)}
				<span class="size-8 rounded {cell ? 'bg-go' : 'bg-white/10'}"></span>
			{/each}
		</div>
		<p aria-live="polite" data-testid="count">Generation {generation}. Squares alive: {alive}</p>
		<Action kind="go" onclick={next}>Next generation</Action>
	</section>

	<nav class="flex flex-wrap gap-2" aria-label="Language">
		{#each locales as locale (locale)}
			<Action href={address(locale, 'game')} current={locale === data.locale}>
				<span lang={locale}>{LANGUAGE_NAMES[locale]}</span>
			</Action>
		{/each}
	</nav>
</main>
