<script lang="ts">
	// The whole chain at a glance: its blocks, its validators, what its pools hold, and what is planned for it.
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import coin from '$art/coin.png';
	import gros from '#lib/gros.png';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Table, { enough, type Chair } from '#lib/ui/Table.svelte';
	import { nice, t } from '#lib/tongue.ts';
	import { count } from '#lib/words.ts';

	const look = $derived(app.look);
	const signing = $derived((app.network?.seats ?? []).filter((s) => s.power > 0));
	const all = $derived(signing.reduce((n, s) => n + s.power, 0));
	const mine = $derived((signer: string) => signer !== '' && signer === app.node?.card?.signer);
	$effect(() => void pay.look());

	let asleep = $state<string[]>([]);
	const chairs = $derived(signing.map((s): Chair => ({ id: s.operator, name: s.name + (mine(s.signer) ? ' · ' + t('this computer') : ''), power: s.power, awake: !asleep.includes(s.operator) })));
	const ROOMS = $derived([
		[t('Coins, members, votes and licences'), coin],
		[t('Worlds and planets'), coin],
		[t('Games, city moves, daily jobs and proofs'), gros]
	]);
</script>

<div class="head"><h1>{t('The chain')}</h1></div>
{#if !look || !app.network}<NoChain />{:else}
	<div class="set">
		<div class="gauges four">
			<div class="block"><p class="quiet">{t('Newest block')}</p><p class="big">{count(look.height)}</p>{#if app.node?.answers}<p class="quiet small">{t('One about every {0|second|seconds}', Math.round(play.usual))}</p>{/if}</div>
			<div class="block"><p class="quiet">{t('Validators')}</p><p class="big">{count(signing.length)}</p></div>
			<div class="block"><p class="quiet">{t('Members')}</p><p class="big">{count(look.members)}</p></div>
			<div class="block"><p class="quiet">{t('Worlds')}</p><p class="big">{count(play.game?.worlds.length ?? 0)}</p></div>
		</div>
		<div class="block"><div class="between"><h2>{t('Validators')}</h2><a class="more" href="/network/validators">{t('See all')}</a></div>
			<div class="scroll"><table class="sheetlike"><thead><tr><th>{t('Validator')}</th><th>{t('Weight')}</th><th class="n">{t('Missed')}</th></tr></thead>
				<tbody>{#each signing as s (s.operator)}<tr><td><b>{s.name}</b>{#if mine(s.signer)}<span class="quiet">{' · ' + t('this computer')}</span>{/if}</td>
					<td><span class="load"><i style:--w="{(100 * s.power) / all}%"></i></span> {nice(((100 * s.power) / all).toFixed(1))}%</td><td class="n">{count(s.missed)}</td></tr>{/each}</tbody></table></div></div>
		{#if chairs.length > 1}
			<div class="block">
				<Banner is="sleeps" /><h2>{t('What if one sleeps?')}</h2>
				<p class="quiet" style="margin:6px 0 14px">{t('These are the validators of your chain. Send one to sleep and see what would happen. This is only a picture, and nobody notices.')}</p>
				<Table {chairs} toggle={(id) => (asleep = asleep.includes(id) ? asleep.filter((a) => a !== id) : [...asleep, id])} middle={enough(chairs) ? t('Goes on') : t('Waits')} under={enough(chairs) ? t('new blocks come') : t('no new block')} />
			</div>
		{/if}
		<div class="gauges four">
			<div class="block"><p class="quiet">{t('The treasury')}</p><p class="big">{nice(look.treasury)} <small>DUKT</small></p></div>
			{#if pay.jobs}<div class="block"><p class="quiet">{t('Daily jobs')}</p><p class="big">{nice(pay.jobs.pool)} <small>DUKT</small></p></div>{/if}
		</div>
		<div class="block"><Banner is="rooms" /><div class="between"><h2>{t('Three rooms in every block')}</h2><span class="soon">{t('Planned')}</span></div>
			<p class="quiet">{t('Each room gets space of its own, so a busy game never blocks a vote.')}</p>
			<ul class="rooms3">{#each ROOMS as [holds, face] (holds)}<li><img src={face} alt="" width="40" height="40" /><p>{holds}</p></li>{/each}</ul></div>
	</div>
{/if}

<style>
	.load {
		display: inline-block;
		width: 90px;
		height: 12px;
		margin-inline-end: 8px;
		background: var(--well);
	}
	.load i {
		display: block;
		width: var(--w);
		height: 100%;
		background: var(--pos);
	}
	.rooms3 {
		list-style: none;
		margin: 14px 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
		gap: 14px;
	}
	.rooms3 li {
		display: flex;
		gap: 12px;
		align-items: center;
	}
</style>
