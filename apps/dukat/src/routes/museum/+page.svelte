<script lang="ts">
	// What the player really made: worlds, firsts and fossils.
	import { goto } from '$app/navigation';
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { SPECIES } from '#lib/fossils.ts';
	import { play } from '#lib/play.svelte.ts';
	import { QUESTS } from '#lib/quests.ts';
	import type { Film } from '#lib/types.ts';
	import { count, day, plural, square } from '#lib/words.ts';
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
		{ name: 'Duels won', n: play.kept.counts.duel ?? 0, at: '/life?play=duel' },
		{ name: 'Stars from puzzles', n: play.stars, at: '/life?play=puzzles' },
		{ name: 'Matches won', n: play.facts.wins, at: '/worlds' }
	]);
</script>

<div class="head"><h1>Museum</h1><p>Everything here is something you made. It is worth no money.</p></div>
<div style="margin-bottom:16px"><Views label="View" all={[{ is: 'quests', name: 'Quests' }, { is: 'museum', name: 'Museum' }]} now="museum" pick={(v) => void goto('/' + v)} /></div>

<section class="hall">
	<div class="between"><h2>The gallery</h2><a class="more" href="/worlds">{worlds.length ? plural(worlds.length, 'world', 'worlds') : 'Make your first world'}</a></div>
	<div class="wall">
		{#each worlds.slice(0, SHOWN) as w (w.id)}
			<figure><button class="frame" onclick={() => watch(w.id)} aria-label="Watch world {w.id.slice(0, 6)}"><Moving world={w} /></button><figcaption><b>{w.id.slice(0, 6)}</b><span class="quiet small">{square(w.side)}, {plural(w.generations, 'generation', 'generations')}</span></figcaption></figure>
		{:else}<figure><div class="frame blank"></div><figcaption class="quiet">Kept free for your first world</figcaption></figure>{/each}
	</div>
	{#if trouble}<p class="wrong" role="alert">{trouble}</p>{/if}
</section>

<section>
	<div class="between"><h2>Fossils</h2><b class="quiet">{kinds} of {SPECIES.length} kinds</b></div>
	<p class="quiet">Every block that your validator makes has a fingerprint. It grows on a board until it comes to rest, and these shapes are left. {play.kept.dug.n ? `${plural(play.kept.dug.n, 'block has', 'blocks have')} been dug through.` : 'This begins with the first block you make, while the app is open.'}</p>
	<ul class="cases">
		{#each SPECIES as s (s.id)}
			{const f = $derived(found[s.id])}
			<li><button class={['raised', f && 'got']} disabled={!f} onclick={() => (open = s.id)}>
				<Shape rows={s.rows} size={68} /><b>{f ? s.name : '?'}</b><span class="small">{f ? `${count(f.n)} found` : s.one > 1 ? `1 block in ${count(s.one)}` : 'In nearly every block'}</span>
			</button></li>
		{/each}
	</ul>
</section>

<section>
	<div class="between"><h2>First times and wins</h2><a class="more" href="/quests">{firsts.length} of {QUESTS.length} quests</a></div>
	<div class="cups">{#each cups as c (c.name)}<a class="block" href={c.at}><b class="big">{c.n}</b><span>{c.name}</span></a>{/each}</div>
	<ol class="firsts">
		{#each firsts as q (q.id)}<li class="block"><Pixels icon="star" size={20} /><div><b>{q.name}</b><span class="quiet small">{day(play.kept.done[q.id] / 1000)}</span></div></li>{:else}<li class="quiet">Your first quest hangs here.</li>{/each}
	</ol>
</section>

{#if kind && found[kind.id]}
	{const f = $derived(found[kind.id])}
	<Dialog title={kind.name} onclose={() => (open = null)}>
		<p>{kind.says}</p>
		<Fossil hash={f.hash} height={f.height} />
		<p class="quiet small">{kind.one > 1 ? `About one block in ${count(kind.one)} leaves one.` : 'Nearly every block leaves one.'} Yours came first on {day(f.at / 1000)}, in block {count(f.height)} of {f.chain}. You have found {count(f.n)}.</p>
		<div class="acts"><button class="go" onclick={() => (open = null)}>Done</button></div>
	</Dialog>
{/if}
{#if film}<Watch world={film} me={app.me?.address} onclose={() => (film = null)} />{/if}
