<script lang="ts">
	// A ballot paper: tick as many as you like for each seat, or one in a runoff. The same paper opens the ballot later.
	import { app } from '#lib/app.svelte.ts';
	import { onPaper, readBallot, seatsOnPaper, writeBallot, type Marks } from '#lib/senate.ts';
	import type { Election } from '#lib/types.ts';
	import { t } from '#lib/tongue.ts';
	import { short } from '#lib/words.ts';
	import Form from './Form.svelte';

	let { e, open = false, onclose }: { e: Election; open?: boolean; onclose: () => void } = $props();
	// svelte-ignore state_referenced_locally
	const seats = seatsOnPaper(e);
	const names = $derived(app.look?.senate?.seats ?? []);
	// svelte-ignore state_referenced_locally
	const before = readBallot(e.kept);
	/** A seat with nothing ticked is either left out or "nobody of them", which counts against everyone. */
	const marks = $state<Marks>(Object.fromEntries(seats.map((s) => [s, before[s] ?? []])));
	const nobody = $state<Record<number, boolean>>(Object.fromEntries(seats.map((s) => [s, before[s]?.length === 0])));
	const paper = $derived(writeBallot(Object.fromEntries(seats.filter((s) => marks[s].length || nobody[s]).map((s) => [s, marks[s]]))));

	function tick(seat: number, number: number, on: boolean) {
		marks[seat] = e.vote === 2 ? (on ? [number] : []) : on ? [...marks[seat], number] : marks[seat].filter((n) => n !== number);
		if (on) nobody[seat] = false;
	}
	async function act() {
		// Closing takes the props away, so what is on the paper is read first.
		const [opens, intent] = [open, { do: open ? 'open_ballot' : 'seal_ballot', id: e.id, ballot: paper }];
		onclose();
		await app.sign(intent, opens ? t('Your ballot is open') : t('Your ballot is in'), () =>
			opens ? t('It counts now.') : t('Come back once the vote is closed and open it. A ballot that stays closed does not count.')
		);
	}
</script>

<Form is="ballot" title={open ? t('The same paper again') : e.vote === 2 ? t('Your ballot for the runoff') : t('Your ballot')} go={t('Go on')} disabled={!paper} {act} {onclose}>
	{#if open}<p class="quiet">{t('Tick what you ticked then. The chain compares it with your sealed ballot, and a wrong paper changes nothing.')}</p>
	{:else}<p class="quiet">{e.vote === 2 ? t('One of the two for each seat.') : t('Tick everyone you find fit, as many as you like.')} {t('It goes out sealed. Until the vote closes you can hand in another one, and the last one counts.')}{#if app.look?.nameless} {t('Once the vote is closed, everyone can read what is on a ballot, and nobody whose it is.')}{/if}</p>{/if}
	{#each seats as s (s)}
		<fieldset class="paper">
			<legend>{t('Seat {0}: {1}', s, t(names[s - 1]?.name ?? ''))}</legend>
			{#each onPaper(e, s) as c (c.number)}
				<label class="tick"><input type="checkbox" checked={marks[s].includes(c.number)} onchange={(x) => tick(s, c.number, x.currentTarget.checked)} /><span>{c.name} <small>{short(c.addr)}</small></span></label>
			{/each}
			{#if e.vote !== 2}<label class="tick"><input type="checkbox" checked={nobody[s]} disabled={marks[s].length > 0} onchange={(x) => (nobody[s] = x.currentTarget.checked)} /><span class="quiet">{t('None of them')}</span></label>{/if}
		</fieldset>
	{/each}
	<p class="quiet small">{t('A seat without a tick is left out of your ballot.')}</p>
</Form>
