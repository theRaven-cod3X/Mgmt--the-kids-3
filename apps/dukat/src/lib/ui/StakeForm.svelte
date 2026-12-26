<script lang="ts">
	// Stake, take back or move: the three things a wallet does with a validator.
	import { app } from '#lib/app.svelte.ts';
	import { nice, nothing } from '#lib/words.ts';
	import Form from './Form.svelte';
	import { t } from '#lib/tongue.ts';

	type Props = { how: 'stake' | 'unstake' | 'move'; at?: string; onclose: () => void };
	let { how, at = '', onclose }: Props = $props();

	const all = $derived(app.look?.validators ?? []);
	const mine = $derived(all.filter((v) => v.mine && !nothing(v.mine)));
	const fit = $derived(all.filter((v) => !v.jailed && !v.standing));
	let amount = $state('');
	// svelte-ignore state_referenced_locally
	let validator = $state(at || (how === 'stake' ? (fit[0]?.operator ?? '') : (mine[0]?.operator ?? '')));
	let to = $state('');
	const targets = $derived(fit.filter((v) => v.operator !== validator));
	const title = $derived({ stake: t('Stake'), unstake: t('Take a stake back'), move: t('Move a stake') }[how]);

	async function act() {
		// Read before the form closes: its "how" goes with it.
		const intent = how === 'move' ? { do: how, from: validator, validator: to || targets[0]?.operator, amount } : { do: how, validator, amount };
		const done = { stake: t('Staked'), unstake: t('On its way back to you'), move: t('Your stake has moved') }[how];
		onclose();
		await app.sign(intent, done);
	}
</script>

<Form is={how === 'stake' ? 'lay' : how === 'move' ? 'moves' : 'time'} {title} go={t('Go on')} {act} {onclose} disabled={how === 'move' && !targets.length}>
	<p class="quiet">
		{#if how === 'stake'}{t('A stake helps a validator and earns a part of its pay. If the validator signs two different blocks, 5% of your stake is lost. You can take it back at any time, and it is free 21 days later.')} {t('If the validator stays away for too long, you lose 0.1% of your stake. The second time within one year it is 1%, and after that 5%.')}
		{:else if how === 'unstake'}{t('It earns nothing from now on, and it is free after 21 days.')}
		{:else}{t('A moved stake goes on earning. It cannot move again for 21 days.')}{/if}
	</p>
	<label>{how === 'move' ? t('From') : t('Validator')}
		<select bind:value={validator} required>
			{#each how === 'stake' ? fit : mine as v (v.operator)}<option value={v.operator}>{v.name} · {how === 'stake' ? t('keeps {0}%', v.commission) : t('yours: {0}', nice(v.mine))}</option>{/each}
		</select>
	</label>
	{#if how === 'move'}
		{#if targets.length}
			<label>{t('To')}<select bind:value={to}>{#each targets as v, i (v.operator)}<option value={i ? v.operator : ''}>{v.name} · {t('keeps {0}%', v.commission)}</option>{/each}</select></label>
		{:else}
			<p class="note">{t('There is no other validator yet. On “Network” you can let one in.')}</p>
		{/if}
	{/if}
	<!-- svelte-ignore a11y_autofocus -->
	<label>{t('How many DUKT')}<input bind:value={amount} required inputmode="decimal" autocomplete="off" autofocus /></label>
</Form>
