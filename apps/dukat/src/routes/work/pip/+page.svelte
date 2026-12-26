<script lang="ts">
	// The work for the game's two AIs: today's job, what it brought, and which jobs this computer takes.
	import { app } from '#lib/app.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import Jobs from '#lib/ui/Jobs.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Proof from '#lib/ui/Proof.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import type { Icon } from '#lib/icons.ts';
	import { t } from '#lib/tongue.ts';

	const node = $derived(app.net?.node !== false);
	const signs = $derived(Boolean(app.network?.seats.some((s) => s.account === app.me?.address && !s.revoked && s.name)));
	$effect(() => void pay.look());
	const jobs = $derived(pay.jobs);
	const has = $derived(jobs?.mine?.jobs ?? []);
	async function take(job: string) {
		if (await app.sign({ do: 'offer_jobs', jobs: [...has, job] }, t('The chain knows which jobs you take'))) await pay.look();
	}
	const teaches = $derived<[string, string][]>([['teach', t('Teach Pip’s model in the background')], ['train', t('Teach Pip’s model when the Assembly posts a task')]]);
	const lessons = $derived(teaches.find(([job]) => !has.includes(job))?.[0]);
</script>

{#snippet role(name: string, icon: Icon, does: string, on: boolean, next?: string)}
	<div class="top"><Pixels {icon} size={34} /><h2>{name}</h2></div>
	<p>{does}</p>
	<dl class="facts">
		<div><dt>{t('You need')}</dt><dd>{t('A validator of your own, and Pip’s program on the same computer.')}</dd></div>
		<div><dt>{t('You get')}</dt><dd>{t('A share of the contributor pool for each day with a job that you reported.')}</dd></div>
		<div><dt>{t('Now')}</dt><dd>{on ? t('You take this job.') : signs ? t('It is off.') : t('You have no validator yet.')}</dd></div>
	</dl>
	{#if signs && jobs && next}<div class="acts"><button class="go" onclick={() => take(next)}>{t('Take this job')}</button></div>{/if}
{/snippet}

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Pip and Beep')}</h1><Proof is="PoG" long /><p>{t('The game’s two AIs live on the validators’ computers. Pip plays beside people, and Beep plays against them.')} {t('Each evening the validators’ AIs choose Beep’s plans for the next day. A plan counts when more than half of them agree.')}</p></div>
	{#if !app.look}<NoChain />{:else}
		<div class="pair">
			<section class="block">{@render role(t('Teach Pip'), 'robot', teaches.map(([, does]) => does + '.').join(' '), teaches.some(([job]) => has.includes(job)), lessons)}</section>
			<section class="block">{@render role(t('Play the part of Beep'), 'robot', t('The AI on your computer chooses how Beep plays in tomorrow’s games. It also sends what Pip and Beep decide in a game whose player has closed the app.'), has.includes('beep'), has.includes('beep') ? undefined : 'beep')}</section>
		</div>
		{#if signs}<Jobs />
		{:else}
			<div class="block row" style="margin-top:14px"><div><h2>{t('Jobs for Pip')}</h2><p class="quiet">{t('A validator of your own, and Pip’s program on the same computer.')}</p></div>
				{#if node}<a class="button go" href="/node">{t('My validator')}</a>{/if}</div>
		{/if}
		<p class="quiet small" style="margin-top:14px">{t('The model stays on your computer. The chain sees only which jobs you take and your answer to its daily question.')}</p>
	{/if}
{/if}

<style>
	.top {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.top > :global(svg) {
		flex: none;
		color: var(--pog-word);
	}
	.facts div {
		grid-template-columns: 6.5em minmax(0, 1fr);
	}
	.facts dd {
		font-weight: 550;
	}
</style>
