<script lang="ts">
	// Giving something back: an idea, time or test coins. Who gets which part of the coins stands beside the button (donate.go).
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { coins, nice, t, typed } from '#lib/tongue.ts';
	import { nothing } from '#lib/words.ts';

	const look = $derived(app.look);
	let amount = $state('10');
	/** In millionths, shared as the wallet program does it. Its form shows the parts once more before anybody signs. */
	const parts = $derived.by(() => {
		const all = Math.round(Number(typed(amount)) * 1e6);
		const founder = Math.floor(all / 5);
		return founder > 0 ? { treasury: String((all - founder) / 1e6), founder: String(founder / 1e6) } : null;
	});
	async function give(e: SubmitEvent) {
		e.preventDefault();
		await app.sign({ do: 'donate', amount }, t('Thank you'));
	}
</script>

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Donate')}</h1><p>{t('This chain belongs to the people who build it. You can give an idea, your time or test coins. A gift buys no votes and no advantage.')}</p></div>
	{#if !look}<NoChain />{:else}
		<div class="cols">
			<section class="block">
				<Banner is="idea" /><h2>{t('An idea')}</h2>
				<p>{t('Write it down as a proposal. The members talk about it and vote.')}</p>
				<div class="acts"><a class="button go" href="/assembly">{t('Propose something')}</a></div>
			</section>
			<section class="block">
				<Banner is="time" /><h2>{t('Your time')}</h2>
				<p>{t('Let your computer help the chain, or do some work for everyone, such as a translation, a lesson or music.')}</p>
				<div class="acts"><a class="button go" href="/work">{t('Take part')}</a><a class="button" href="/common">{t('Grants')}</a></div>
			</section>
			<form class="block" onsubmit={give}>
				<Banner is="pay" /><h2>{t('Test coins')}</h2>
				<p>{t('Of each gift, 80% goes to the treasury, which the Assembly spends by a vote. 20% goes to the Founder, who builds this.')}</p>
				<label>{t('How many DUKT')}<small>{t('You have {0}', nice(look.balance))}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
				<dl class="facts" aria-live="polite">
					<div><dt>{t('The treasury')}</dt><dd>{parts ? coins(parts.treasury) : '–'}</dd></div>
					<div><dt>{t('The Founder')}</dt><dd>{parts ? coins(parts.founder) : '–'}</dd></div>
				</dl>
				<p class="quiet small">{t('Test coins. They are worth nothing.')} {t('A gift cannot be called back.')}</p>
				<div class="acts"><button class="go" disabled={!parts || nothing(look.balance)}>{t('Give')}</button></div>
			</form>
		</div>
		<p class="quiet" style="margin-top:16px">{t('The treasury holds {0} DUKT now.', nice(look.treasury))}</p>
	{/if}
{/if}

<style>
	.cols > * {
		display: grid;
		gap: 14px;
	}
</style>
