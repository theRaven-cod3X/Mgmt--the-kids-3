<script lang="ts">
	// All the work a computer can do for the chain on one page: what each needs, what it brings, and how it stands now.
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import BeforePay from '#lib/ui/BeforePay.svelte';
	import Days from '#lib/ui/Days.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Proof, { type Kind } from '#lib/ui/Proof.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { jobNames } from '#lib/shares.ts';
	import type { Icon } from '#lib/icons.ts';
	import { coins, nice, t } from '#lib/tongue.ts';
	import { count, day, nothing, number } from '#lib/words.ts';

	const look = $derived(app.look);
	const node = $derived(app.net?.node !== false);
	const seat = $derived(app.network?.seats.find((s) => s.account === app.me?.address && !s.revoked));
	const bond = $derived(app.network?.bond ?? '1000');
	/** What counts as the validator's own stake: the coins its own wallet has put behind it. */
	const own = $derived(look?.validators.find((v) => v.operator === seat?.operator)?.mine ?? '0');
	const part = $derived(Math.min(100, (100 * Number(number(own))) / Number(number(bond))));
	const guests = $derived((app.net?.guests ?? []).filter((g) => !g.refused).length);
	const open = $derived(app.net?.way === 'host');

	const { mining, jobs } = $derived(pay);
	$effect(() => void pay.look());
	const has = $derived(jobs?.mine?.jobs ?? []);
	const JOBS = $derived(jobNames());
	const signs = $derived(Boolean(seat && seat.power > 0));
	const weight = $derived(app.network?.seats.reduce((n, s) => n + s.power, 0) ?? 0);
	/** What makes a validator whole. Only the first two are asked for by the chain. */
	const whole = $derived<[string, boolean][]>([
		[t('Your own stake: {0} of {1} DUKT', nice(own), nice(bond)), part >= 100],
		[t('Licence'), Boolean(seat)],
		[t('Others can connect') + (guests ? ` (${count(guests)})` : ''), open],
		[t('It mines as well'), Boolean(mining?.on)]
	]);
</script>

{#snippet head(name: string, icon: Icon, proof: Kind, on: boolean | 'soon')}
	<Banner is={({ PoW: 'mining', PoG: 'bots', PoS: 'towers', ZK: 'proofs' } as const)[proof]} />
	<div class="top"><Pixels {icon} size={34} /><div><h2>{name}</h2><Proof is={proof} long /></div>{#if on === 'soon'}<span class="soon">{t('Planned')}</span>{:else}<span class={['on', on && 'yes']}>{on ? t('It runs.') : t('It is off.')}</span>{/if}</div>
{/snippet}
{#snippet lines(all: [string, string][])}
	<dl class="lines">{#each all as [what, says] (what)}<div><dt>{what}</dt><dd>{says}</dd></div>{/each}</dl>
{/snippet}
{#snippet facts(need: string, get: string, now: string)}
	<dl class="facts">
		<div><dt>{t('You need')}</dt><dd>{need}</dd></div>
		<div><dt>{t('You get')}</dt><dd>{get}</dd></div>
		<div><dt>{t('Now')}</dt><dd>{now}</dd></div>
	</dl>
{/snippet}

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Mining and jobs')}</h1><p>{t('Four ways to do something for the chain. Choose one, or several at once.')}</p></div>
	{#if !look}<NoChain />{:else}
		<BeforePay />
		<Days many={7} kinds={['mining', 'jobs', 'stake']} title={t('This week')} />
		<div class="pair" style="margin-top:14px">
			<section class="block work pow">
				{@render head(t('Mining'), 'pick', 'PoW', Boolean(mining?.on))}
				<p>{t('Your computer looks for the bigger boards that world owners ask for. Whoever finds one first makes that world grow.')}</p>
				{#if mining?.on}{@render lines([
					[t('Now'), mining.world ? t('World {0}', mining.world.slice(0, 6)) : t('Nothing so far')],
					[t('Tries'), count(mining.tries ?? 0)],
					[t('Boards found'), count(mining.found)],
					[t('Fees received'), coins(mining.paid)]
				])}{:else}{@render facts(
					t('{0} DUKT as a deposit that comes back, and a little for fees.', nice(mining?.stake ?? '1')),
					t('Two thirds of the fee that the owner of the world has set aside. No new coins are made for it.'),
					t('It is off.')
				)}{/if}
				<div class="acts">{#if node}<a class="button go" href="/work/mining">{t('Mining')}</a>{/if}<a class="button" href="/worlds">{t('Create the block world')}</a></div>
			</section>
			<section class="block work pog">
				{@render head(t('Pip and Beep'), 'robot', 'PoG', signs && has.length > 0)}
				<p>{t('Your computer can also work for Pip. The chain gives it one job a day, at midnight UTC. The weight of your validator stays the same.')}</p>
				{#if signs && has.length}{@render lines([
					[t('Today’s job'), JOBS[jobs?.mine?.duty ?? ''] ?? t('None yet. The next sharing is at midnight UTC.')],
					[t('Earned with jobs'), nothing(jobs?.mine?.earned) ? t('Nothing so far') : coins(jobs?.mine?.earned)]
				])}{:else}{@render facts(
					t('A validator of your own, and Pip’s program on the same computer.'),
					t('A share of the contributor pool for each day with a job that you reported.'),
					signs ? t('It is off.') : t('You have no validator yet.')
				)}{/if}
				{#if jobs && nothing(jobs.pool)}<p class="note">{t('The pool for these jobs is empty, so they pay nothing now. The Assembly can fill it by a vote.')}</p>{/if}
				<div class="acts"><a class="button go" href="/work/pip">{t('Jobs for Pip')}</a></div>
			</section>
			<section class="block work pos">
				{@render head(t('Run a validator'), 'stake', 'PoS', signs)}
				<p>{t('Your computer signs the blocks and checks every game. With an invitation others can connect to it and mine through it, and it can mine as well.')}</p>
				{#if seat && signs}{@render lines([
					[t('Weight'), nice(((100 * seat.power) / weight).toFixed(1)) + '%'],
					[t('Missed'), seat.missed ? t('{0} of the last {1}', seat.missed, seat.window) : t('None of the last {0} blocks', seat.window)],
					[t('Licence'), t('Until {0}', day(seat.until))]
				])}{:else}{@render facts(
					t('{0} DUKT of your own, and a licence that the Assembly gives by a vote.', nice(bond)),
					t('5% a year on what is staked with you, in test coins, a little with every block that you signed. You keep up to 10% of what others earn with you.'),
					seat?.jailed ? t('It runs, and signs nothing') : t('You have no validator yet.')
				)}{/if}
				<div class="bar thin" aria-hidden="true"><i style:--w="{part}%"></i></div>
				<ul class="whole">{#each whole as [what, done] (what)}<li class={{ done }}><span aria-hidden="true">{done ? '✓' : '○'}</span>{what}<span class="hush">{done ? t('Yes') : t('No')}</span></li>{/each}</ul>
				<div class="acts">{#if node}<a class="button go" href="/node">{t('My validator')}</a><a class="button" href="/invite">{t('Invitations')}</a>{/if}</div>
			</section>
			<section class="block work zk">
				{@render head(t('Proofs'), 'proof', 'ZK', 'soon')}
				<p>{t('Your computer makes proofs for players whose phone or browser is slow. A proof shows that a hidden move was allowed, without showing the move.')}</p>
				<div class="acts"><a class="button" href="/work/proofs">{t('How it works')}</a></div>
			</section>
		</div>
		<div class="block row" style="margin-top:14px"><div><h2>{t('Stake')}</h2><p class="quiet">{t('You put coins behind a validator. They earn a part of its pay, and share its loss if it signs twice.')} {nothing(look.staked) ? '' : t('Staked') + ' ' + coins(look.staked) + '.'}</p></div><a class="button go" href="/stake">{t('Staking')}</a></div>
	{/if}
{/if}

<style>
	.work {
		border-top: 6px solid var(--c);
	}
	.pow {
		--c: var(--pow);
		--ink-of: var(--pow-word);
	}
	.pog {
		--c: var(--pog);
		--ink-of: var(--pog-word);
	}
	.pos {
		--c: var(--pos);
		--ink-of: var(--pos-word);
	}
	.zk {
		--c: var(--zk);
		--ink-of: var(--zk-word);
	}
	.top {
		display: flex;
		align-items: flex-start;
		gap: 14px;
	}
	.top > :global(svg) {
		flex: none;
		margin-top: 4px;
		color: var(--ink-of);
	}
	.top > div {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 5px;
		justify-items: start;
	}
	.on {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: 800;
	}
	.on::before {
		content: '';
		width: 12px;
		height: 12px;
		background: var(--rule);
	}
	.yes::before {
		background: var(--ok);
	}
	.facts div {
		grid-template-columns: 6.5em minmax(0, 1fr);
	}
	.facts dd {
		font-weight: 550;
	}
	.whole {
		list-style: none;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	.whole li {
		display: flex;
		gap: 10px;
		color: var(--quiet);
	}
	.whole .done {
		color: inherit;
		font-weight: 750;
	}
</style>
