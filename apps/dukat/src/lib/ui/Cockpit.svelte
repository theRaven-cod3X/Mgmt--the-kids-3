<script lang="ts">
	// The validator at a glance: the blocks as they come, and its five hearts.
	import { app } from '#lib/app.svelte.ts';
	import { SPECIES } from '#lib/fossils.ts';
	import { play } from '#lib/play.svelte.ts';
	import { count, moment } from '#lib/words.ts';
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
	<div class="between"><h2>{!node?.running ? t('Asleep') : !node.answers ? t('Waking up') : late ? t('Waiting for the others') : t('Block {0} is on its way', (node.height ?? 0) + 1)}</h2>
		{#if node?.answers}<span class="quiet">{late ? t('No block for {0|second|seconds}', Math.round(since)) : t('One about every {0|second|seconds}', Math.round(usual))}</span>{/if}</div>
	{#if node?.answers}<div class="bar" style="margin:12px 0 18px" aria-hidden="true"><i class="fill" style:--w="{late ? 100 : Math.min(100, (100 * since) / usual)}%" style:background={late ? 'var(--stop)' : null}></i></div>{/if}
	{#if node?.answers && node.since}<p class="quiet" style="margin-bottom:14px">{t('It has run without a break since {0}, and it goes on when you close this app.', moment(node.since))}</p>{/if}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ol class="train" aria-label={t('The newest blocks, the last one at the end')}>
		{#each blocks as b (b.height)}<li class={b.ours ? 'ours' : b.signed ? 'signed' : ''} title={what(b)}><span class="hush">{what(b)}</span>{#if b.txs}<i aria-hidden="true">{b.txs}</i>{/if}</li>{:else}<li class="none">{node?.running ? t('The blocks come here.') : t('Start the node, and the blocks come here.')}</li>{/each}
	</ol>
	<p class="legend quiet small"><span><i class="ours"></i>{t('Made here')}</span><span><i class="signed"></i>{t('Signed here')}</span><span><i></i>{t('Without you')}</span><span>{t('A number says how many transactions are in it')}</span></p>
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
