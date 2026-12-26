<script lang="ts">
	// What the members own together: what is in each pot, how coins come in, and the rules by which they go out
	// (contracts/dao-common, TimelockRules and the spend_ordinary_max of the Assembly).
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Scene from '#lib/ui/Scene.svelte';
	import { coins, nice, t } from '#lib/tongue.ts';

	const look = $derived(app.look);
	$effect(() => void pay.look());
	$effect(() => void play.readGame());
	const pots = $derived(
		[
			[t('The validators’ reserve'), t('It pays everybody who stakes, for each block that their validator signed.'), app.network?.reserve],
			[t('The pool for jobs'), t('It pays the daily jobs for Pip and new ground on the shared planet.'), pay.jobs?.pool],
			[t('Pip’s purse'), t('It helps worlds that carry payments to grow.'), play.game?.mail?.purse]
		].filter((p): p is [string, string, string] => Boolean(p[2]))
	);
</script>

<div class="head"><h1>{t('The treasury')}</h1><p>{t('It belongs to all members together. Nobody can take anything out alone, not even the Founder.')}</p></div>
{#if !look}<NoChain />{:else}
	<div class="set">
		<div class="block"><Scene name="treasury" high={50} />
			<p class="sum" style="margin-top:16px">{nice(look.treasury)} <small>DUKT</small></p>
			<p class="quiet">{t('Test coins. They are worth nothing.')}</p></div>
		{#if pots.length}<div class="pots">{#each pots as [name, does, has] (name)}<div class="block"><h2>{name}</h2><p class="big">{coins(has)}</p><p class="quiet">{does}</p></div>{/each}</div>{/if}
		<div class="pair">
			<div class="block"><Banner is="donate" /><h2>{t('How coins come in')}</h2><p>{t('The treasury got its coins with the first block. Of each gift, 80% goes to it as well.')}</p><div class="acts"><a class="button" href="/wallet/donate">{t('Donate')}</a></div></div>
			<div class="block"><Banner is="licence" /><h2>{t('How coins go out')}</h2><p>{t('Only by a vote. Up to 5% takes an ordinary one. More takes two thirds, twice. In one year never more than a fifth goes out.')}</p><div class="acts"><a class="button go" href="/assembly">{t('Proposals')}</a></div></div>
		</div>
	</div>
{/if}

<style>
	.pots {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: 14px;
	}
	.pots h2 {
		font-size: 1.35rem;
	}
</style>
