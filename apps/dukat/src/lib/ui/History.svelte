<script lang="ts">
	// What a wallet signed and was sent, newest first. With `n` only so many of them.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { heard, t } from '#lib/tongue.ts';
	import type { Happened } from '#lib/types.ts';
	import { rode } from '#lib/words.ts';
	let { n }: { n?: number } = $props();

	let past = $state<Happened[] | null>(null);
	let wrong = $state('');
	// The history changes when the money does.
	const key = $derived(app.look ? [app.me?.address, app.look.balance, app.look.staked].join() : '');
	$effect(() => {
		if (!key || !app.me) return;
		const who = app.me.address;
		wallet<{ items: Happened[] }>('history', { address: who }).then(
			({ items }) => {
				if (who === app.me?.address) [past, wrong] = [items, ''];
			},
			(e) => (wrong = whyNot(e))
		);
	});
</script>

{#if wrong}<p class="wrong" role="alert">{wrong}</p>
{:else if !past}<p class="quiet" role="status">{t('Reading…')}</p>
{:else if !past.length}<p class="quiet">{t('Nothing yet.')}</p>
{:else}
	<div>{#each past.slice(0, n) as x (x.hash)}
		<div class="happened"><div>{#each x.does as d, i (i)}<p>{heard(d)}</p>{/each}{#each x.rides ?? [] as r, i (i)}<p class="quiet small">{rode(r)}.</p>{/each}{#if x.failed}<p class="wrong">{t('The chain refused it.')}</p>{/if}</div><span class="quiet small">{t('Block {0}', x.height)}</span></div>
	{/each}</div>
{/if}
