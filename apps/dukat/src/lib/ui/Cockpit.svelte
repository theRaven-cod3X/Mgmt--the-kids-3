<script lang="ts">
	// The validator at a glance: the blocks as they come, and its five hearts.
	import { goto } from '$app/navigation';
	import { nodeMaking } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { SPECIES } from '#lib/fossils.ts';
	import { play } from '#lib/play.svelte.ts';
	import type { Making } from '#lib/types.ts';
	import { count, moment, square, until } from '#lib/words.ts';
	import Fossil from './Fossil.svelte';
	import Lighthouse from './Lighthouse.svelte';
	import Pixels from './Pixels.svelte';
	import Story from './Story.svelte';
	import { nice, t } from '#lib/tongue.ts';

	const node = $derived(app.node);
	const seat = $derived(app.here);
	const height = $derived(node?.height);
	$effect(() => {
		if (height) void play.readBlocks();
	});
	// One block after the other is dug up here. The next one waits until this one has been looked at.
	let stone = $state.raw(play.stone);
	let looked = $state(true);
	$effect(() => {
		if (!play.stone || (stone && !looked) || play.stone.hash === stone?.hash) return;
		stone = play.stone;
		looked = false;
	});
	let pause: ReturnType<typeof setTimeout>;
	const rests = () => (pause = setTimeout(() => (looked = true), 5000));
	$effect(() => () => clearTimeout(pause));

	// The block in the making, twice a second: its steps are quick.
	let making = $state<Making | null>(null);
	$effect(() => {
		if (!node?.answers) return void (making = null);
		let asking = false;
		const clock = setInterval(async () => {
			if (asking || document.hidden) return;
			asking = true;
			making = await nodeMaking().catch(() => null);
			asking = false;
		}, 500);
		return () => clearInterval(clock);
	});
	const STEPS = [t('It collects payments and votes'), t('A validator proposes it'), t('The validators sign it')];
	const next = $derived(making?.height ?? (node?.height ?? 0) + 1);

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
	const since = $derived(node?.blockTime ? Math.max(0, app.now - Date.parse(node.blockTime) / 1000) : 0);
	const usual = $derived(blocks.length > 2 ? Math.max(1, (Date.parse(blocks[blocks.length - 1].time) - Date.parse(blocks[0].time)) / 1000 / (blocks.length - 1)) : 5);
	const late = $derived(Boolean(node?.answers) && since > Math.max(30, usual * 4));

	const total = $derived(app.network?.seats.reduce((n, s) => n + s.power, 0) ?? 0);
	const share = $derived(seat && total ? (100 * seat.power) / total : 0);
	const made = $derived(blocks.filter((b) => b.ours).length);
	const signed = $derived(blocks.filter((b) => b.signed).length);
	const full = $derived(play.hearts.filter((h) => h.full).length);
	const what = (b: (typeof blocks)[number]) => `${t('Block {0}', b.height)}: ${b.ours ? t('made here') : b.signed ? t('signed here') : t('without a signature from here')}, ${t('{0|transaction|transactions}', b.txs)}, ${t('{0|signature|signatures}', b.signers)}`;
</script>

<div class="block"><Lighthouse /></div>

<div class="block">
	<div class="between"><h2>{!node?.running ? t('Asleep') : !node.answers ? t('Waking up') : late ? t('Waiting for the others') : t('Block {0} is on its way', next)}</h2>
		{#if node?.answers}<span class="quiet">{late ? t('No block for {0|second|seconds}', Math.round(since)) : t('One about every {0|second|seconds}', Math.round(usual))}</span>{/if}</div>
	{#if node?.answers}<div class="bar" style="margin:12px 0 18px" aria-hidden="true"><i class="fill" style:--w="{late ? 100 : Math.min(100, (100 * since) / usual)}%" style:background={late ? 'var(--stop)' : null}></i></div>{/if}
	{#if making && !late}
		<ol class="stages" style="margin:0 0 10px">{#each STEPS as s, i (s)}<li class={i < making.step ? 'done' : i === making.step ? 'now' : ''} aria-current={i === making.step ? 'step' : undefined}>{s}</li>{/each}</ol>
		<p class="quiet" style="margin-bottom:14px">{making.ours ? t('Your computer proposes this one.') : t('Another validator proposes this one.')} {t('Transactions that wait to go in: {0}', making.waiting)}</p>
	{/if}
	{#if node?.answers && node.since}<p class="quiet" style="margin-bottom:14px">{t('It has run without a break since {0}, and it goes on when you close this app.', moment(node.since))}</p>{/if}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ol class="train" aria-label={t('The newest blocks, the last one at the end')}>
		{#each blocks as b (b.height)}<li class={b.ours ? 'ours' : b.signed ? 'signed' : ''} title={what(b)}><span class="hush">{what(b)}</span>{#if b.txs}<i aria-hidden="true">{b.txs}</i>{/if}</li>{:else}<li class="none">{node?.running ? t('The blocks come here.') : t('Start the node, and the blocks come here.')}</li>{/each}
	</ol>
	<p class="legend quiet small"><span><i class="ours"></i>{t('Made here')}</span><span><i class="signed"></i>{t('Signed here')}</span><span><i></i>{t('Without you')}</span><span>{t('A number says how many transactions are in it')}</span></p>
</div>

<div class="block">
	<h2>{t('The search for your world')}</h2>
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

{#if stone}
	<section>
		<div class="between"><h2>{t('In your newest block')}</h2><a class="more" href="/museum">{t('{0} of {1} kinds found', play.facts.kinds, SPECIES.length)}</a></div>
		<div class="block"><Fossil hash={stone.hash} height={stone.height} {rests} /></div>
	</section>
{/if}

<Story />

<section>
	<div class="between"><h2>{full === 5 ? t('It is in full health') : t('{0} of 5 hearts', full)}</h2></div>
	<ul class="hearts">
		{#each play.hearts as h (h.id)}<li class={['block', h.full && 'full']}><Pixels icon="heart" size={38} /><div><h3>{h.name}<span class="hush">, {h.full ? t('good') : t('needs you')}</span></h3><p class="quiet small">{h.says}</p></div></li>{/each}
	</ul>
</section>
