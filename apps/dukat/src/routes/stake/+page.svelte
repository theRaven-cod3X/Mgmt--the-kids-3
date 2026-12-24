<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { day, nice, nothing } from '#lib/words.ts';
	import Rich from '#lib/ui/Rich.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';
	import { heard, t } from '#lib/tongue.ts';

	let open = $state<{ how: 'stake' | 'unstake' | 'move'; at: string } | null>(null);
	const look = $derived(app.look);
	const fit = $derived(look?.validators.filter((v) => !v.jailed && !v.standing).length ?? 0);
</script>

<div class="head"><h1>{t('Staking')}</h1><p>{t('You stand behind validators with your coins, and they share their pay with you. You choose who, as many as you like, and you can move at any time.')}</p></div>
{#if !look}<NoChain />{:else}
	{#if app.me}<div class="keep" style="margin:0 auto 14px"><span>{t('Free')} <b>{nice(look.balance)}</b></span><span>{t('Staked')} <b>{nice(look.staked)}</b></span></div>{/if}
	<ul class="list">
		{#each look.validators as v (v.operator)}
			{const mine = $derived(Boolean(v.mine) && !nothing(v.mine))}
			<li class="block row">
				<div>
					<h3>{v.name}</h3>
					<p class="quiet">{t('{0} DUKT staked · keeps {1}% of the pay', nice(v.stake), v.commission)}{v.standing ? ' · ' + heard(v.standing) : ''}</p>
					{#if mine}<p><Rich text={t('Yours: **{0} DUKT**, and {1} in rewards', nice(v.mine), nice(v.rewards))} /></p>{/if}
				</div>
				{#if app.me}
					<div class="acts">
						{#if mine && !nothing(v.rewards)}<button class="go" onclick={() => app.sign({ do: 'collect', validator: v.operator }, t('Collected'))}>{t('Collect')}</button>{/if}
						{#if !v.jailed && !v.standing}<button class={mine ? '' : 'go'} disabled={nothing(look.balance)} onclick={() => (open = { how: 'stake', at: v.operator })}>{t('Stake')}</button>{/if}
						{#if mine}
							<button disabled={fit < 2} title={fit < 2 ? t('There is no other validator yet') : undefined} onclick={() => (open = { how: 'move', at: v.operator })}>{t('Move')}</button>
							<button onclick={() => (open = { how: 'unstake', at: v.operator })}>{t('Take back')}</button>
						{/if}
					</div>
				{/if}
			</li>
		{:else}
			<li class="block quiet">{t('There is no validator.')}</li>
		{/each}
	</ul>
	{#each look.leaving ?? [] as l, i (i)}<p class="quiet" style="margin-top:12px">{t('{0} DUKT come back to you on {1}.', nice(l.amount), day(l.until))}</p>{/each}
{/if}
{#if open}<StakeForm {...open} onclose={() => (open = null)} />{/if}
