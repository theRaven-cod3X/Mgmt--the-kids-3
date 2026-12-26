<script lang="ts">
	// How the practice chain and its validators are doing. It shows numbers only when a node gave them.
	import { coins, QUIET, type ChainStatus } from './worlds.ts';

	/** null while the page still asks. */
	let { chain }: { chain: ChainStatus | null } = $props();

	const running = $derived(chain?.state === 'running' ? chain : null);
	const quiet = $derived(!!running && running.blockAge > QUIET);
	const validators = $derived(running?.validators ?? []);
	const working = $derived(validators.filter((v) => v.working).length);
	const allStake = $derived(validators.reduce((sum, v) => sum + coins(v.stake), 0));
</script>

<section aria-labelledby="nodes-title">
	<h2 id="nodes-title">The chain now</h2>
	{#if !chain}
		<p role="status">Asking the chain…</p>
	{:else if chain.state === 'none'}
		<div class="note">
			<h3>No public node is running yet</h3>
			<p>The practice chain is being tested in private. Its blocks and validators will show here as soon as a public node is running. The game in your browser works without it.</p>
		</div>
	{:else if chain.state === 'silent'}
		<div class="note">
			<h3>The node does not answer</h3>
			<p>There are no fresh numbers, so none are shown. The game in your browser works without the chain.</p>
		</div>
	{:else if running}
		<dl class="figures">
			<div><dt>Newest block</dt><dd>{Number(running.height).toLocaleString('en')}</dd><dd class={['small', quiet && 'bad']}>{quiet ? 'No new block for more than a minute' : 'Blocks are arriving'}</dd></div>
			<div><dt>Validators signing</dt><dd>{working} of {validators.length}</dd><dd class={['small', !running.isNetwork && 'bad']}>{running.isNetwork ? 'Enough for a network' : 'A network needs at least four'}</dd></div>
			<div><dt>Worlds on the chain</dt><dd>{running.worlds.length}{running.more ? '+' : ''}</dd><dd class="small">{running.worlds.filter((w) => w.growing).length} growing now</dd></div>
		</dl>
		<ul class="nodes">
			{#each validators as v, i (i)}
				<li>
					<span class={['light', v.working && 'on', v.jailed && 'off']} aria-hidden="true"></span>
					<b>{v.name}</b>
					<span class="state">{v.jailed ? 'Jailed, signs nothing' : !v.licensed ? 'No valid licence' : v.working ? 'Signing blocks' : 'Not signing'}</span>
					<span class="bar" aria-hidden="true"><i style:width="{allStake ? (coins(v.stake) / allStake) * 100 : 0}%"></i></span>
					<span class="stake">{coins(v.stake).toLocaleString('en')} DUKT staked</span>
				</li>
			{/each}
		</ul>
		<p class="small">{running.chainId}. A practice chain with test coins that are worth nothing.</p>
	{/if}
</section>

<style>
	.figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 1.5rem; margin-bottom: 2rem; }
	.figures dt { font-weight: 700; }
	.figures dd:not(.small) { font: 850 clamp(2rem, 4.5vw, 3rem) / 1.15 Nunito, sans-serif; font-variant-numeric: tabular-nums; }
	.bad { color: var(--lamp); font-weight: 700; }
	.nodes { border-top: 1px solid var(--line); margin-bottom: 1rem; }
	.nodes li { display: grid; grid-template-columns: 1rem minmax(0, 1.3fr) minmax(0, 1.2fr) minmax(0, 2fr) minmax(0, 1.2fr); gap: 0.25rem 1rem; align-items: center; padding-block: 0.8rem; border-bottom: 1px solid var(--line); }
	.nodes b { overflow-wrap: anywhere; }
	.light { width: 0.8rem; height: 0.8rem; border: 2px solid var(--pale); }
	.light.on { background: #7fe9a8; border-color: #7fe9a8; }
	.light.off { background: #ff9db4; border-color: #ff9db4; }
	.bar { height: 0.6rem; background: var(--deep); }
	.bar i { display: block; height: 100%; background: var(--pale); }
	.stake { text-align: end; font-variant-numeric: tabular-nums; }
	@media (max-width: 45rem) {
		.nodes li { grid-template-columns: 1rem minmax(0, 1fr); }
		.nodes :is(.state, .bar, .stake) { grid-column: 2; text-align: start; }
	}
</style>
