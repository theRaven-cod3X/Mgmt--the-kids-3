<script lang="ts">
	// What a proposal would change, tried by the node on a copy of the chain. Nothing is signed or sent.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Intent, Tried } from '#lib/types.ts';
	import { called, count, sides, until } from '#lib/words.ts';
	import Dialog from './Dialog.svelte';

	type Props = { title: string; of: { proposal: number } | { intent: Intent }; onclose: () => void };
	let { title, of, onclose }: Props = $props();
	// svelte-ignore state_referenced_locally
	const trying = wallet<Tried>('try', of);
	/** The people this app knows, so that a line says a name and not an address. */
	const names = $derived(new Map([...(app.network?.seats ?? []).filter((s) => s.name).map((s) => [s.account, s.name] as const), ...app.purses.wallets.map((w) => [w.address, w.name] as const)]));
</script>

<Dialog title="Tried on a copy" {onclose}>
	<p class="quiet">“{title}”</p>
	{#await trying}
		<p role="status">Your node carries it out on a copy of the chain…</p>
	{:then it}
		{#if it.works}
			<p role="status"><b>It works.</b> After the vote is won it waits {it.wait ? until(it.wait, 0) : 'no time'}, and then this changes:</p>
			{#if it.changes.length}
				<dl class="facts trial">
					{#each it.changes.map(sides) as x, i (i)}
						<div><dt>{called(x.what, names)}</dt><dd>{#if x.after}<span class="quiet">{called(x.before, names)}</span> → {called(x.after, names)}{:else}{called(x.before, names)}{/if}</dd></div>
					{/each}
				</dl>
			{:else}<p class="note">None of the values that are compared here: the treasury and the pools, the rules, the seats, and the people it names.</p>{/if}
		{:else}
			<p class="wrong" role="status"><b>It does not work.</b> The chain says: {called(it.why ?? '', names)}</p>
			<p class="quiet">Even after a won vote it would change nothing.</p>
		{/if}
		<p class="quiet small">Nothing was sent, and the chain has not changed. This is true for block {count(it.height)}: until the vote is over, other decisions can change the outcome.</p>
	{:catch e}
		<p class="wrong" role="alert">{whyNot(e)}</p>
	{/await}
	<!-- svelte-ignore a11y_autofocus -->
	<div class="acts one"><button class="go" autofocus onclick={onclose}>Close</button></div>
</Dialog>
