<script lang="ts">
	import '../app.css';
	// The game's own icon, from the plain site's folder.
	import favicon from '../../../../public/icons/favicon-32.png';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
