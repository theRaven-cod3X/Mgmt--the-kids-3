<script lang="ts">
	// What this computer can do for Pip beside keeping blocks (docs/PIP-NODE.md). Only the wallet that runs the validator offers it.
	import { wallet } from '#lib/api.ts';
	import Banner from './Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { coins, heard, nice, t } from '#lib/tongue.ts';
	import { jobNames } from '#lib/shares.ts';
	import type { Jobs } from '#lib/types.ts';
	import { nothing } from '#lib/words.ts';

	const JOBS = $derived(jobNames());
	let now = $state<Jobs | null>(null);
	/** What is ticked. Nothing yet means: as the chain has it. */
	let ticked = $state<string[] | null>(null);
	const has = $derived(now?.mine?.jobs ?? []);
	const wants = $derived(ticked ?? has);
	const changed = $derived(wants.length !== has.length || wants.some((j) => !has.includes(j)));
	const duty = $derived(now?.mine?.duty ?? '');
	const empty = $derived(nothing(now?.pool));

	const who = $derived(app.me?.address);
	const height = $derived(app.node?.height);
	$effect(() => {
		void height;
		if (who) wallet<Jobs>('jobs', { address: who }).then((got) => (now = got), () => {}); // the room above says why the node is silent
	});
	const tick = (job: string, on: boolean) => (ticked = [...wants.filter((j) => j !== job), ...(on ? [job] : [])]); // jobs that were offered in the terminal stay
	async function offer() {
		if (await app.sign({ do: 'offer_jobs', jobs: wants }, t('The chain knows which jobs you take'))) ticked = null;
	}
</script>

{#if now}
	<div class="block" style="margin-top:14px">
		<Banner is="school" /><h2>{t('Jobs for Pip')}</h2>
		<p class="quiet" style="margin:8px 0 14px">{t('Your computer can also work for Pip. The chain gives it one job a day, at midnight UTC. The weight of your validator stays the same.')}</p>
		<fieldset class="ticks" style="margin:0"><legend class="hush">{t('Jobs for Pip')}</legend>
			{#each Object.entries(JOBS) as [job, does] (job)}<label class="tick"><input type="checkbox" checked={wants.includes(job)} onchange={(e) => tick(job, e.currentTarget.checked)} /><span>{does}</span></label>{/each}
		</fieldset>
		{#if wants.includes('proofs')}<p class="note" style="margin-top:10px">{t('Hidden walks: the player pays 1 groš for each proof, not the pool. Your computer learns where that player walks, so keep it to yourself.')}</p>{/if}
		{#if wants.includes('gate')}<p class="note" style="margin-top:10px">{t('Letting others in: your node has to be open in your Tailscale network. Its address there goes on the chain, where everybody can read it. For strangers it leads nowhere.')}</p>{/if}
		{#if changed}<div class="acts" style="margin-top:14px"><button class="go" onclick={offer}>{wants.length ? t('Offer these jobs') : t('Take no more jobs')}</button>{#if ticked}<button class="cancel" onclick={() => (ticked = null)}>{t('Cancel')}</button>{/if}</div>{/if}
		{#if has.length || !nothing(now.mine?.earned)}
			<dl class="facts" style="margin-top:18px">
				<div><dt>{t('Today’s job')}</dt><dd>{duty ? (JOBS[duty] ?? duty) : t('None yet. The next sharing is at midnight UTC.')}</dd></div>
				<div><dt>{t('Earned with jobs')}</dt><dd>{nothing(now.mine?.earned) ? t('Nothing so far') : coins(now.mine?.earned)}</dd></div>
			</dl>
		{/if}
		{#if duty && duty !== 'train'}
			{#if now.self}
				<p style="margin-top:14px">{t('This computer does your jobs by itself while the app runs.')}</p>
				{#if now.snag}<p class="note" style="margin-top:10px">{heard(now.snag[0].toUpperCase() + now.snag.slice(1) + '.')}</p>{/if}
			{:else if now.mine?.reported}<p style="margin-top:14px">{t('You reported today')}</p>
			{:else}<p style="margin-top:14px">{t('Report once before midnight UTC. Without a report this day is not paid.')}</p>{/if}
			{#if now.self}<!-- nothing to press -->{:else if now.pip}<p class="note" style="margin-top:10px">{heard(now.pip[0].toUpperCase() + now.pip.slice(1) + '.')}</p>
			{:else}<div class="acts" style="margin-top:12px"><button class={now.mine?.reported ? '' : 'go'} onclick={() => app.sign({ do: 'report_day' }, t('You reported today'))}>{t('Report today’s work')}</button></div>{/if}
		{/if}
		<p class={empty ? 'note' : 'quiet small'} style="margin-top:14px">{empty ? t('The pool for these jobs is empty, so they pay nothing now. The Assembly can fill it by a vote.') : t('The pool holds {0} DUKT for this. Each day everyone who had a job and reported shares a part of it, from a budget for the whole year.', nice(now.pool))}</p>
	</div>
{/if}
