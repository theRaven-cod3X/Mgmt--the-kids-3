<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.ts';
	import { count } from '#lib/words.ts';
	import Sign from '#lib/ui/Sign.svelte';
	import coin from '$art/coin.png';

	let { children } = $props();

	$effect(() => app.begin());

	/** What waits for this wallet's word. */
	const toVote = $derived(app.look?.votes ? app.look.proposals.filter((p) => p.state === 'voting' && !p.mine).length : 0);
	const toAnswer = $derived(app.look?.juries?.cases.filter((x) => x.state === 'open' && x.juror && !x.mine).length ?? 0);
	const rooms = $derived([
		{ at: '/', name: 'Wallet', n: 0 },
		{ at: '/stake', name: 'Staking', n: 0 },
		{ at: '/assembly', name: 'Assembly', n: toVote },
		{ at: '/juries', name: 'Juries', n: toAnswer },
		{ at: '/worlds', name: 'Worlds', n: 0 }
	]);
	const play = [
		{ at: '/life', name: 'Game of Life' },
		{ at: '/land', name: 'World maker' }
	];
	const machines = [
		{ at: '/node', name: 'My validator' },
		{ at: '/network', name: 'Network' }
	];
	const here = (at: string) => (page.url.pathname === at ? 'page' : undefined);
	const beat = $derived(
		app.look
			? { look: 'on', says: 'Block ' + count(app.look.height) }
			: !app.node?.chain
				? { look: '', says: 'No chain here yet' }
				: app.node.running
					? { look: '', says: app.node.catchingUp ? 'Catching up' : 'Starting' }
					: { look: 'off', says: 'Your node stands still' }
	);
</script>

<!-- The mouse's own menu offers to reload the window or to go back, which would lose what is half written. -->
<svelte:window oncontextmenu={(e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault(); }} />

<div class="app">
	<div class="side">
		<div class="brand"><img src={coin} alt="" />Dukát</div>
		<nav class="rooms" aria-label="Rooms">
			{#each rooms as r (r.at)}
				<a href={r.at} aria-current={here(r.at)}>{r.name}{#if r.n}<b aria-label="{r.n} waiting for you">{r.n}</b>{/if}</a>
			{/each}
			<hr />
			{#each play as r (r.at)}<a href={r.at} aria-current={here(r.at)}>{r.name}</a>{/each}
			<hr />
			{#each machines as r (r.at)}<a href={r.at} aria-current={here(r.at)}>{r.name}</a>{/each}
		</nav>
		<div class="foot">
			<p class="beat {beat.look}"><i></i>{beat.says}</p>
			{#if app.node?.chainId}<p>{app.node.chainId}</p>{/if}
			<p>Test coins. They are worth nothing, and nobody can buy or sell them.</p>
		</div>
	</div>
	<main class="room">
		{#if app.ready}
			<svelte:boundary>
				{@render children()}
				{#snippet failed(_, again)}
					<div class="block" role="alert"><h2>This screen broke</h2><p class="quiet" style="margin:8px 0 14px">Your wallets and your chain are not touched by it.</p><button class="go" onclick={again}>Show it again</button></div>
				{/snippet}
			</svelte:boundary>
		{:else}<p class="quiet" role="status">Looking for your wallets and your chain…</p>{/if}
	</main>
</div>
<Sign />
