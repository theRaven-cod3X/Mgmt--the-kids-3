<script lang="ts">
	// Stake, take back or move: the three things a wallet does with a validator.
	import { app } from '#lib/app.svelte.ts';
	import { nice, nothing } from '#lib/words.ts';
	import Form from './Form.svelte';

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
	const title = $derived({ stake: 'Stake', unstake: 'Take a stake back', move: 'Move a stake' }[how]);

	async function act() {
		// Read before the form closes: its "how" goes with it.
		const intent = how === 'move' ? { do: how, from: validator, validator: to || targets[0]?.operator, amount } : { do: how, validator, amount };
		const done = { stake: 'Staked', unstake: 'On its way back to you', move: 'Your stake has moved' }[how];
		onclose();
		await app.sign(intent, done);
	}
</script>

<Form {title} go="Go on" {act} {onclose} disabled={how === 'move' && !targets.length}>
	<p class="quiet">
		{#if how === 'stake'}A stake helps a validator and earns a part of its pay. If the validator signs two different blocks, 5% of your stake is lost. You can take it back at any time, and it is free 21 days later.
		{:else if how === 'unstake'}It earns nothing from now on, and it is free after 21 days.
		{:else}A moved stake goes on earning. It cannot move again for 21 days.{/if}
	</p>
	<label>{how === 'move' ? 'From' : 'Validator'}
		<select bind:value={validator} required>
			{#each how === 'stake' ? fit : mine as v (v.operator)}<option value={v.operator}>{v.name}{how === 'stake' ? ` · keeps ${v.commission}%` : ` · yours: ${nice(v.mine)}`}</option>{/each}
		</select>
	</label>
	{#if how === 'move'}
		{#if targets.length}
			<label>To<select bind:value={to}>{#each targets as v, i (v.operator)}<option value={i ? v.operator : ''}>{v.name} · keeps {v.commission}%</option>{/each}</select></label>
		{:else}
			<p class="note">There is no other validator yet. On “Network” you can let one in.</p>
		{/if}
	{/if}
	<!-- svelte-ignore a11y_autofocus -->
	<label>How many DUKT<input bind:value={amount} required inputmode="decimal" autocomplete="off" autofocus /></label>
</Form>
