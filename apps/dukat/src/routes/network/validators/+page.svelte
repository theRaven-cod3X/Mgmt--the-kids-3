<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { coins, heard, t } from '#lib/tongue.ts';
	import { day, nice } from '#lib/words.ts';
	import Guests from '#lib/ui/Guests.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';

	const node = $derived(app.node);
	const seats = $derived(app.network?.seats ?? []);
	const signing = $derived(seats.filter((s) => s.power > 0));
	const all = $derived(signing.reduce((n, s) => n + s.power, 0));

	const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
	let stake = $state<string | null>(null);
</script>

<div class="head"><h1>{t('Validators')}</h1>
	{#if app.look}<p>{t('{0|validator signs|validators sign} the blocks. A block needs more than two thirds of the stake that counts.', signing.length)} {signing.length < 4 ? t('With fewer than four equal validators, the chain stands still while one is away.') : ''}</p>{/if}
</div>
{#if !app.look || !app.network}<NoChain />{:else}
	<ul class="list">
		{#each seats as s (s.operator)}
			<li class="block">
				<div class="row">
					<div><h3>{s.name || t('A licence without a validator yet')}{s.signer && s.signer === node?.card?.signer ? ' · ' + t('this computer') : ''}</h3>
						<p class="quiet">{s.power ? [coins(String(s.power)), t('{0}% of the weight', nice(((100 * s.power) / all).toFixed(1))), t('missed {0} of the last {1} blocks', s.missed, s.window)].join(' · ') : s.jailed ? upper(heard(s.jailed)) : s.name ? t('Does not sign now') : s.account}</p>
						<p class="quiet small">{s.revoked ? t('Its licence was taken back.') : t('Licence until {0}', day(s.until))}</p></div>
					{#if app.me && s.power && !s.jailed}<button onclick={() => (stake = s.operator)}>{t('Stake with it')}</button>{/if}
				</div>
				{#if s.power}<div class="bar" style="margin-top:12px"><i style:--w="{(100 * s.power) / all}%"></i></div>{/if}
			</li>
		{/each}
	</ul>

	<section>
		<h2>{t('Let another computer in')}</h2>
		<p class="quiet">{t('It has to be in the same private network as this one. The chain is never opened to the internet, and only computers you name are let in.')}</p>
		<a class="button go" href="/settings/nodes" style="margin-top:14px">{t('Set up nodes')}</a>
		<Guests />
	</section>
{/if}

{#if stake}<StakeForm how="stake" at={stake} onclose={() => (stake = null)} />{/if}
