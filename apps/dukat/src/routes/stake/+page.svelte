<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { day, nice, nothing } from '#lib/words.ts';
	import NoChain from '#lib/ui/NoChain.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';

	let open = $state<{ how: 'stake' | 'unstake' | 'move'; at: string } | null>(null);
	const look = $derived(app.look);
	const fit = $derived(look?.validators.filter((v) => !v.jailed && !v.standing).length ?? 0);
</script>

<div class="head"><h1>Staking</h1><p>You stand behind validators with your coins, and they share their pay with you. You choose who, as many as you like, and you can move at any time.</p></div>
{#if !look}<NoChain />{:else}
	{#if app.me}<div class="keep" style="margin:0 auto 14px"><span>Free <b>{nice(look.balance)}</b></span><span>Staked <b>{nice(look.staked)}</b></span></div>{/if}
	<ul class="list">
		{#each look.validators as v (v.operator)}
			{const mine = $derived(Boolean(v.mine) && !nothing(v.mine))}
			<li class="block row">
				<div>
					<h3>{v.name}</h3>
					<p class="quiet">{nice(v.stake)} DUKT staked · keeps {v.commission}% of the pay{v.standing ? ' · ' + v.standing : ''}</p>
					{#if mine}<p>Yours: <b>{nice(v.mine)} DUKT</b>, and {nice(v.rewards)} in rewards</p>{/if}
				</div>
				{#if app.me}
					<div class="acts">
						{#if mine && !nothing(v.rewards)}<button class="go" onclick={() => app.sign({ do: 'collect', validator: v.operator }, 'Collected')}>Collect</button>{/if}
						{#if !v.jailed && !v.standing}<button class={mine ? '' : 'go'} disabled={nothing(look.balance)} onclick={() => (open = { how: 'stake', at: v.operator })}>Stake</button>{/if}
						{#if mine}
							<button disabled={fit < 2} title={fit < 2 ? 'There is no other validator yet' : undefined} onclick={() => (open = { how: 'move', at: v.operator })}>Move</button>
							<button onclick={() => (open = { how: 'unstake', at: v.operator })}>Take back</button>
						{/if}
					</div>
				{/if}
			</li>
		{:else}
			<li class="block quiet">There is no validator.</li>
		{/each}
	</ul>
	{#each look.leaving ?? [] as l, i (i)}<p class="quiet" style="margin-top:12px">{nice(l.amount)} DUKT come back to you on {day(l.until)}.</p>{/each}
{/if}
{#if open}<StakeForm {...open} onclose={() => (open = null)} />{/if}
