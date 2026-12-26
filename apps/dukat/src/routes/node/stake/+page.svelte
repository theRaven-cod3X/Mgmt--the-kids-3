<script lang="ts">
	// Whose coins stand behind this validator, on which terms, and what it is paid for.
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { dukaty } from '#lib/away.ts';
	import BeforePay from '#lib/ui/BeforePay.svelte';
	import Days from '#lib/ui/Days.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Parts from '#lib/ui/Parts.svelte';
	import Proof from '#lib/ui/Proof.svelte';
	import Rich from '#lib/ui/Rich.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';
	import { coins, nice, t } from '#lib/tongue.ts';
	import { day, nothing, number } from '#lib/words.ts';

	const look = $derived(app.look);
	const seat = $derived(app.network?.seats.find((s) => s.account === app.me?.address && !s.revoked && s.name));
	const v = $derived(look?.validators.find((x) => x.operator === seat?.operator));
	const own = $derived(Number(number(v?.mine ?? '0')));
	const all = $derived(Number(number(v?.stake ?? '0')));
	const weight = $derived(app.network?.seats.reduce((n, s) => n + s.power, 0) ?? 0);
	let open = $state<'stake' | 'unstake' | ''>('');
</script>

<div class="head"><h1>{t('Stake and pay')}</h1><Proof is="PoS" long /><p>{t('5% a year on what is staked with you, in test coins, a little with every block that you signed. You keep up to 10% of what others earn with you.')}</p></div>
{#if !look}<NoChain />
{:else if !seat || !v}
	<div class="block row"><div><p>{t('You have no validator yet.')}</p></div><a class="button go" href="/node">{t('My validator')}</a></div>
{:else}
	<div class="set">
		<div class="pair">
			<div class="block"><Banner is="stake" /><h2>{t('Who stands behind you')}</h2>
				<div><p class="big">{nice(v.stake)} <small>DUKT</small></p><Parts parts={[{ name: t('You'), size: own, says: coins(v.mine), ink: 'var(--pos)' }, { name: t('Others'), size: all - own, says: coins(dukaty(Math.max(0, all - own))), ink: 'var(--sun)' }]} /></div>
				<p class="quiet small">{t('Your own stake: {0} of {1} DUKT', nice(v.mine), nice(app.network?.bond ?? '1000'))}</p>
				<div class="acts"><button class="go" disabled={nothing(look.balance)} onclick={() => (open = 'stake')}>{t('Stake')}</button><button onclick={() => (open = 'unstake')}>{t('Take back')}</button></div></div>
			<div class="block"><Banner is="licence" /><h2>{t('Your terms')}</h2>
				<dl class="lines">
					<div><dt>{t('What it keeps of the pay')}</dt><dd>{v.commission}%</dd></div>
					<div><dt>{t('Weight')}</dt><dd>{weight ? nice(((100 * seat.power) / weight).toFixed(1)) : 0}%</dd></div>
					<div><dt>{t('Licence')}</dt><dd>{t('Until {0}', day(seat.until))}</dd></div>
				</dl></div>
		</div>
		{#if !nothing(v.rewards)}<div class="block row"><div><p><Rich text={t('**{0} DUKT** in rewards wait at {1}.', nice(v.rewards), v.name)} /></p></div><button class="go" onclick={() => app.sign({ do: 'collect', validator: v.operator }, t('Collected'))}>{t('Collect')}</button></div>{/if}
		<BeforePay />
		<Days many={14} kinds={['stake']} title={t('Your pay')} />
	</div>
{/if}
{#if open && v}<StakeForm how={open} at={v.operator} onclose={() => (open = '')} />{/if}
