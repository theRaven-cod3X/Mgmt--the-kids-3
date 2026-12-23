<script lang="ts">
	// When the visitor changes language without loading a new page, the page itself must say so too.
	import { direction, pageLanguage } from '#lib/i18n/languages.ts';
	import { keep } from '#lib/i18n/speak.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	$effect(() => {
		keep(data.locale);
		document.documentElement.lang = pageLanguage(data.locale);
		document.documentElement.dir = direction(data.locale);
	});
</script>

{@render children()}
