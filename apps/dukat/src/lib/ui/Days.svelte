<script lang="ts">
	// What came in on each of the last days, one bar a day, in groš.
	import { app } from '#lib/app.svelte.ts';
	import { dukaty } from '#lib/away.ts';
	import { lately, type Kind } from '#lib/pay.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import { coins, date, t } from '#lib/tongue.ts';

	let { many, kinds, title }: { many: number; kinds: Kind[]; title: string } = $props();
	const NAMES = $derived<Record<Kind, string>>({ mining: t('Mining'), jobs: t('Jobs for Pip'), stake: t('Staking') });
	const days = $derived(lately(pay.diary, new Date(app.now * 1000), many).map((d) => ({ ...d, all: kinds.reduce((n, k) => n + (d[k] ?? 0), 0) })));
	const most = $derived(Math.max(...days.map((d) => d.all)));
	const sum = $derived(days.reduce((n, d) => n + d.all, 0));
	const said = (n: number) => coins(dukaty(n));
	/** The best day and today carry their number. The others tell theirs when asked. */
	const told = $derived(new Set([days.findIndex((d) => d.all === most), days.length - 1].filter((i) => days[i]?.all)));
	const words = (d: (typeof days)[number]) => `${date(d.at, { day: 'numeric', month: 'long' })}: ${d.all ? kinds.filter((k) => d[k]).map((k) => `${NAMES[k]} ${said(d[k]!)}`).join(', ') : t('Nothing so far')}`;
</script>

<div class="block">
	<div class="between"><h2>{title}</h2>{#if sum}<b>{said(sum)}</b>{/if}</div>
	{#if sum}
		{#if kinds.length > 1}<p class="legend quiet small">{#each kinds as k (k)}<span><i class={k}></i>{NAMES[k]}</span>{/each}</p>{/if}
		<ol class="days">
			{#each days as d, i (d.at.getTime())}
				<li title={words(d)}><span class="hush">{words(d)}</span>
					<b aria-hidden="true">{told.has(i) ? said(d.all) : ''}</b>
					<div aria-hidden="true">{#each kinds.toReversed() as k (k)}{#if d[k]}<i class={k} style:height="{(100 * d[k]) / most}%"></i>{/if}{/each}</div>
					<small aria-hidden="true">{date(d.at, many > 7 ? { day: 'numeric' } : { weekday: 'short' })}</small></li>
			{/each}
		</ol>
	{:else}<p class="quiet" style="margin-top:8px">{t('Nothing so far')}</p>{/if}
	<p class="quiet small" style="margin-top:12px">{t('Counted on this computer. What came while Dukát was closed is shared out over those days.')}</p>
</div>

<style>
	.days {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 6px;
		margin: 16px 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
		gap: 5px;
		text-align: center;
	}
	b {
		min-height: 1.4em;
		font-size: 0.86rem;
		white-space: nowrap;
	}
	li:last-child b {
		justify-self: end;
	}
	li > div {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: 2px;
		width: min(100%, 34px);
		height: 110px;
		box-shadow: inset 0 -2px 0 var(--rule);
	}
	small {
		color: var(--quiet);
	}
	i.mining {
		background: var(--pow);
	}
	i.jobs {
		background: var(--pog);
	}
	i.stake {
		background: var(--pos);
	}
</style>
