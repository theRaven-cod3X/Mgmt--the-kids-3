<script lang="ts">
	// The work for the game's two AIs: today's job, what it brought, and which jobs this computer takes.
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import Jobs from '#lib/ui/Jobs.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Proof from '#lib/ui/Proof.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { t } from '#lib/tongue.ts';

	const node = $derived(app.net?.node !== false);
	const signs = $derived(Boolean(app.network?.seats.some((s) => s.account === app.me?.address && !s.revoked && s.name)));
	$effect(() => void pay.look());
</script>

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Pip and Beep')}</h1><Proof is="PoG" long /><p>{t('The game’s two AIs live on the validators’ computers. Pip plays beside people, and Beep plays against them.')} {t('Each evening the validators’ AIs choose Beep’s plans for the next day. A plan counts when more than half of them agree.')}</p></div>
	{#if !app.look}<NoChain />{:else}
		{#if signs}<Jobs />
		{:else}
			<div class="block row" style="margin-top:14px"><div><h2>{t('Jobs for Pip')}</h2><p class="quiet">{t('A validator of your own, and Pip’s program on the same computer.')}</p></div>
				{#if node}<a class="button go" href="/node">{t('My validator')}</a>{/if}</div>
		{/if}
		<p class="quiet small" style="margin-top:14px">{t('The model stays on your computer. The chain sees only which jobs you take and your answer to its daily question.')}</p>
	{/if}
{/if}
