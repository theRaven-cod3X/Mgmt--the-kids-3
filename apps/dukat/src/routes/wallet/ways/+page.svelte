<script lang="ts">
	// Every way to do something for the chain on one page: what each needs, what it brings, and how it stands now.
	import { wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { coins, nice, t } from '#lib/tongue.ts';
	import type { Jobs, Mining } from '#lib/types.ts';
	import { count, nothing, number } from '#lib/words.ts';

	const look = $derived(app.look);
	const node = $derived(app.net?.node !== false);
	const seat = $derived(app.network?.seats.find((s) => s.account === app.me?.address && !s.revoked));
	const bond = $derived(app.network?.bond ?? '1000');
	/** What counts as the validator's own stake: the coins its own wallet has put behind it. */
	const own = $derived(look?.validators.find((v) => v.operator === seat?.operator)?.mine ?? '0');
	const part = $derived(Math.min(100, (100 * Number(number(own))) / Number(number(bond))));
	const guests = $derived((app.net?.guests ?? []).filter((g) => !g.refused).length);
	const open = $derived(app.net?.way === 'host');

	let mining = $state<Mining | null>(null);
	let jobs = $state<Jobs | null>(null);
	const who = $derived(app.me?.address);
	const height = $derived(look?.height);
	$effect(() => {
		void height;
		if (!who) return;
		if (node) wallet<Mining>('mining', { mining: {} }).then((got) => (mining = got), () => {});
		wallet<Jobs>('jobs', { address: who }).then((got) => (jobs = got), () => {}); // a chain without jobs
	});
	const has = $derived(jobs?.mine?.jobs ?? []);
	const signs = $derived(Boolean(seat && seat.power > 0));
	/** What makes a validator whole. Only the first two are asked for by the chain. */
	const whole = $derived<[string, boolean][]>([
		[t('Your own stake: {0} of {1} DUKT', nice(own), nice(bond)), part >= 100],
		[t('Licence'), Boolean(seat)],
		[t('Others can connect') + (guests ? ` (${count(guests)})` : ''), open],
		[t('It mines as well'), Boolean(mining?.on)]
	]);
</script>

{#snippet facts(need: string, get: string, now: string)}
	<dl class="facts">
		<div><dt>{t('You need')}</dt><dd>{need}</dd></div>
		<div><dt>{t('You get')}</dt><dd>{get}</dd></div>
		<div><dt>{t('Now')}</dt><dd>{now}</dd></div>
	</dl>
{/snippet}

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Take part')}</h1><p>{t('Four ways to do something for the chain. Choose one, or several at once.')}</p></div>
	{#if !look}<NoChain />{:else}
		<div class="ways">
			<section class="block">
				<div><h2>{t('Stake')}</h2><p class="proof">Proof of Stake · PoS</p></div>
				<p>{t('You put coins behind a validator. They earn a part of its pay, and share its loss if it signs twice.')}</p>
				{@render facts(t('A few DUKT. They stay yours, and you can take them back.'), t('A part of the validator’s pay, up to 5% a year in test coins.'), nothing(look.staked) ? t('Nothing so far') : t('Staked') + ' ' + coins(look.staked))}
				<div class="acts"><a class="button go" href="/stake">{t('Staking')}</a></div>
			</section>
			<section class="block">
				<div><h2>{t('Mine')}</h2><p class="proof">Proof of Work · PoW</p></div>
				<p>{t('Your computer looks for the bigger boards that world owners ask for. Whoever finds one first makes that world grow.')}</p>
				{@render facts(
					t('{0} DUKT as a deposit that comes back, and a little for fees.', nice(mining?.stake ?? '1')),
					t('Two thirds of the fee that the owner of the world has set aside. No new coins are made for it.'),
					!mining?.on ? t('It is off.') : t('Boards found on this chain: {0}. Fees received: {1} DUKT.', count(mining.found), nice(mining.paid))
				)}
				<div class="acts">{#if node}<a class="button go" href="/wallet/mining">{t('Automatic mining')}</a>{/if}<a class="button" href="/worlds">{t('Create the block world')}</a></div>
			</section>
			<section class="block">
				<div><h2>{t('Teach Pip')}</h2><p class="proof">Proof of Game · PoG</p></div>
				<p>{t('Your computer trains Pip’s model when the Assembly posts a task. This is the useful part of Proof of Game. Playing alone pays nothing.')}</p>
				{@render facts(
					t('A validator of your own, and Pip’s program on the same computer.'),
					t('A share of the contributor pool for each day with a job that you reported.'),
					has.includes('train') ? t('You take this job.') : signs ? t('It is off.') : t('You have no validator yet.')
				)}
				{#if jobs && nothing(jobs.pool)}<p class="note">{t('The pool for these jobs is empty, so they pay nothing now. The Assembly can fill it by a vote.')}</p>{/if}
				<div class="acts">
					{#if signs && jobs && !has.includes('train')}<button class="go" onclick={() => app.sign({ do: 'offer_jobs', jobs: [...has, 'train'] }, t('The chain knows which jobs you take'))}>{t('Take this job')}</button>{/if}
					{#if node}<a class="button" href="/node">{t('My validator')}</a>{/if}
				</div>
			</section>
			<section class="block">
				<div><h2>{t('Run a validator')}</h2><p class="proof">PoS · PoW · PoG</p></div>
				<p>{t('Your computer signs the blocks and checks every game. With an invitation others can connect to it and mine through it, and it can mine as well.')}</p>
				{@render facts(
					t('{0} DUKT of your own, and a licence that the Assembly gives by a vote.', nice(bond)),
					t('5% a year on what is staked with you, in test coins, a little with every block that you signed. You keep up to 10% of what others earn with you.'),
					seat?.jailed ? t('It runs, and signs nothing') : signs ? t('It runs, and signs blocks') : t('You have no validator yet.')
				)}
				<div class="bar thin" aria-hidden="true"><i style:--w="{part}%"></i></div>
				<ul class="whole">{#each whole as [what, done] (what)}<li class={{ done }}><span aria-hidden="true">{done ? '✓' : '○'}</span>{what}<span class="hush">{done ? t('Yes') : t('No')}</span></li>{/each}</ul>
				<div class="acts">{#if node}<a class="button go" href="/node">{t('My validator')}</a><a class="button" href="/invite">{t('Invitations')}</a>{/if}</div>
			</section>
		</div>
	{/if}
{/if}

<style>
	.ways {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
		gap: 14px;
	}
	.ways section {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.ways .acts {
		margin-top: auto;
	}
	.facts div {
		grid-template-columns: 6.5em minmax(0, 1fr);
	}
	.facts dd {
		font-weight: 550;
	}
	.proof {
		color: var(--hue);
		font-weight: 800;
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
