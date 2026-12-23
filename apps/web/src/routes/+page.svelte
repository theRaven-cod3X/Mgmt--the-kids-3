<script lang="ts">
	// The door with no language yet: only names of languages, each written in its own language.
	import Action from '#lib/ui/Action.svelte';
	import { address, languageName, locales, pageLanguage } from '#lib/i18n/languages.ts';
</script>

<svelte:head><title>Pip the Bot</title></svelte:head>

<main
	class="mx-auto flex min-h-dvh max-w-md flex-row flex-wrap content-center items-center justify-center gap-2 p-4"
	data-sveltekit-preload-data="off"
>
	{#each locales as locale (locale)}
		<Action href={address(locale)}><span lang={pageLanguage(locale)}>{languageName(locale)}</span></Action>
	{/each}
</main>
