<script lang="ts">
	// The door with no language yet: only names of languages, each written in its own language.
	import Action from '#lib/ui/Action.svelte';
	import { LANGUAGE_NAMES, address, locales } from '#lib/i18n/languages.ts';
</script>

<svelte:head><title>PIP the Bot</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-4">
	{#each locales as locale (locale)}
		<Action href={address(locale)}><span lang={locale}>{LANGUAGE_NAMES[locale]}</span></Action>
	{/each}
</main>
