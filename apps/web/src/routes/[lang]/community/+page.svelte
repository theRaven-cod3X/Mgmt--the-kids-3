<script lang="ts">
	// The crypto community's page. The server answers for the chain; without a public node it says so.
	import { onMount } from 'svelte';
	import Community from '#lib/community/Community.svelte';
	import type { ChainStatus } from '#lib/community/worlds.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let chain: ChainStatus | null = $state(null);
	const EVERY = 15_000;

	async function ask() {
		if (document.hidden && chain) return; // a page nobody looks at asks nothing
		try {
			const reply = await fetch('/api/community/chain');
			chain = reply.ok ? await reply.json() : { state: 'silent' };
		} catch {
			chain = { state: 'silent' };
		}
	}
	onMount(() => {
		void ask();
		const timer = setInterval(ask, EVERY);
		return () => clearInterval(timer);
	});
	async function ownedBy(address: string): Promise<string[] | null> {
		const reply = await fetch('/api/community/chain/worlds?owner=' + encodeURIComponent(address));
		if (reply.status === 400) return null;
		if (!reply.ok) throw new Error('No answer.');
		return (await reply.json()).ids;
	}
</script>

<svelte:head><title>gameoflife.digital</title></svelte:head>

<Community {chain} {ownedBy} play="/{data.locale}/#play" player="/{data.locale}/#players" />
