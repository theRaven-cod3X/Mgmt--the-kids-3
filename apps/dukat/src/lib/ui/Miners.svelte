<script lang="ts">
	// The machines on this computer that only mine (deploy/dukat-miners.sh). They join the validator's node and sign no blocks.
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import { coins, t } from '#lib/tongue.ts';
	import type { Miner } from '#lib/types.ts';
	import { count, number } from '#lib/words.ts';
	import Form from './Form.svelte';
	import { run, work } from './Work.svelte';

	/** What each machine needs once: a stake for one world, and enough for the fees. */
	const FIRST = '2';
	const miners = $derived(app.node?.miners ?? []);
	/** Too little for a stake, and none of its coins are at work or on their way back. */
	const poor = (m: Miner) => !m.stand!.leaving?.length && !['looking', 'handing'].includes(m.stand!.state) && Number(number(m.stand!.balance ?? '0')) < 1.02;
	const hungry = $derived(miners.filter((m) => m.running && !m.silent && m.stand?.on && m.stand.address && poor(m)));
	const found = $derived(miners.reduce((n, m) => n + (m.stand?.found ?? 0), 0));

	function how(m: Miner) {
		if (m.failing) return t('It stops again and again');
		if (!m.running) return t('It stands still');
		if (!m.stand || m.silent) return t('It is starting');
		switch (m.stand.state) {
			case 'looking': return m.stand.world ? t('It is looking for a board for world {0}. {1} tries so far.', m.stand.world.slice(0, 6), count(m.stand.tries ?? 0)) : t('One moment');
			case 'handing': return t('It is handing in a board.');
			case 'nothing': return t('Nobody is asking for a bigger board now. It keeps looking around.');
			case 'coins': return t('It needs coins before it can begin.');
			case 'battery': return t('It rests while this computer runs on its battery.');
			case 'trouble': return t('It could not go on and tries again in a minute.');
			case 'off': return t('It is sending its coins back to you.');
			default: return t('One moment');
		}
	}
	const start = (m: Miner) => run(t('Starting'), t('It runs.'), { do: 'miner_start', name: m.name });
	const stop = (m: Miner) => run(t('Stopping.'), t('It stands still. Your coins are safe.'), { do: 'miner_stop', name: m.name });
	let emptying = $state<Miner | null>(null);
	async function empty() {
		const name = emptying!.name;
		emptying = null;
		await run(t('One moment'), t('It is sending its coins back to you.'), { do: 'miner_back', name });
	}
</script>

{#if miners.length}<section>
	<h2>{t('Machines that mine')}</h2>
	<p class="quiet">{t('They join your validator’s node and look for the bigger boards that world owners ask for. They sign no blocks, and what they earn comes to your wallet by itself.')}</p>
	{#if found}<p class="quiet">{t('Boards found')}: {count(found)}</p>{/if}
	{#if hungry.length}<div class="note row" style="margin-top:12px"><p>{t('Machines that wait for their first coins: {0}. Each needs {1} DUKT, as a deposit and for fees. One signature is enough.', hungry.length, FIRST)}</p>
		<button class="go" disabled={!app.me || Boolean(work.now)} onclick={() => app.sign({ do: 'supply', each: hungry.map((m) => m.stand!.address!), amount: FIRST }, t('Sent'))}>{t('Give them coins')}</button></div>{/if}
	<ul class="list" style="margin-top:12px">
		{#each miners as m (m.name)}
			<li class="row"><div><p><b>{m.name}</b>{#if m.stand}{' '}<span class="quiet">· {t('Boards found')}: {count(m.stand.found)} · {t('Fees received')}: {coins(m.stand.paid)}{m.stand.balance ? ' · ' + t('Has {0} DUKT.', number(m.stand.balance)).replace(/[.。।]$/, '') : ''}</span>{/if}</p>
					<p class="quiet small">{how(m)}</p>
					{#if m.running && m.stand?.trouble}<p class="quiet small">{m.stand.trouble}</p>{/if}</div>
				<div class="acts">
					{#if m.running && m.stand?.on && !hungry.includes(m)}<button aria-label="{t('Send coins back')}: {m.name}" disabled={Boolean(work.now)} onclick={() => (emptying = m)}>{t('Send coins back')}</button>{/if}
					{#if (m.running && m.stand?.on !== false) || m.failing}<button class="cancel" aria-label="{t('Stop')}: {m.name}" disabled={Boolean(work.now)} onclick={() => stop(m)}>{t('Stop')}</button>
					{:else}<button class="go" aria-label="{t('Start')}: {m.name}" disabled={Boolean(work.now)} onclick={() => start(m)}>{t('Start')}</button>{/if}
				</div></li>
		{/each}
	</ul>
	{#if pay.jobs?.before?.includes('board')}<p class="quiet small" style="margin-top:12px">{t('The first board for your validator’s wallet is left to you, because your validator is paid only after its own wallet has mined one.')}</p>{/if}
</section>{/if}

{#if emptying}
	<Form title={t('Send the coins of {0} back?', emptying.name)} go={t('Send coins back')} act={empty} onclose={() => (emptying = null)}>
		<p>{t('It stops mining and sends you everything it has. What stands behind a world follows 7 days later.')}</p>
	</Form>
{/if}
