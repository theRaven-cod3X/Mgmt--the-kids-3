<script lang="ts">
	import '../app.css';
	import '../phone.css';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { alarm, background, versionOpen, watch } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { crowd } from '#lib/crowd.svelte.ts';
	import type { Icon } from '#lib/icons.ts';
	import { play } from '#lib/play.svelte.ts';
	import { onPaper } from '#lib/senate.ts';
	import { LEVELS } from '#lib/quests.ts';
	import { count } from '#lib/words.ts';
	import Away from '#lib/ui/Away.svelte';
	import Cheer from '#lib/ui/Cheer.svelte';
	import Creature from '#lib/ui/Creature.svelte';
	import Form from '#lib/ui/Form.svelte';
	import Guide from '#lib/ui/Guide.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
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

	/** What waits for this wallet's word. */
	const toVote = $derived(app.look?.votes ? app.look.proposals.filter((p) => p.secret ? (p.state === 'voting' && !p.handed) || (p.state === 'opening' && p.handed && !p.mine) : p.state === 'voting' && !p.mine).length : 0);
	const toAnswer = $derived(app.look?.juries?.cases.filter((x) => x.state === 'open' && x.juror && !x.mine && !x.handed).length ?? 0);
	const toOpen = $derived(app.look?.juries?.cases.filter((x) => x.state === 'opening' && x.handed).length ?? 0);
	const toBallot = $derived(app.look?.senate?.elections.filter((e) => (e.state === 'voting' && e.may && !e.handed && e.seats.some((s) => onPaper(e, s).length)) || (e.state === 'opening' && e.handed && !e.shown)).length ?? 0);
	type Room = { at: string; name: string; icon: Icon; n?: number; /** The game this app is about. */ main?: true };
	const groups = $derived<Room[][]>([
		[
			{ at: '/worlds', name: 'Create the block world', icon: 'worlds', main: true },
			{ at: '/world', name: 'The Block Worlds', icon: 'city' },
			{ at: '/planet', name: 'Planet', icon: 'planet' }
		],
		[
			{ at: '/', name: 'Wallet', icon: 'wallet' },
			{ at: '/stake', name: 'Staking', icon: 'stake' },
			{ at: '/assembly', name: 'Assembly', icon: 'assembly', n: toVote },
			{ at: '/juries', name: 'Juries', icon: 'juries', n: toAnswer + toOpen },
			{ at: '/senate', name: 'Senate', icon: 'senate', n: toBallot },
			{ at: '/common', name: 'Common life', icon: 'common', n: app.look?.civic?.earned.length }
		],
		[
			{ at: '/life', name: 'Testing grounds', icon: 'life' },
			{ at: '/land', name: 'World maker', icon: 'land' }
		],
		[
			...(app.net?.node === false ? [] : [{ at: '/node', name: 'My validator', icon: 'node' } as const]),
			{ at: '/network', name: 'Network', icon: 'network' },
			{ at: '/invite', name: 'Invitations', icon: 'heart' }
		]
	]);
	const rooms = $derived(groups.flat());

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

	/** Ctrl and a digit open a room, in the order of the list. 0 opens the quests. */
	function keys(e: KeyboardEvent) {
		if (!e.ctrlKey || e.altKey || e.shiftKey || !/^[0-9]$/.test(e.key) || document.querySelector('dialog[open]')) return;
		e.preventDefault();
		const at = e.key === '0' ? '/quests' : rooms[Number(e.key) - 1]?.at;
		if (at) void goto(at);
	}
	/** The rooms that speak the window's language. The others say that they do not yet. */
	const here = (at: string) => (page.url.pathname === at ? 'page' : undefined);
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
<div class="app">
	<div class={['side', menu && 'open']}>
		<div class="brand"><img src={coin} alt="" />Dukát</div>
		<button class="menu" aria-expanded={menu} onclick={() => (menu = !menu)}>{menu ? t('Close') : t('Rooms')}</button>
		{#if app.version.replaced}<button class="go" onclick={() => (renewing = true)}>{t('Open the new version')}</button>{/if}
		<a class="me" href="/quests" aria-current={here('/quests') ?? here('/museum')} title="{t('Your quests')} (Ctrl+0)">
			<span class="tank"><Creature {level} size={46} beat={app.look?.height ?? 0} /></span>
			<span><b>{t(level.name)}</b><small>{t('Level {0}', play.level + 1)} · {units(count(play.xp) + ' XP')}</small><span class="bar thin"><i style:--w="{share}%"></i></span></span>
		</a>
		<nav class="rooms" aria-label={t('Rooms')}>
			{#each groups as g, i (i)}
				{#if i}<hr />{/if}
				{#each g as r (r.at)}
					<a href={r.at} class={{ main: r.main }} aria-current={here(r.at)} title={rooms.indexOf(r) < 9 ? `Ctrl+${rooms.indexOf(r) + 1}` : undefined}><Pixels icon={r.icon} />{t(r.name)}{#if r.n}<b aria-label={t('{0} waiting for you', r.n)}>{r.n}</b>{/if}</a>
				{/each}
			{/each}
		</nav>
		<div class="foot">
			<p class="beat {beat.look}"><i></i>{beat.says}</p>
			{#if app.node?.chainId}<p>{app.node.chainId}</p>{/if}
			<p>{#if app.version.is}{t('Version {0}', app.version.is)} ·{' '}{/if}<a href="/quests#settings">{t('Settings')}</a></p>
			<p>{t('Test coins. They are worth nothing, and nobody can buy or sell them.')}</p>
		</div>
	</div>
	{#if play.kept.seasons}<Season />{/if}
	<main class="room" bind:this={room}>
		{#if app.ready}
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
	<Form title={t('Open the new version?')} go={t('Open it')} act={versionOpen} onclose={() => (renewing = false)}>
		<p>{t('Another version of this app was installed while this window was open. This window closes, and the new one opens.')}</p>
		<p class="quiet">{t('Your node goes on, and your wallets stay as they are. If you are on a trip in the big world, hand it in first, because it ends with this window.')}</p>
	</Form>
{/if}
{#if !intro}
	{#if play.away && !app.signing}<Away />{/if}
	<Cheer />
	{#if !app.playing}<Guide {toVote} {toAnswer} {toOpen} />{/if}
{/if}
