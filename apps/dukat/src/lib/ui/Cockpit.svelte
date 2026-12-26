<script lang="ts">
	// The validator at a glance: the blocks as they come, and its five hearts.
	import { goto } from '$app/navigation';
	import { app } from '#lib/app.svelte.ts';
	import { dig, FIELD, SPECIES } from '#lib/fossils.ts';
	import { play } from '#lib/play.svelte.ts';
	import { path } from '#lib/tiny.ts';
	import { count, moment, square, until } from '#lib/words.ts';
	import Banner from './Banner.svelte';
	import Fossil from './Fossil.svelte';
	import Lighthouse from './Lighthouse.svelte';
	import Pixels from './Pixels.svelte';
	import Story from './Story.svelte';
	import { nice, t } from '#lib/tongue.ts';

	const node = $derived(app.node);
	const seat = $derived(app.here);
	// The newest block of all, and not only of this computer's.
	const height = $derived(play.now?.height ?? node?.height);
	$effect(() => {
		if (height) void play.readBlocks();
	});
	const before = $derived(play.blocks.filter((b) => b.height < (play.now?.height ?? Infinity)).slice(-6).toReversed());
	const left = (hash: string) => {
		const got = dig(hash);
		return { rest: got?.rest, says: SPECIES.filter((s) => got?.finds[s.id]).map((s) => t(s.name)).join(', ') };
	};

	// The block that grows now and the one after it, twice a second: a block has its seed only for a moment before it is finished.
	const now = $derived(node?.answers && !node.catchingUp ? play.now : null);
	const making = $derived(now ? play.making : null);
	let clock = $state(Date.now());
	$effect(() => {
		if (!node?.answers) return;
		const ask = () => {
			clock = Date.now();
			if (!document.hidden) void play.readMaking();
		};
		ask();
		const every = setInterval(ask, 500);
		return () => clearInterval(every);
	});
	const next = $derived((now?.height ?? node?.height ?? 0) + 1);
	/** Who proposes the next one is known once the one before it is finished. */
	const maker = $derived(making?.height === next ? making : null);

	// What this computer solves is no block but a bigger board for a world. It has a place of its own.
	const search = $derived(play.game?.search ?? null);
	const sought = $derived(play.game?.worlds.find((w) => w.id === search?.world));
	const idle = $derived(play.game?.worlds.find((w) => w.owner === app.me?.address && w.asked && w.id !== search?.world));
	const running = $derived(Boolean(search && !search.found));
	$effect(() => {
		if (height) void play.readGame();
	});
	$effect(() => {
		if (!running) return;
		const clock = setInterval(() => document.hidden || void play.readGame(), 1000);
		return () => clearInterval(clock);
	});

	const blocks = $derived(play.blocks);
	const signing = $derived((node?.power ?? 0) > 0);
	/** Seconds since the newest block, and how long one takes on average. */
	const since = $derived(now ? Math.max(0, clock - now.since) / 1000 : node?.blockTime ? Math.max(0, app.now - Date.parse(node.blockTime) / 1000) : 0);
	const usual = $derived(play.usual);
	const late = $derived(Boolean(node?.answers) && since > Math.max(30, usual * 4));

	const total = $derived(app.network?.seats.reduce((n, s) => n + s.power, 0) ?? 0);
	const share = $derived(seat && total ? (100 * seat.power) / total : 0);
	const made = $derived(blocks.filter((b) => b.ours).length);
	const signed = $derived(blocks.filter((b) => b.signed).length);
	const full = $derived(play.hearts.filter((h) => h.full).length);
	const what = (b: (typeof blocks)[number]) => `${t('Block {0}', b.height)}: ${b.ours ? t('made here') : b.signed ? t('signed here') : t('without a signature from here')}, ${t('{0|transaction|transactions}', b.txs)}, ${t('{0|signature|signatures}', b.signers)}`;
</script>

<div class="block">
	<div class="between"><h2>{!node?.running ? t('Asleep') : !node.answers ? t('Waking up') : late ? t('Waiting for the others') : now ? t('Block {0} grows now', now.height) : t('Block {0} is on its way', next)}</h2>
		{#if node?.answers}<span class="quiet">{late ? t('No block for {0|second|seconds}', Math.round(since)) : t('One about every {0|second|seconds}', Math.round(usual))}</span>{/if}</div>
	{#if now}
		<div class="grows"><Fossil hash={now.hash} height={now.height} since={now.since} every={now.every} /></div>
		<p class="quiet">{now.sealed ? t('It is signed and finished. Its picture grows until the next block comes.') : t('The validators sign it')} <b>{now.ours ? t('Made here') + '.' : t('Another validator made this one.')}</b></p>
	{/if}
	{#if node?.answers}
		<div class="next">
			<h3>{t('Next: block {0}', next)}</h3>
			<!-- A new bar for each block, so it does not run backwards. -->
			{#key next}<div class="bar" aria-hidden="true"><i class="fill" style:--w="{late ? 100 : Math.min(100, (100 * since) / usual)}%" style:background={late ? 'var(--stop)' : null}></i></div>{/key}
			<p class="quiet">{t('A block gets its seed when a validator proposes it. Until then nothing can grow.')} {maker ? (maker.ours ? t('Your computer proposes this one.') : t('Another validator proposes this one.')) : ''} {t('Transactions that wait to go in: {0}', making?.waiting ?? 0)}</p>
		</div>
	{/if}
	{#if node?.answers && node.since}<p class="quiet small" style="margin-top:14px">{t('It has run without a break since {0}, and it goes on when you close this app.', moment(node.since))}</p>{/if}
</div>

<a class="block health" href="/node/health"><span aria-hidden="true">{#each play.hearts as h (h.id)}<i class={{ full: h.full }}><Pixels icon="heart" size={26} /></i>{/each}</span><b>{full === 5 ? t('It is in full health') : t('{0} of 5 hearts', full)}</b></a>

<div class="block"><Lighthouse /></div>

<div class="block">
	<Banner is="stands" /><div class="between"><h2>{t('Finished blocks')}</h2><a class="more" href="/museum">{t('{0} of {1} kinds found', play.facts.kinds, SPECIES.length)}</a></div>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ol class="train" style="margin-top:14px" aria-label={t('The newest blocks, the last one at the end')}>
		{#each blocks as b (b.height)}<li class={b.ours ? 'ours' : b.signed ? 'signed' : ''} title={what(b)}><span class="hush">{what(b)}</span>{#if b.txs}<i aria-hidden="true">{b.txs}</i>{/if}</li>{:else}<li class="none">{node?.running ? t('The blocks come here.') : t('Start the node, and the blocks come here.')}</li>{/each}
	</ol>
	<p class="legend quiet small"><span><i class="ours"></i>{t('Made here')}</span><span><i class="signed"></i>{t('Signed here')}</span><span><i></i>{t('Without you')}</span><span>{t('A number says how many transactions are in it')}</span></p>
	{#if before.length}
		<h3 style="margin-top:18px">{t('What the newest ones left')}</h3>
		<ol class="left">{#each before as s (s.hash)}{const l = $derived(left(s.hash))}<li><svg viewBox="0 0 {FIELD} {FIELD}" aria-hidden="true"><path d={l.rest ? path(l.rest, FIELD) : ''} /></svg><b>✓ {count(s.height)}</b><span class="quiet small">{s.ours ? t('Made here') + '. ' : ''}{l.says || t('Nothing with a name was left')}</span></li>{/each}</ol>
	{/if}
</div>

<div class="block">
	<Banner is="mining" /><h2>{t('The search for your world')}</h2>
	<p class="quiet" style="margin-top:6px">{t('A validator signs blocks and does not solve them. What your computer can solve is a bigger board for a world.')}</p>
	{#if search}
		<h3 style="margin-top:14px">{t('World {0}', search.world.slice(0, 6))}</h3>
		{#if sought?.asked && !search.planet}<p>{sought.asked.round > 1 ? t('Wants round {0}: new squares that keep it developing for {1|generation|generations} more.', sought.asked.round, sought.asked.target) : t('Wants a {0} board that develops for {1|generation|generations}.', square(sought.asked.side), sought.asked.target)}</p>{/if}
		<p style="margin-top:8px;font-weight:800">{search.found ? t('Found. It waits here until you sign it.') : t('Tries: {0}. Time: {1}.', search.tries, until(Math.max(2, search.seconds), 0))}</p>
	{:else if idle}<p style="margin-top:12px">{t('World {0} waits: no computer searches for its bigger board yet.', idle.id.slice(0, 6))}</p>
	{:else}<p style="margin-top:12px">{t('No search runs now. “Grow it” on one of your worlds starts one.')}</p>{/if}
	<div class="acts" style="margin-top:14px"><button class={search?.found || (idle && !search) ? 'go' : ''} onclick={() => goto('/worlds?view=mine')}>{t('Your worlds')}</button></div>
</div>

<div class="gauges">
	<div class="block"><p class="quiet">{t('Your part of the weight')}</p><p class="big">{signing ? nice(share.toFixed(share === 100 ? 0 : 1)) + '%' : t('None')}</p><p class="quiet small">{signing ? t('{0} DUKT stand behind you.', seat?.power ?? node?.power ?? 0) : t('Only a validator has some.')}</p></div>
	<div class="block"><p class="quiet">{t('Of the newest {0} blocks', blocks.length)}</p><p class="big">{made} <small>{t('made')}</small></p><p class="quiet small">{t('You signed {0} of them.', signed)}</p></div>
	<div class="block"><p class="quiet">{t('Made in all')}</p><p class="big">{count(play.kept.dug.n)}</p><p class="quiet small">{t('All the blocks this computer has made.')}</p></div>
</div>

<Story />

<style>
	.health {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 18px;
		padding-block: 14px 16px;
		color: inherit;
	}
	.health span {
		display: flex;
		gap: 6px;
	}
	.health i {
		color: color-mix(in srgb, var(--rule) 45%, transparent);
	}
	.health .full {
		color: #e8506a;
	}
</style>
