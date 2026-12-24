<script lang="ts">
	// The validator at a glance: the blocks as they come, and its five hearts.
	import { app } from '#lib/app.svelte.ts';
	import { SPECIES } from '#lib/fossils.ts';
	import { play } from '#lib/play.svelte.ts';
	import { count, plural } from '#lib/words.ts';
	import Fossil from './Fossil.svelte';
	import Lighthouse from './Lighthouse.svelte';
	import Pixels from './Pixels.svelte';
	import Story from './Story.svelte';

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
	const what = (b: (typeof blocks)[number]) => `Block ${count(b.height)}: ${b.ours ? 'made here' : b.signed ? 'signed here' : 'without a signature from here'}, ${plural(b.txs, 'transaction', 'transactions')}, ${plural(b.signers, 'signature', 'signatures')}`;
</script>

<div class="block"><Lighthouse /></div>

<div class="block">
	<div class="between"><h2>{!node?.running ? 'Asleep' : !node.answers ? 'Waking up' : late ? 'Waiting for the others' : `Block ${count((node.height ?? 0) + 1)} is on its way`}</h2>
		{#if node?.answers}<span class="quiet">{late ? `No block for ${plural(Math.round(since), 'second', 'seconds')}` : `One about every ${plural(Math.round(usual), 'second', 'seconds')}`}</span>{/if}</div>
	{#if node?.answers}<div class="bar" style="margin:12px 0 18px" aria-hidden="true"><i class="fill" style:--w="{late ? 100 : Math.min(100, (100 * since) / usual)}%" style:background={late ? 'var(--stop)' : null}></i></div>{/if}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ol class="train" aria-label="The newest blocks, the last one at the end">
		{#each blocks as b (b.height)}<li class={b.ours ? 'ours' : b.signed ? 'signed' : ''} title={what(b)}><span class="hush">{what(b)}</span>{#if b.txs}<i aria-hidden="true">{b.txs}</i>{/if}</li>{:else}<li class="none">{node?.running ? 'The blocks come here.' : 'Start the node, and the blocks come here.'}</li>{/each}
	</ol>
	<p class="legend quiet small"><span><i class="ours"></i>Made here</span><span><i class="signed"></i>Signed here</span><span><i></i>Without you</span><span>A number says how many transactions are in it</span></p>
</div>

<div class="gauges">
	<div class="block"><p class="quiet">Your part of the weight</p><p class="big">{signing ? share.toFixed(share === 100 ? 0 : 1) + '%' : 'None'}</p><p class="quiet small">{signing ? `${count(seat?.power ?? node?.power ?? 0)} DUKT stand behind you.` : 'Only a validator has some.'}</p></div>
	<div class="block"><p class="quiet">Of the newest {blocks.length || ''} blocks</p><p class="big">{made} <small>made</small></p><p class="quiet small">You signed {signed} of them.</p></div>
	<div class="block"><p class="quiet">Made while you watched</p><p class="big">{count(play.kept.counts.made ?? 0)}</p><p class="quiet small">All the blocks of yours that this cockpit saw.</p></div>
</div>

{#if stone}
	<section>
		<div class="between"><h2>In your newest block</h2><a class="more" href="/museum">{play.facts.kinds} of {SPECIES.length} kinds found</a></div>
		<div class="block"><Fossil hash={stone.hash} height={stone.height} {rests} /></div>
	</section>
{/if}

<Story />

<section>
	<div class="between"><h2>{full === 5 ? 'It is in full health' : `${full} of 5 hearts`}</h2></div>
	<ul class="hearts">
		{#each play.hearts as h (h.id)}<li class={['block', h.full && 'full']}><Pixels icon="heart" size={38} /><div><h3>{h.name}<span class="hush">{h.full ? ', good' : ', needs you'}</span></h3><p class="quiet small">{h.says}</p></div></li>{/each}
	</ul>
</section>
