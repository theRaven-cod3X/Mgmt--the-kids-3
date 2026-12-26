<script lang="ts">
	// The home of the crypto community on gameoflife.digital, built like Pip's workshop on malign.tech: his bars, his land
	// and his tabs. It opens with the story of the game world and of Pip; then come the world generator, the worlds, the
	// chain and the bookshelf. The page never
	// asks for a wallet's words, and it shows numbers only when a node gave them.
	import { onMount, tick } from 'svelte';
	import mint from '../../../../../brand/lands/mint-night.png';
	import shelves from '../../../../../brand/lands/books-night.png';
	import ring from '../../../../../crossroads/ring.svg';
	import wolf from '../../../../../public/wolf.svg';
	import Books from './Books.svelte';
	import Chain from './Chain.svelte';
	import Enter from './Enter.svelte';
	import Hello from './Hello.svelte';
	import Home from './Home.svelte';
	import Make from './Make.svelte';
	import Worlds from './Worlds.svelte';
	import type { Shelf } from './books.ts';
	import type { ChainStatus, Members, Report, World } from './worlds.ts';

	type Props = {
		/** null while the page still asks. */
		chain: ChainStatus | null;
		/** Shared worlds that are not on the chain. */
		web?: World[];
		/** Worlds of the visitor that the page already knows. */
		own?: string[];
		/** Asks which worlds belong to a public address. null: this is not an address. */
		ownedBy: (address: string) => Promise<string[] | null>;
		/** Where a player is opened or made. */
		player: string;
		/** Only where adults may share worlds. */
		members?: Members;
		/** The name of the player who is signed in here now. */
		name?: string | null;
		liked?: string[];
		report?: Report;
		/** Did the visitor ask for sensitive content? The page then asks for the real names. */
		sensitive?: boolean;
		shelf: Shelf;
		/** The language of the page. */
		locale: string;
		words?: () => Promise<(text: string, values?: Record<string, unknown>) => string>;
	};
	let { chain, web = [], own = [], ownedBy, player, members, name = null, liked = [], report, sensitive = $bindable(false), shelf, locale, words }: Props = $props();

	const VIEWS = ['lanterntide', 'play', 'worlds', 'chain', 'books'] as const;
	type View = (typeof VIEWS)[number];
	const MET = 'gol.introduced'; // the game's own list of places where Pip has said hello

	let view: View = $state('lanterntide');
	let entering = $state(false);
	let greeting = $state(false);
	let menu: HTMLDialogElement | undefined = $state();
	let title: HTMLElement | undefined = $state();
	const next = $derived(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);

	const met = (): string[] => {
		try {
			const list: unknown = JSON.parse(localStorage.getItem(MET) || '[]');
			return Array.isArray(list) ? list : [];
		} catch {
			return [];
		}
	};
	function goodbye() {
		greeting = false;
		try {
			localStorage.setItem(MET, JSON.stringify([...new Set([...met(), 'crypto'])]));
		} catch {
			// Private mode: Pip says hello again next time.
		}
	}
	async function turn() {
		const asked = VIEWS.find((one) => '#' + one === location.hash);
		if (!asked || asked === view) return;
		view = asked;
		menu?.close();
		await tick();
		scrollTo(0, 0);
		title?.focus({ preventScroll: true });
	}
	onMount(() => {
		greeting = !met().includes('crypto');
		void turn();
	});
</script>

<svelte:window onhashchange={turn} />

{#snippet symbol(path: string)}
	<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
{/snippet}
{#snippet called(which: View)}
	{#if which === 'play'}<span aria-hidden="true">🎲</span> Make a world{:else if which === 'worlds'}<span aria-hidden="true">🌍</span> Worlds{:else if which === 'lanterntide'}<span aria-hidden="true">🏰</span> Lanterntide{:else if which === 'chain'}<span aria-hidden="true">⛓️</span> The chain{:else}<span aria-hidden="true">📚</span> Books{/if}
{/snippet}
{#snippet land()}
	<div class={['land', (view === 'worlds' || view === 'chain') && 'short', view === 'books' && 'shelves']} style:background-image="url({view === 'books' ? shelves : mint})" aria-hidden="true"></div>
{/snippet}
{#snippet tabs()}
	<nav class="tabs" aria-label="On this page">
		{#each VIEWS as one (one)}<a href="#{one}" aria-current={view === one ? 'page' : undefined}>{@render called(one)}</a>{/each}
	</nav>
{/snippet}

<div class="page">
	<!-- Where the links to the five views lead: the top of the page, and turn() shows the view. -->
	{#each VIEWS as one (one)}<span class="spot" id={one}></span>{/each}
	<header class="top">
		<div class="in">
			<a class="brand" href="#lanterntide"><img src={ring} width="48" height="48" alt="" /><span><b>PIP the Bot LLM</b><small>Crypto community</small></span></a>
			<nav class="dock" aria-label="Pip’s places">
				<a href="https://malign.io" rel="external">{@render symbol('M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M6 8Q0 11 2 14c3 3 23-5 20-8l-3-1')}Mars</a>
				<a href="#play" aria-current={view === 'play' ? 'true' : undefined}>{@render symbol('M6 4v16l13-8z')}Play</a>
				<a href="https://shop.gameoflife.digital/" rel="external">{@render symbol('M4 9h16l-1.2 11H5.2zM8 9V7a4 4 0 0 1 8 0v2')}Shop</a>
				<a href="#books" aria-current={view === 'books' ? 'true' : undefined}>{@render symbol('M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15')}Books</a>
				<a class="wide" href="https://malign.io/music.html" rel="external">{@render symbol('M9 17V6L20 3V14M9 10L20 7M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 14a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0')}Music</a>
				<button type="button" onclick={() => menu?.showModal()}>{@render symbol('M4 6h16M4 12h16M4 18h16')}Menu</button>
			</nav>
			<span class="age">18+</span>
		</div>
	</header>

	<main>
		<div class="in" hidden={view !== 'play'}>
			<Make {members} {name} {words} enter={() => (entering = true)} />
			{#if view === 'play'}{@render tabs()}{/if}
		</div>
		{#if view === 'play'}
			<div class="title in">
				<h1 bind:this={title} tabindex="-1">Pip’s Lantern Worlds</h1>
				<p>Pip the Bot is here to help.</p>
			</div>
			{@render land()}
		{:else}
			{#if greeting && view === 'lanterntide'}<div class="in"><Hello close={goodbye} /></div>{/if}
			{#if view === 'lanterntide' || view === 'books'}
				<div class="title in front">
					<h1>{#if view === 'books'}Pip’s bookshelf{:else}Lanterntide{/if}</h1>
				</div>
				{@render land()}
				<div class="title in"><p>{#if view === 'books'}Stories for you, stories for a child, and the books of the dukát.{:else}Light the lanterns. Raise the land. Pip the Bot is here to help.{/if}</p></div>
			{:else}{@render land()}{/if}
			<div class="in view" bind:this={title} tabindex="-1">
				{@render tabs()}
				{#if view === 'worlds'}
					<Worlds {chain} {web} {own} {ownedBy} {player} {members} {name} {liked} {report} bind:sensitive enter={() => (entering = true)} />
				{:else if view === 'lanterntide'}<Home />
				{:else if view === 'chain'}<Chain {chain} />
				{:else}<Books {shelf} {locale} />{/if}
			</div>
		{/if}
		<div class="in on"><a class="next" href="#{next}">{@render called(next)}{@render symbol('M4 12h16m-7-7 7 7-7 7')}</a></div>
	</main>

	<footer class="in">
		<p class="note">For adults of 18 and over. Test coins only: nothing here can be bought or sold, and playing never pays coins.</p>
		<p class="sign"><img src={wolf} width="40" height="40" alt="A wolf’s head drawn in square cells, R.P.T.P’s mark" /> R.P.T.P 🙏❤️</p>
	</footer>

	<dialog bind:this={menu} aria-labelledby="menu-title">
		<h2 id="menu-title">Menu</h2>
		<h3>On this page</h3>
		<ul>{#each VIEWS as one (one)}<li><a href="#{one}" onclick={() => menu?.close()}>{@render called(one)}</a></li>{/each}</ul>
		<h3>The dukát</h3>
		<ul>
			<li><a href="/dao.html" rel="external">The DAO</a></li>
			<li><a href="/tokenomics.html" rel="external">How the dukát works</a></li>
			<li><a href="/books.html" rel="external">Book page and NFTs</a></li>
		</ul>
		<h3>More</h3>
		<ul>
			<li><a href={player} rel="external">Your player</a></li>
			<li><a href="https://malign.io/music.html" rel="external">Music</a></li>
			<li><a href="/#about" rel="external">About and privacy</a></li>
		</ul>
		<button type="button" onclick={() => menu?.close()}>Close</button>
	</dialog>
</div>
{#if members && entering}<Enter {members} {player} close={() => (entering = false)} />{/if}

<style>
	@font-face { font-family: 'Berkshire Swash'; src: url('../../../../../public/berkshire.woff2') format('woff2'); font-weight: 400; font-display: swap; }
	@font-face { font-family: Nunito; src: url('../../../../../public/nunito.woff2') format('woff2'); font-weight: 200 1000; font-display: swap; }
	/* The colours of Pip's workshop at night (playground/night.css). */
	.page {
		--pl-word: #fff8ef; --pl-raise: #20365e; --pl-rule: #4f6997; --pl-here: #ffd888; --pl-go: #82eac3; --pl-hue: #81eced; --pl-deep: #14173a; --pl-ground: #0d1738;
		--deep: #0a1531; --sea: #20365e; --line: #4f6997; --lamp: #ffd888; --pale: #c9dafa;
		--vn-top: 72px; --vn-hud: 0px;
		--pl-steps: polygon(0 8px, 4px 8px, 4px 4px, 8px 4px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px, calc(100% - 4px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 4px) calc(100% - 8px), calc(100% - 4px) calc(100% - 4px), calc(100% - 8px) calc(100% - 4px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 4px), 4px calc(100% - 4px), 4px calc(100% - 8px), 0 calc(100% - 8px));
		min-height: 100dvh; padding-top: var(--vn-top); overflow-x: clip; background: linear-gradient(#0a1231, #101e41 60rem); color: var(--pl-word); font: 1.0625rem/1.5 Nunito, system-ui, sans-serif; color-scheme: dark;
	}
	:global(html:has(.page)) { background: #0a1231; scroll-padding-top: 80px; }
	.spot { position: absolute; top: 0; }
	.in { box-sizing: border-box; width: 100%; max-width: 74rem; margin-inline: auto; padding-inline: clamp(1rem, 3vw, 1.75rem); }
	.page :global(:is(h1, h2, h3)) { font-weight: 850; line-height: 1.15; text-wrap: balance; }
	:global(:where(.page .view) h2) { margin-bottom: 1.25rem; font-size: clamp(1.7rem, 3.4vw, 2.25rem); color: var(--pl-here); }
	.page :global(.view h3) { font-size: 1.25rem; }
	:global(:where(.page) p) { max-width: 65ch; }
	.page :global(a) { color: inherit; text-underline-offset: 0.2em; }
	.page :global(:is(a, button, input, select):focus-visible) { outline: 3px solid var(--pl-here); outline-offset: 2px; }
	.page :global(.small) { font-size: 0.9rem; color: var(--pale); }
	.page :global(.row) { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; }
	.page :global(.note) { padding: 1rem 1.25rem; background: var(--pl-raise); clip-path: var(--pl-steps); }
	.page :global(.note p) { margin-top: 0.5rem; }
	/* The app's buttons in the colours of this place. */
	.page :global(.bg-wait) { background: var(--pl-raise); color: var(--pl-word); box-shadow: inset 0 0 0 1px var(--pl-rule); }
	.page :global(.bg-go) { border: 0; padding: 0.7rem 1.4rem 0.9rem; background: var(--pl-go); color: var(--pl-deep); box-shadow: inset 0 -3px 0 #03452744; }

	.top { position: fixed; z-index: 30; inset: 0 0 auto; background: #09172b; border-bottom: 1px solid #ffffff14; }
	.top .in { display: flex; align-items: center; gap: 1rem 2rem; height: 71px; }
	.brand { display: flex; align-items: center; gap: 0.75rem; min-width: 0; text-decoration: none; line-height: 1.15; }
	.brand b { display: block; font: 400 1.5rem/1.1 'Berkshire Swash', Nunito, serif; white-space: nowrap; }
	.brand small { font-size: 0.9rem; font-weight: 700; }
	.brand img { flex: none; width: 48px; height: 48px; }
	.dock { display: flex; gap: 0.15rem; }
	.dock > * { display: inline-flex; align-items: center; justify-content: center; gap: 0.6rem; min-height: 44px; padding-inline: 0.85rem; border-radius: 12px; font-weight: 800; font-size: 1rem; text-decoration: none; cursor: pointer; }
	.dock > :hover { background: var(--pl-raise); }
	.dock > [aria-current] { background: var(--pl-here); color: var(--pl-deep); }
	.symbol { flex: none; width: 1.45rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
	.age { margin-inline-start: auto; padding: 0.35rem 0.7rem; border-radius: 10px; background: var(--pl-raise); font-weight: 850; }

	.tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.4rem; margin-block: 1rem 1.75rem; }
	.tabs a { display: flex; align-items: center; justify-content: center; gap: 0.6rem; min-height: 48px; padding: 0.35rem 0.5rem; border-radius: 12px; background: var(--pl-raise); box-shadow: inset 0 0 0 1px var(--pl-rule); font-weight: 800; line-height: 1.15; text-align: center; text-decoration: none; }
	.tabs a:hover { background: #2b4676; }
	.tabs a[aria-current] { background: var(--pl-here); color: var(--pl-deep); box-shadow: inset 0 -3px 0 #0003; }
	.title { text-align: center; }
	.title h1 { font-size: clamp(2.2rem, 8vw, 3.375rem); }
	.title p { margin: 0.75rem auto 0; color: var(--pale); font-size: 1.1rem; font-weight: 800; }
	.front { padding-top: 1.25rem; }
	:is(.title h1, .view):focus { outline: none; }
	.land { height: 150px; background: center bottom -28px / auto 448px repeat-x; border-bottom: 3px solid #4a5470; image-rendering: pixelated; -webkit-mask: linear-gradient(transparent, #000 35%); mask: linear-gradient(transparent, #000 35%); }
	.land.short { height: 92px; -webkit-mask: none; mask: none; }
	.land.shelves { height: 190px; background-size: auto 288px; background-position: center bottom -8px; -webkit-mask: linear-gradient(transparent, #000 12%); mask: linear-gradient(transparent, #000 12%); }
	.view { min-height: 55vh; }
	.on { padding-block: 2rem 2.5rem; }
	.next { display: flex; align-items: center; justify-content: center; gap: 0.75rem; max-width: 32.5rem; min-height: 52px; margin-inline: auto; border-radius: 12px; background: var(--pl-raise); box-shadow: inset 0 0 0 1px var(--pl-rule); font-weight: 850; font-size: 1.1rem; text-decoration: none; }
	.next:hover { background: #2b4676; }
	.next:dir(rtl) .symbol { transform: scaleX(-1); }
	footer { padding-bottom: 2.5rem; }
	footer .note { max-width: none; }
	.sign { display: flex; align-items: center; gap: 0.75rem; max-width: none; margin-top: 2rem; padding-top: 1rem; background: repeating-linear-gradient(90deg, var(--pl-rule) 0 5px, transparent 5px 12px) top / 100% 4px no-repeat; font-weight: 800; }

	dialog { margin: auto; width: min(34rem, calc(100% - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; padding: 1.5rem; border: 1px solid var(--pl-rule); border-radius: 14px; background: #101e41; color: inherit; }
	dialog::backdrop { background: #050a1cdd; }
	dialog h2 { font-size: 1.75rem; }
	dialog h3 { margin-block: 1.1rem 0.6rem; color: var(--pl-hue); font: 400 1.25rem/1.2 'Berkshire Swash', Nunito, serif; }
	dialog ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr)); gap: 0.5rem; }
	dialog li a { display: flex; align-items: center; gap: 0.6rem; min-height: 48px; padding: 0.35rem 0.8rem; border-radius: 12px; background: var(--pl-raise); font-weight: 750; text-decoration: none; }
	dialog > button { margin-top: 1.25rem; min-height: 48px; padding-inline: 1.5rem; border-radius: 12px; background: var(--pl-raise); font-weight: 800; cursor: pointer; }

	@media (max-width: 62rem) {
		/* On a phone the places are a bar at the bottom, as on every page of Pip's. */
		.page { --vn-top: 64px; --vn-hud: 74px; padding-bottom: var(--vn-hud); }
		.top .in { height: 63px; }
		.brand b { font-size: min(1.3rem, 5.4vw); }
		.brand small { font-size: min(0.9rem, 4vw); }
		.brand img { width: 40px; height: 40px; }
		.dock { position: fixed; z-index: 30; inset: auto 8px max(6px, env(safe-area-inset-bottom)); display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); padding: 4px; border: 1px solid #ffffff2e; border-radius: 18px; background: #09172b; }
		.dock > * { flex-direction: column; gap: 1px; min-height: 54px; padding: 0; font-size: clamp(12px, 3.6vw, 15px); }
		.dock .wide { display: none; }
	}
	@media (max-width: 45rem) {
		.tabs { grid-template-columns: repeat(6, minmax(0, 1fr)); }
		.tabs a { grid-column: span 2; flex-wrap: wrap; column-gap: 0.4rem; font-size: 0.95rem; }
		.tabs a:nth-child(-n + 2) { grid-column: span 3; }
		.land { background: center bottom -16px / auto 256px repeat-x; height: 110px; }
		.land.short { height: 64px; }
	}
	@media (max-width: 23rem) {
		.tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.tabs a:nth-child(n) { grid-column: auto; }
		.tabs a:first-child { grid-column: 1 / -1; }
	}
	@media (max-height: 30rem) {
		.page { --vn-top: 52px; }
		.top .in { height: 51px; }
		.brand img { width: 34px; height: 34px; }
	}
	@media (max-height: 30rem) and (max-width: 62rem) {
		.page { --vn-hud: 58px; }
		.dock > * { flex-direction: row; gap: 0.4rem; min-height: 44px; }
	}
</style>
