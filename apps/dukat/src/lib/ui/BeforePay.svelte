<script lang="ts">
	// What this wallet's validator still lacks until the chain pays it (tools/dukat-chain/dukat/took.go). Nothing, once both are done.
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import { t } from '#lib/tongue.ts';

	const seat = $derived(app.network?.seats.find((s) => s.account === app.me?.address && !s.revoked && s.name));
	const lacks = $derived(pay.jobs?.before ?? []);
	const height = $derived(app.look?.height);
	$effect(() => {
		void height;
		void pay.look();
	});
	const steps = $derived([
		{ is: 'world', says: t('Play six boards and put the world on the chain.') },
		{ is: 'board', says: t('Let a world grow and find its board with this wallet.') }
	]);
	/** The first that is open is the one to do now. */
	const now = $derived(steps.find((s) => lacks.includes(s.is))?.is);
</script>

{#if seat && lacks.length}
	<div class="block before-pay">
		<h2>{t('What is missing until you are paid')}</h2>
		<p class="quiet" style="margin:8px 0 14px">{t('Your validator signs blocks already. Its pay begins when this wallet has done both of these, once for all later chains.')}</p>
		<ol class="steps">
			{#each steps as s (s.is)}<li class={{ done: !lacks.includes(s.is), now: s.is === now }}><div><p>{s.says}<span class="hush"> {lacks.includes(s.is) ? t('No') : t('Yes')}</span></p>
				{#if s.is === 'board' && now === 'board' && pay.mining?.on}<p class="note">{t('Automatic mining has a wallet of its own, so its boards do not count here. Switch it off until you have found one.')}</p><a class="button" href="/work/mining">{t('Automatic mining')}</a>{/if}
				{#if s.is === now}<a class="button go" href="/worlds">{t('Create the block world')}</a>{/if}</div></li>{/each}
		</ol>
	</div>
{/if}
