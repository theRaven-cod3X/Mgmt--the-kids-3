<script lang="ts">
	// Mining by itself (tools/dukat-chain/cmd/dukat-wallet/mine.go): the switch, the wallet it signs with, and what it does.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { purse, t } from '#lib/tongue.ts';
	import type { Mining } from '#lib/types.ts';
	import { count, day, nice, nothing } from '#lib/words.ts';

	let is = $state<Mining | null>(null);
	let wrong = $state('');
	let busy = $state(false);
	let filling = $state(false);
	let amount = $state('5');

	async function ask(what: string, mining: Record<string, unknown> = {}) {
		busy = what !== 'mining';
		try {
			is = await wallet<Mining>(what, { mining });
			if (busy) wrong = '';
		} catch (e) {
			wrong = whyNot(e);
		}
		busy = false;
	}
	$effect(() => {
		void ask('mining');
		const every = setInterval(() => !busy && !document.hidden && void ask('mining'), 3000);
		return () => clearInterval(every);
	});

	const home = $derived(app.purses.wallets.find((w) => w.address === is?.home));
	/** The coins go back to the wallet that is open now, unless an earlier one is still here. */
	const set = (mining: Record<string, unknown>) => ask('mining_set', home ? mining : { ...mining, home: app.me?.address });

	const now = $derived.by(() => {
		if (!is) return '';
		if (is.state === 'battery') return t('It rests while this computer runs on its battery.');
		if (is.state === 'yours') return t('It waits until the search you began is over.');
		if (is.state === 'coins') return t('The mining wallet needs more coins: {0} DUKT as a deposit that comes back, and a little for fees.', nice(is.stake));
		if (is.state === 'nothing') return t('Nobody is asking for a bigger board now. It keeps looking around.');
		if (is.state === 'looking') return is.world ? t('It is looking for a board for world {0}. {1} tries so far.', is.world.slice(0, 6), count(is.tries ?? 0)) : t('One moment');
		if (is.state === 'handing') return t('It is handing in a board.');
		if (is.state === 'trouble') return t('It could not go on and tries again in a minute.');
		return is.on ? t('One moment') : t('It is off.');
	});

	async function fill() {
		filling = false;
		await app.sign({ do: 'send', to: is!.address!, amount }, t('Sent'));
		await ask('mining');
	}
</script>

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Automatic mining')}</h1><p>{t('While Dukát runs, also in the background, this computer looks for the bigger boards that world owners ask for and hands them in by itself.')}</p></div>
	{#if is}
		<div class="set">
			<div class="block">
				<div class="mood">
					<label class="tick"><input type="checkbox" checked={is.on} disabled={busy} onchange={(e) => set({ on: e.currentTarget.checked })} /><span>{t('Mine automatically')}</span></label>
					<label class="tick"><input type="checkbox" checked={is.half} disabled={busy} onchange={(e) => set({ half: e.currentTarget.checked })} /><span>{t('Use half of the processors, not just one')}</span></label>
					<label class="tick"><input type="checkbox" checked={is.others} disabled={busy} onchange={(e) => set({ others: e.currentTarget.checked })} /><span>{t('Also for the worlds of other people')}</span></label>
				</div>
				<p class="note" role="status" style="margin-top:14px">{now}</p>
				{#if is.trouble}<p class="quiet small">{is.trouble}</p>{/if}
				<p style="margin-top:12px">{t('Boards found on this chain: {0}. Fees received: {1} DUKT.', count(is.found), nice(is.paid))}</p>
				<p class="quiet small">{t('It never asks for a bigger board itself. For your own worlds only two thirds of your own fee come back, so do not expect a profit. Test coins are worth nothing.')}</p>
			</div>
			<div class="block">
				<h2>{t('The mining wallet')}</h2>
				<p class="quiet">{t('It is separate, so your other wallets stay locked. Its key lies open on this computer, so that it can sign without you. Keep only a little in it.')}</p>
				{#if is.address}
					<p class="sum" style="margin-top:12px">{is.balance ? purse(is.balance)[0] : '–'} <small>{purse(is.balance)[1]}</small></p>
					<div class="address"><code>{is.address}</code><Copy text={is.address} label={t('Copy address')} /></div>
					<div class="acts" style="margin-top:12px">
						<button class="go" disabled={busy || nothing(app.look?.balance)} onclick={() => (filling = true)}>{t('Put coins in')}</button>
						{#if home}<button disabled={busy || !is.balance} onclick={() => ask('mining_empty').then(() => app.refresh())}>{t('Send everything back to {0}', home.name)}</button>{/if}
					</div>
					{#if !is.on && is.leaving}
						{#each is.leaving as l, i (i)}<p class="quiet" style="margin-top:12px">{t('{0} DUKT come back to you on {1}.', nice(l.amount), day(l.until))}</p>{/each}
						<p class="quiet small">{t('It stood behind a world, and the chain holds it for 7 days. Dukát then sends it on by itself, as soon as it runs.')}</p>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
	{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
{/if}
{#if filling}
	<Form title={t('Put coins in')} go={t('Go on')} act={fill} onclose={() => (filling = false)}>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('How many DUKT')}<small>{t('You have {0}', nice(app.look?.balance))}</small><input bind:value={amount} required autofocus inputmode="decimal" autocomplete="off" /></label>
	</Form>
{/if}
