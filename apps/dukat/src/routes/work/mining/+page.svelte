<script lang="ts">
	// Mining by itself (tools/dukat-chain/cmd/dukat-wallet/mine.go): the switch, the wallet it signs with, and what it does.
	import { wallet, whyNot } from '#lib/api.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { dukaty } from '#lib/away.ts';
	import { play } from '#lib/play.svelte.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Proof from '#lib/ui/Proof.svelte';
	import Parts from '#lib/ui/Parts.svelte';
	import { growing } from '#lib/shares.ts';
	import Form from '#lib/ui/Form.svelte';
	import Miners from '#lib/ui/Miners.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { coins, purse, t } from '#lib/tongue.ts';
	import type { Mining } from '#lib/types.ts';
	import { count, day, nice, nothing, number, square } from '#lib/words.ts';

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

	/** The worlds that ask for a bigger board now, the best paid first. */
	const block = $derived(app.look?.height);
	$effect(() => {
		if (block) void play.readGame();
	});
	const asks = $derived((play.game?.worlds ?? []).filter((w) => w.asked).toSorted((a, b) => Number(number(b.asked!.fee)) - Number(number(a.asked!.fee))).slice(0, 8));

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
	<div class="head"><h1>{t('Mining')}</h1><Proof is="PoW" long /><p>{t('While Dukát runs, also in the background, this computer looks for the bigger boards that world owners ask for and hands them in by itself.')}</p></div>
	{#if is}
		<div class="gauges four" style="margin-bottom:14px">
			<div class="block"><p class="quiet">{t('Boards found')}</p><p class="big">{count(is.found)}</p></div>
			<div class="block"><p class="quiet">{t('Fees received')}</p><p class="big">{purse(is.paid)[0]} <small>{purse(is.paid)[1]}</small></p></div>
			<div class="block"><p class="quiet">{t('Tries')}</p><p class="big">{count(is.tries ?? 0)}</p>{#if is.tries && is.seconds}<p class="quiet small">{count(Math.round(is.tries / is.seconds))}/s</p>{/if}</div>
			<div class="block"><p class="quiet">{t('Deposit')}</p><p class="big">{purse(is.stake)[0]} <small>{purse(is.stake)[1]}</small></p><p class="quiet small">{t('A stake that leaves a world arrives in your wallet 7 days later.')}</p></div>
		</div>
		<div class="set">
			<div class="block">
				<div class="mood">
					<label class="tick"><input type="checkbox" checked={is.on} disabled={busy} onchange={(e) => set({ on: e.currentTarget.checked })} /><span>{t('Mine automatically')}</span></label>
					<label class="tick"><input type="checkbox" checked={is.half} disabled={busy} onchange={(e) => set({ half: e.currentTarget.checked })} /><span>{t('Use half of the processors, not just one')}</span></label>
					<label class="tick"><input type="checkbox" checked={is.others} disabled={busy} onchange={(e) => set({ others: e.currentTarget.checked })} /><span>{t('Also for the worlds of other people')}</span></label>
				</div>
				<p class="note" role="status" style="margin-block:14px 10px">{now}</p>
				{#if is.trouble}<p class="quiet small">{is.trouble}</p>{/if}
				<p class="quiet small">{t('It never asks for a bigger board itself. For your own worlds only two thirds of your own fee come back, so do not expect a profit. Test coins are worth nothing.')}</p>
			</div>
			<div class="block">
				<Banner is="keys" /><h2>{t('The mining wallet')}</h2>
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
			<div class="block">
				<Banner is="grows" /><h2>{t('Help others grow')}</h2>
				{#if asks.length}<div class="scroll" style="margin-top:10px"><table class="sheetlike">
					<thead><tr><th>{t('Worlds')}</th><th>{t('Board')}</th><th class="n">{t('Whole fee')}</th><th class="n">{t('Yours, two thirds')}</th></tr></thead>
					<tbody>{#each asks as w (w.id)}<tr><td><b>{w.id.slice(0, 6)}</b></td><td>{square(w.asked!.side)}</td><td class="n">{coins(w.asked!.fee)}</td><td class="n"><b>{coins(dukaty((Number(number(w.asked!.fee)) * 2) / 3))}</b></td></tr>{/each}</tbody>
				</table></div>{:else}<p class="quiet" style="margin-top:8px">{t('Nobody is asking for a bigger board now. It keeps looking around.')}</p>{/if}
			</div>
			<div class="block"><Banner is="paid" /><h2>{t('Who gets the fee')}</h2><Parts parts={growing()} /><p class="quiet small" style="margin-top:10px">{t('After three false answers within 30 days you rest for 30 days.')}</p></div>
		</div>
	{/if}
	<Miners />
	{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
{/if}
{#if filling}
	<Form is="lay" title={t('Put coins in')} go={t('Go on')} act={fill} onclose={() => (filling = false)}>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('How many DUKT')}<small>{t('You have {0}', nice(app.look?.balance))}</small><input bind:value={amount} required autofocus inputmode="decimal" autocomplete="off" /></label>
	</Form>
{/if}
