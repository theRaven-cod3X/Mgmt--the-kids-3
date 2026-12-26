<script lang="ts">
	import '../app.css';
	import '../phone.css';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { alarm, background, versionOpen, watch } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { crowd } from '#lib/crowd.svelte.ts';
	import { pay } from '#lib/pay.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { LEVELS } from '#lib/quests.ts';
	import { onward, type Page, placeOf, places, yours } from '#lib/rooms.ts';
	import { waits } from '#lib/waits.svelte.ts';
	import { count } from '#lib/words.ts';
	import Away from '#lib/ui/Away.svelte';
	import Cheer from '#lib/ui/Cheer.svelte';
	import Creature from '#lib/ui/Creature.svelte';
	import Form from '#lib/ui/Form.svelte';
	import Guide from '#lib/ui/Guide.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Proof from '#lib/ui/Proof.svelte';
	import { ABOVE } from '#lib/scenes.ts';
	import Scene from '#lib/ui/Scene.svelte';
	import Season from '#lib/ui/Season.svelte';
	import Sign from '#lib/ui/Sign.svelte';
	import { work } from '#lib/ui/Work.svelte';
	import coin from '$art/coin.png';
	import { t, units } from '#lib/tongue.ts';
	import { isNew } from '#lib/begin.ts';

	let { children } = $props();

	$effect(() => app.begin());
	$effect(() => crowd.begin());

	// Somebody without a wallet is met by the introduction, once.
	const intro = $derived(page.url.pathname === '/begin');
	let met = false;
	$effect(() => {
		if (!app.ready || met) return;
		met = true;
		if (!intro && isNew(app.purses.wallets.length)) void goto('/begin');
	});

	// The room scrolls and not the window, so a new room has to be sent to its top here.
	let room: HTMLElement | undefined = $state();
	/** The list of rooms, on a phone. */
	let menu = $state(false);
	afterNavigate(({ from, to }) => {
		menu = false;
		const part = to?.url.hash && document.getElementById(to.url.hash.slice(1));
		if (part) part.scrollIntoView();
		else if (room && from?.url.pathname !== to?.url.pathname) room.scrollTop = 0;
	});

	const all = $derived(places(waits.at, app.net?.node !== false));
	const path = $derived(page.url.pathname);
	const open = $derived(placeOf(all, path));
	const own = $derived(yours());
	const atHome = $derived(own.some((p) => p.at === path));

	// ---------- the quests ----------
	/** What a transaction is counted as. Most quests look at the chain itself instead. */
	const COUNTED: Record<string, string> = { send: 'send', collect: 'collect', vote: 'vote', propose: 'propose', answer: 'answer', collect_world: 'earned', open_vote: 'vote', open_answer: 'answer', open_ballot: 'vote' };
	app.landed = (intent, landed) => {
		if (COUNTED[intent.do]) play.did(COUNTED[intent.do]);
		if (intent.do === 'solve_world' && landed.accepted) play.did('solve');
	};
	// First what was done before is read, so it is told once and not piece by piece.
	let read = $state(false);
	$effect(() => {
		if (app.ready && !read) untrack(() => Promise.all([play.readBackups(), play.readGame()]).then(() => (read = true)));
	});
	const who = $derived(app.me?.address);
	$effect(() => {
		if (read && who) untrack(() => play.readGame());
	});
	// What came in is written down once a minute, and at once when another wallet or chain is open.
	$effect(() => pay.begin());
	const purse = $derived(app.look && who ? app.look.chainId + who : '');
	$effect(() => {
		if (purse) untrack(() => pay.look());
	});
	$effect(() => {
		void play.facts;
		if (read) untrack(() => play.look());
	});

	// Each new block is dug through, whichever room is open, and this moment is kept for the next visit.
	const height = $derived(read ? app.node?.height : 0);
	$effect(() => {
		if (height) untrack(() => play.digUp().then(() => play.remember()));
	});

	// Who looks at another window hears of it on the desktop, once each time it happens. What was so from the start is no
	// news, and neither is a node that rests for a backup or a computer that has just woken up.
	const LASTS = 45_000;
	let known: string | null | undefined;
	$effect(() => {
		const now = app.alarm;
		if (!read || work.now || now === known) return;
		if (!now || known === undefined) return void (known = now);
		const timer = setTimeout(() => {
			known = now;
			if (play.kept.alarms && !document.hasFocus() && (!document.hidden || app.unwatched)) void alarm(now);
		}, LASTS);
		return () => clearTimeout(timer);
	});
	// While this window is closed or hidden, a timer of this user looks instead, if there is a validator here to look after.
	const watched = $derived(app.node ? play.kept.alarms && app.node.chain : null);
	$effect(() => {
		if (watched !== null) watch(watched).then(() => (app.unwatched = false), () => (app.unwatched = watched));
	});
	// The symbol on the desktop's bar speaks the window's language.
	$effect(() => void background().catch(() => null));
	let renewing = $state(false);

	const level = $derived(LEVELS[play.level]);
	const share = $derived(play.next ? (100 * (play.xp - level.from)) / (play.next.from - level.from) : 100);

	/** Ctrl and a digit open a place, in the order of the list, and once more its next page. 0 opens the quests. */
	function keys(e: KeyboardEvent) {
		if (!e.ctrlKey || e.altKey || e.shiftKey || !/^[0-9]$/.test(e.key) || document.querySelector('dialog[open]')) return;
		e.preventDefault();
		const place = all[Number(e.key) - 1];
		if (e.key === '0') void goto('/quests');
		else if (place) void goto(onward(place, path));
	}
	const here = (at: string) => (path === at ? 'page' : undefined);
	const beat = $derived(
		app.node?.next?.waits
			? { look: 'off', says: t('It waits for a new version') }
		: app.look
			? { look: 'on', says: t('Block {0}', app.look.height) }
			: app.net?.way === 'joining' || app.net?.way === 'guest'
				? { look: 'off', says: t('On the way to “{0}”', app.net.to) }
			: !app.node?.chain
				? { look: '', says: t('No chain here yet') }
				: app.node.running
					? { look: '', says: app.node.catchingUp ? t('Catching up') : t('Starting') }
					: { look: 'off', says: t('Your node stands still') }
	);
</script>

<!-- The mouse's own menu offers to reload the window or to go back, which would lose what is half written. -->
<svelte:window onkeydown={keys} oncontextmenu={(e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault(); }} />

{#if intro}
	{#if app.ready}{@render children()}{/if}
{:else}
{#snippet inside(pages: Page[])}
	<ul>{#each pages as r (r.at)}<li><a href={r.at} aria-current={here(r.at)}><Pixels icon={r.icon} size={18} />{r.name}{#if r.proof}<Proof is={r.proof} />{/if}{#if r.n}<b aria-label={t('{0} waiting for you', r.n)}>{r.n}</b>{/if}</a></li>{/each}</ul>
{/snippet}
<div class="app">
	<div class={['side', menu && 'open']}>
		<div class="brand"><img src={coin} alt="" />Dukát</div>
		<button class="menu" aria-expanded={menu} onclick={() => (menu = !menu)}>{menu ? t('Close') : t('Rooms')}</button>
		{#if app.version.replaced}<button class="go" onclick={() => (renewing = true)}>{t('Open the new version')}</button>{/if}
		<nav class="rooms" aria-label={t('Rooms')}>
			<a class={['me', atHome && 'open']} href="/quests" title="{t('Your quests')} (Ctrl+0)">
				<span class="tank"><Creature {level} size={46} beat={app.look?.height ?? 0} /></span>
				<span><strong>{t(level.name)}</strong><small>{t('Level {0}', play.level + 1)} · {units(count(play.xp) + ' XP')}</small><span class="bar thin"><i style:--w="{share}%"></i></span></span>
			</a>
			{#if atHome}{@render inside(own)}{/if}
			{#each all as p, i (p.name)}
				{const is = $derived(p === open)}
				<a href={p.at} class={{ main: p.main, open: is && p.pages.length }} aria-current={p.pages.length ? undefined : here(p.at)} title={`Ctrl+${i + 1}`}><Pixels icon={p.icon} />{p.name}{#if p.n && !(is && p.pages.length)}<b aria-label={t('{0} waiting for you', p.n)}>{p.n}</b>{/if}</a>
				{#if is && p.pages.length}{@render inside(p.pages)}{/if}
			{/each}
		</nav>
		<div class="foot">
			<p class="beat {beat.look}"><i></i>{beat.says}</p>
			{#if app.node?.chainId}<p>{app.node.chainId}</p>{/if}
			{#if app.version.is}<p>{t('Version {0}', app.version.is)}</p>{/if}
			<p>{t('Test coins. They are worth nothing, and nobody can buy or sell them.')}</p>
		</div>
	</div>
	{#if play.kept.seasons}<Season />{/if}
	<main class="room" bind:this={room}>
		{#if app.ready}
			{#if ABOVE[path]}{#key path}<div class="above"><Scene name={ABOVE[path]} /></div>{/key}{/if}
			<svelte:boundary>
				{@render children()}
				{#snippet failed(_, again)}
					<div class="block" role="alert"><h2>{t('This screen broke')}</h2><p class="quiet" style="margin:8px 0 14px">{t('Your wallets and your chain are not touched by it.')}</p><button class="go" onclick={again}>{t('Show it again')}</button></div>
				{/snippet}
			</svelte:boundary>
		{:else}<p class="quiet" role="status">{t('Looking for your wallets and your chain…')}</p>{/if}
	</main>
</div>
{/if}
<Sign />
{#if renewing}
	<Form is="grows" title={t('Open the new version?')} go={t('Open it')} act={versionOpen} onclose={() => (renewing = false)}>
		<p>{t('Another version of this app was installed while this window was open. This window closes, and the new one opens.')}</p>
		<p class="quiet">{t('Your node goes on, and your wallets stay as they are. If you are on a trip in the big world, hand it in first, because it ends with this window.')}</p>
	</Form>
{/if}
{#if !intro}
	{#if play.away && !app.signing}<Away />{/if}
	<Cheer />
	{#if !app.playing && !app.drawing}<Guide toVote={waits.votes} toAnswer={waits.answers} toOpen={waits.opens} />{/if}
{/if}
