<script lang="ts">
	// What the player really made: worlds, firsts and fossils.
	import { goto } from '$app/navigation';
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { SPECIES } from '#lib/fossils.ts';
	import { play } from '#lib/play.svelte.ts';
	import { QUESTS } from '#lib/quests.ts';
	import type { Film } from '#lib/types.ts';
	import { t } from '#lib/tongue.ts';
	import { count, day, square } from '#lib/words.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Fossil from '#lib/ui/Fossil.svelte';
	import Moving from '#lib/ui/Moving.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Shape from '#lib/ui/Shape.svelte';
	import Views from '#lib/ui/Views.svelte';
	import Watch from '#lib/ui/Watch.svelte';

	const worlds = $derived(play.game?.worlds.filter((w) => w.settled && w.owner === app.me?.address).toSorted((a, b) => b.side - a.side || b.generations - a.generations) ?? []);
	const SHOWN = 9;
	const firsts = $derived(QUESTS.filter((q) => q.id in play.kept.done).toSorted((a, b) => play.kept.done[a.id] - play.kept.done[b.id]));
	const kinds = $derived(play.facts.kinds);
	const found = $derived(play.kept.fossils);
	let open = $state<string | null>(null);
	const kind = $derived(SPECIES.find((s) => s.id === open));
	$effect(() => void play.readGame());

	let film = $state.raw<Film | null>(null);
	let trouble = $state('');
	async function watch(id: string) {
		trouble = '';
		try {
			film = await wallet<Film>('film', { world: id });
		} catch (e) {
			trouble = whyNot(e);
		}
	}
	const cups = $derived([
		{ name: t('Duels won'), n: play.kept.counts.duel ?? 0, at: '/life?play=duel' },
		{ name: t('Stars from puzzles'), n: play.stars, at: '/life?play=puzzles' },
		{ name: t('Matches won'), n: play.facts.wins, at: '/worlds' }
	]);
</script>

<div class="head"><h1>{t('Museum')}</h1><p>{t('Everything here is something you made. It is worth no money.')}</p></div>
<div style="margin-bottom:16px"><Views label={t('View')} all={[{ is: 'quests', name: t('Quests') }, { is: 'museum', name: t('Museum') }]} now="museum" pick={(v) => void goto('/' + v)} /></div>

<section class="hall">
	<div class="between"><h2>{t('The gallery')}</h2><a class="more" href={worlds.length ? '/worlds?view=mine' : '/worlds'}>{worlds.length ? t('{0|world|worlds}', worlds.length) : t('Make your first world')}</a></div>
	<div class="wall">
		{#each worlds.slice(0, SHOWN) as w (w.id)}
			<figure><button class="frame" onclick={() => watch(w.id)} aria-label={t('Watch world {0}', w.id.slice(0, 6))}><Moving world={w} /></button><figcaption><b>{w.id.slice(0, 6)}</b><span class="quiet small">{square(w.side)}, {t('{0|generation|generations}', w.generations)}</span></figcaption></figure>
		{:else}<figure><div class="frame blank"></div><figcaption class="quiet">{t('Kept free for your first world')}</figcaption></figure>{/each}
	</div>
	{#if trouble}<p class="wrong" role="alert">{trouble}</p>{/if}
</section>

<section>
	<div class="between"><h2>{t('Fossils')}</h2><b class="quiet">{t('{0} of {1} kinds found', kinds, SPECIES.length)}</b></div>
	<p class="quiet">{t('Every block that your validator makes has a fingerprint. It grows on a board until it comes to rest, and these shapes are left.')} {play.kept.dug.n ? t('Blocks dug through so far: {0}.', play.kept.dug.n) : t('This begins with the first block you make, while the app is open.')}</p>
	<ul class="cases">
		{#each SPECIES as s (s.id)}
			{const f = $derived(found[s.id])}
			<li><button class={['raised', f && 'got']} disabled={!f} onclick={() => (open = s.id)}>
				<Shape rows={s.rows} size={68} /><b>{f ? t(s.name) : '?'}</b><span class="small">{f ? t('Found: {0}', f.n) : s.one > 2 ? t('1 block in {0}', s.one) : t('In most blocks')}</span>
			</button></li>
		{/each}
	</ul>
</section>

<section>
	<div class="between"><h2>{t('First times and wins')}</h2><a class="more" href="/quests">{t('Quests: {0} of {1}', firsts.length, QUESTS.length)}</a></div>
	<div class="cups">{#each cups as c (c.name)}<a class="block" href={c.at}><b class="big">{c.n}</b><span>{c.name}</span></a>{/each}</div>
	<ol class="firsts">
		{#each firsts as q (q.id)}<li class="block"><Pixels icon="star" size={20} /><div><b>{t(q.name)}</b><span class="quiet small">{day(play.kept.done[q.id] / 1000)}</span></div></li>{:else}<li class="quiet">{t('Your first quest hangs here.')}</li>{/each}
	</ol>
</section>

{#if kind && found[kind.id]}
	{const f = $derived(found[kind.id])}
	<Dialog title={t(kind.name)} onclose={() => (open = null)}>
		<p>{t(kind.says)}</p>
		<Fossil hash={f.hash} height={f.height} />
		<p class="quiet small">{kind.one > 2 ? t('About one block in {0} leaves one.', kind.one) : t('Most blocks leave one.')} {t('You found your first on {0}, in block {1} of {2}. So far you have {3}.', day(f.at / 1000), f.height, f.chain, f.n)}</p>
		<div class="acts"><button class="go" onclick={() => (open = null)}>{t('Done')}</button></div>
	</Dialog>
{/if}
{#if film}<Watch world={film} me={app.me?.address} onclose={() => (film = null)} />{/if}
