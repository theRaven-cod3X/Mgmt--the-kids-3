<script lang="ts">
	// What a visitor sees at an address with no page. The language is read from the address
	// (/cs/whatever speaks Czech), because no page was there to say it.
	import { page } from '$app/state';
	import Action from '#lib/ui/Action.svelte';
	import { address, direction, isLocale, locales, pageLanguage } from '#lib/i18n/languages.ts';
	import { keep } from '#lib/i18n/speak.ts';

	const locale = $derived.by(() => {
		const first = page.url.pathname.split('/')[1];
		return isLocale(first) ? first : locales[0];
	});

	$effect(() => {
		keep(locale);
		document.documentElement.lang = pageLanguage(locale);
		document.documentElement.dir = direction(locale);
	});
</script>

<svelte:head>
	<title>Pip the Bot</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-4 text-center">
	{#if page.status === 404}
		<h1 class="text-2xl font-bold">Page not found</h1>
		<Action kind="go" href={address(locale)}>Home</Action>
	{:else}
		<!-- Anything else is a page that could not be fetched: asking again is what helps. -->
		<Action kind="go" onclick={() => location.reload()}>Try again</Action>
		<Action href={address(locale)}>Home</Action>
	{/if}
</main>
