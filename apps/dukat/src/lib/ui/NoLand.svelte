<script lang="ts">
	// The first planet of a new chain has no land until the chain's first wallet has played six boards (tools/dukat-chain/realm/first.go).
	import { app } from '#lib/app.svelte.ts';
	import { t } from '#lib/tongue.ts';

	/** That wallet's address. */
	let { waits }: { waits: string } = $props();
</script>

<div class="block" style="margin-top:14px">
	<h2>{t('Slovjacko waits for its land')}</h2>
	<p class="quiet">{t('The first six boards that this chain’s first wallet plays become its land. Until then nobody can walk there.')}</p>
	{#if waits === app.me?.address}<div class="row" style="margin-top:12px"><p><b>{t('That is your wallet.')}</b></p><a class="button go" href="/worlds">{t('Create the block world')}</a></div>{/if}
</div>
