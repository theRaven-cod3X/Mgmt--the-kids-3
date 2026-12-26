<script lang="ts">
	// The crypto community's page. The server answers for the chain; without a public node it says so.
	import { onMount, untrack } from 'svelte';
	import Community from '#lib/community/Community.svelte';
	import { webWorlds, type ChainStatus, type Members, type Report, type SharedWorld } from '#lib/community/worlds.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let chain: ChainStatus | null = $state(null);
	let shared: SharedWorld[] = $state.raw([]);
	type Mine = { name: string; worlds: SharedWorld[]; liked: string[] };
	let mine = $state.raw<Mine | null>(null);
	let members: Members | undefined = $state.raw();
	let report: Report | undefined = $state.raw();
	let sensitive = $state(false);
	const EVERY = 15_000;

	// A player's own worlds show even when they are not among the newest or the most liked.
	const web = $derived(webWorlds([...new Map([...shared, ...(mine?.worlds ?? [])].map((w) => [w.id, w])).values()]));

	async function ask() {
		if (document.hidden && chain) return; // a page nobody looks at asks nothing
		try {
			const reply = await fetch('/api/community/chain');
			chain = reply.ok ? await reply.json() : { state: 'silent' };
		} catch {
			chain = { state: 'silent' };
		}
	}
	async function askWorlds() {
		// Kept out of the finished page: it reads the players of this device.
		const { membersHere, sendReport, sharedWorlds } = await import('#lib/community/members.ts');
		const asked = sensitive, worlds = await sharedWorlds(asked).catch(() => null);
		if (!worlds || asked !== sensitive) return;
		shared = worlds;
		if (members) return;
		const here = membersHere((now) => (mine = now));
		const count = (id: string, likes: number) => (w: SharedWorld) => (w.id === id ? { ...w, likes } : w);
		members = {
			...here,
			async like(id, on) {
				const likes = await here.like(id, on);
				shared = shared.map(count(id, likes));
				if (mine) mine = { ...mine, worlds: mine.worlds.map(count(id, likes)) };
				return likes;
			},
			async takeBack(id) {
				await here.takeBack(id);
				shared = shared.filter((w) => w.id !== id);
			}
		};
		report = sendReport;
	}
	// Again when the visitor asks for sensitive content: only then does the server give the names marked 18+.
	$effect(() => {
		void sensitive;
		untrack(() => void askWorlds());
	});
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

<Community {chain} {web} {ownedBy} {members} {report} bind:sensitive name={mine ? mine.name : null} liked={mine?.liked} own={mine?.worlds.map((w) => w.id)} play="/{data.locale}/#play" player="/{data.locale}/#players" />
