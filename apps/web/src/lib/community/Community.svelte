<script lang="ts">
	// The home of the crypto community on gameoflife.digital: how the chain and its validators are doing, which worlds
	// there are, and the way into the free game in the browser. It only reads. It never asks for a wallet's words, and
	// it shows numbers only when a node gave them.
	import Action from '#lib/ui/Action.svelte';
	import { codeOf, worldOf, worldOfWeek } from '#lib/game/world-seed.ts';
	import Enter from './Enter.svelte';
	import Flag from './Flag.svelte';
	import Name from './Name.svelte';
	import Ground, { type Board } from './Ground.svelte';
	import {
		chainWorlds, chosen, coins, inScope, QUIET,
		type ChainStatus, type Members, type Order, type Report, type Scope, type World
	} from './worlds.ts';

	type Props = {
		/** null while the page still asks. */
		chain: ChainStatus | null;
		/** Shared worlds that are not on the chain. */
		web?: World[];
		/** Worlds of the visitor that the page already knows. */
		own?: string[];
		/** Asks which worlds belong to a public address. null: this is not an address. */
		ownedBy: (address: string) => Promise<string[] | null>;
		play: string;
		player: string;
		/** Only where adults may share worlds. */
		members?: Members;
		/** The name of the player who is signed in here now. */
		name?: string | null;
		liked?: string[];
		report?: Report;
		/** Did the visitor ask for sensitive content? The page then asks for the real names. */
		sensitive?: boolean;
	};
	let { chain, web = [], own = [], ownedBy, play, player, members, name = null, liked = [], report, sensitive = $bindable(false) }: Props = $props();

	const PAGE = 12;
	const BOARDS: Board[] = [8, 16, 32, 64, 128, 256];
	const WIDER = [512, 1024, 2048, 4096, 8192, 16384];
	const weeks = Array.from({ length: 12 }, (_, i) => worldOfWeek(i + 1));

	let scope: Scope = $state('all');
	let side = $state(0);
	let code = $state('');
	let order: Order = $state('widest');
	let shown = $state(PAGE);
	let address = $state('');
	let found: string[] = $state([]);
	let asked: 'no' | 'busy' | 'wrong' | 'failed' | 'yes' = $state('no');
	/** Sensitive worlds this visitor chose to see. */
	let looked: string[] = $state([]);
	let entering = $state(false);
	let flagging: World | null = $state(null);
	let naming: World | null = $state(null);
	let busy = $state('');
	let trouble = $state('');

	const running = $derived(chain?.state === 'running' ? chain : null);
	const quiet = $derived(!!running && running.blockAge > QUIET);
	const validators = $derived(running?.validators ?? []);
	const working = $derived(validators.filter((v) => v.working).length);
	const allStake = $derived(validators.reduce((sum, v) => sum + coins(v.stake), 0));
	const worlds = $derived([...(chain ? chainWorlds(chain) : []), ...web]);
	const mine = $derived(new Set([...own, ...found]));
	const sides = $derived([...new Set(worlds.map((w) => w.side))].sort((a, b) => a - b));
	const likes = $derived(worlds.some((w) => w.likes !== undefined));
	const visible = $derived(chosen(worlds, { scope, mine, side, code, order, sensitive: true }));
	const covered = $derived(visible.filter((w) => w.sensitive).length);
	const listed = $derived(sensitive ? visible : visible.filter((w) => !w.sensitive));
	const cards = $derived(
		listed.slice(0, shown).map((world) => ({ world, number: world.code === null ? null : worldOf(world.code) }))
	);
	const callOf = (world: World) => ((sensitive || mine.has(world.id)) && world.ownName) || (world.name ?? world.code ?? world.id.slice(0, 8));
	const many = (which: Scope) => worlds.filter((w) => inScope(w, which, mine)).length;

	function show(which: Scope) {
		scope = which;
		shown = PAGE;
	}
	async function find(event: SubmitEvent) {
		event.preventDefault();
		asked = 'busy';
		try {
			const ids = await ownedBy(address.trim());
			found = ids ?? [];
			asked = ids ? 'yes' : 'wrong';
		} catch {
			asked = 'failed';
		}
	}
	/** One change of a world at a time. Without a player open, the way in comes first. */
	async function change(world: World, work: (id: string) => Promise<unknown>) {
		if (name === null) { entering = true; return; }
		if (busy) return;
		busy = world.id;
		trouble = '';
		try {
			await work(world.id);
		} catch {
			trouble = world.id;
		}
		busy = '';
	}
</script>

<div class="page">
	<header class="band top">
		<a class="brand" href="#start">gameoflife.digital</a>
		<nav aria-label="On this page">
			<a href="#nodes">Validators</a>
			<a href="#worlds">Worlds</a>
			<a href="#practise">Practise</a>
		</nav>
	</header>

	<main id="start">
		<section class="hero">
			<div class="map" aria-hidden="true">
				{#each weeks as world (world)}<Ground {world} />{/each}
			</div>
			<div class="band words">
				<h1>Grow a world, block by block</h1>
				<p>Draw living patterns, light the lanterns and turn the sea into land. Play free in your browser, or keep your world on the Dukát practice chain.</p>
				<div class="row">
					<Action kind="go" href={play} plain>Play in the browser</Action>
					<Action href="#worlds">See the worlds</Action>
				</div>
			</div>
		</section>

		<section class="band chain" id="nodes" aria-labelledby="nodes-title">
			<h2 id="nodes-title">The chain now</h2>
			{#if !chain}
				<p role="status">Asking the chain…</p>
			{:else if chain.state === 'none'}
				<div class="note">
					<h3>No public node is running yet</h3>
					<p>The practice chain is being tested in private. Its blocks and validators will show here as soon as a public node is running. The game in your browser works without it.</p>
				</div>
			{:else if chain.state === 'silent'}
				<div class="note">
					<h3>The node does not answer</h3>
					<p>There are no fresh numbers, so none are shown. The game in your browser works without the chain.</p>
				</div>
			{:else if running}
				<dl class="figures">
					<div><dt>Newest block</dt><dd>{Number(running.height).toLocaleString('en')}</dd><dd class={['small', quiet && 'bad']}>{quiet ? 'No new block for more than a minute' : 'Blocks are arriving'}</dd></div>
					<div><dt>Validators signing</dt><dd>{working} of {validators.length}</dd><dd class={['small', !running.isNetwork && 'bad']}>{running.isNetwork ? 'Enough for a network' : 'A network needs at least four'}</dd></div>
					<div><dt>Worlds on the chain</dt><dd>{running.worlds.length}{running.more ? '+' : ''}</dd><dd class="small">{running.worlds.filter((w) => w.growing).length} growing now</dd></div>
				</dl>
				<ul class="nodes">
					{#each validators as v, i (i)}
						<li>
							<span class={['light', v.working && 'on', v.jailed && 'off']} aria-hidden="true"></span>
							<b>{v.name}</b>
							<span class="state">{v.jailed ? 'Jailed, signs nothing' : !v.licensed ? 'No valid licence' : v.working ? 'Signing blocks' : 'Not signing'}</span>
							<span class="bar" aria-hidden="true"><i style:width="{allStake ? (coins(v.stake) / allStake) * 100 : 0}%"></i></span>
							<span class="stake">{coins(v.stake).toLocaleString('en')} DUKT staked</span>
						</li>
					{/each}
				</ul>
				<p class="small">{running.chainId}. A practice chain with test coins that are worth nothing.</p>
			{/if}
		</section>

		<section class="band list" id="worlds" aria-labelledby="worlds-title">
			<h2 id="worlds-title">Worlds</h2>
			<div class="tabs" role="group" aria-label="Which worlds">
				{#snippet tab(which: Scope, label: string)}
					<button type="button" aria-pressed={scope === which} onclick={() => show(which)}>{label} <span>{many(which)}</span></button>
				{/snippet}
				{@render tab('all', 'All')}
				{@render tab('chain', 'On the chain')}
				{@render tab('web', 'Off the chain')}
				{@render tab('mine', 'Yours')}
			</div>

			{#if scope === 'mine'}
				<form onsubmit={find}>
					<label for="address">Your public wallet address</label>
					<div class="row">
						<input id="address" bind:value={address} placeholder="dukat1…" autocomplete="off" spellcheck="false" dir="ltr" />
						<Action type="submit">Find my worlds</Action>
					</div>
					<p class="small">Only the public address. Never type your secret words here or anywhere else.</p>
					<p role="status">
						{#if asked === 'busy'}Asking the chain…{:else if asked === 'wrong'}This is not a dukát address. It begins with dukat1.{:else if asked === 'failed'}The chain could not be asked. Try again in a minute.{:else if asked === 'yes' && !found.length}No worlds belong to this address.{/if}
					</p>
					{#if !members}<p>Planets you named in the browser game are kept with your player. <a href={player} rel="external">Open your player</a></p>{/if}
				</form>
				{#if members}
					<div class="door">
						{#if name === null}
							<p>Worlds you shared from the browser game are kept with your game account.</p>
							<Action onclick={() => (entering = true)}>Open your player</Action>
						{:else}
							<p>{name || 'Player'} is signed in. Worlds you share after the last round of a game show here.</p>
						{/if}
					</div>
				{/if}
			{/if}

			{#if worlds.length}
				<div class="filters">
					<label><span>Size</span>
						<select bind:value={side} onchange={() => (shown = PAGE)}>
							<option value={0}>Every size</option>
							{#each sides as wide (wide)}<option value={wide}>{wide} × {wide}</option>{/each}
						</select>
					</label>
					<label><span>Sort by</span>
						<select bind:value={order}>
							<option value="widest">Widest</option>
							<option value="oldest">Most generations</option>
							<option value="stars">Most stars</option>
							<option value="land">Most land</option>
							{#if likes}<option value="likes">Most liked</option>{/if}
						</select>
					</label>
					<label><span>Name or code</span>
						<input type="search" bind:value={code} placeholder={codeOf(weeks[0])} autocomplete="off" spellcheck="false" dir="ltr" />
					</label>
					{#if worlds.some((w) => w.sensitive || w.adultName)}
						<button type="button" class="hush" aria-pressed={sensitive} onclick={() => (sensitive = !sensitive)}>
							{@render eye()}Show sensitive
						</button>
					{/if}
				</div>
				{#if covered && !sensitive}<p class="small" role="status">Sensitive worlds left out: {covered}</p>{/if}
			{/if}

			<ul class="cards">
				{#each cards as { world, number } (world.id)}
					<li>
						<div class="picture">
							{#if world.sensitive && !looked.includes(world.id)}
								<div class="cover">
									{@render eye()}
									<p><b>Sensitive</b> People reported this world. Look only if you want to.</p>
									<Action onclick={() => looked.push(world.id)}>Show it</Action>
								</div>
							{:else if number !== null}<Ground world={number} picture={world.picture} />{:else}<span class="blank">{world.side}</span>{/if}
							{#if world.growing}<span class="growing">Growing now</span>{/if}
						</div>
						<div class="about">
							<h3 dir={world.name ? 'auto' : 'ltr'}>{callOf(world)}{#if world.adultName && (sensitive || mine.has(world.id))}{' '}<b class="adult">18+</b>{/if}</h3>
							<p class="small">{#if world.name && world.code}<bdi dir="ltr">{world.code}</bdi>{', '}{/if}{world.where === 'chain' ? 'On the chain' : 'Off the chain'}{mine.has(world.id) ? ', yours' : ''}{world.sensitive ? ', sensitive' : ''}</p>
							{#if world.removed}<p class="bad">Removed after reports. Only you see it here.</p>{/if}
							<dl>
								<div><dt>Size</dt><dd>{world.side} × {world.side}</dd></div>
								<div><dt>Generations</dt><dd>{world.generations.toLocaleString('en')}</dd></div>
								{#if number !== null}
									<div><dt>Stars</dt><dd>{world.stars} of 18</dd></div>
									<div><dt>Land</dt><dd>{world.land}%</dd></div>
								{/if}
							</dl>
							{#if world.likes !== undefined && !world.removed}
								<div class="acts">
									<button type="button" class="like" aria-pressed={liked.includes(world.id)} disabled={!members} onclick={() => members && change(world, (id) => members.like(id, !liked.includes(id)))} aria-label="Like world {callOf(world)}: {world.likes}">
										<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6z" /></svg>{world.likes}
									</button>
									{#if mine.has(world.id) && members}
										<button type="button" onclick={() => (naming = world)} aria-label="Name world {callOf(world)}">Name it</button>
										<button type="button" onclick={() => change(world, members.takeBack)} aria-label="Take back world {callOf(world)}">Take back</button>
									{:else if report}
										<button type="button" onclick={() => (flagging = world)} aria-label="Report world {callOf(world)}">
											<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4h11l-2 4 2 4H6" /></svg>Report
										</button>
									{/if}
								</div>
								{#if trouble === world.id}<p class="bad" role="alert">That did not work. Try again.</p>{/if}
							{/if}
						</div>
					</li>
				{/each}
			</ul>
			{#if !listed.length && chain}
				<p class="note">{worlds.length ? 'No worlds match. Try another size or code.' : members ? 'No worlds yet. Finish a game in the browser and share the first one.' : 'No worlds to show yet. The first ones come with the public node.'}</p>
			{/if}
			{#if listed.length > shown}<div class="row"><Action onclick={() => (shown += PAGE)}>Show more</Action></div>{/if}
			{#if listed.length}<p class="small">A shared world shows the land its player made. A world on the chain shows the ground it began with. The same code gives everybody the same ground and lanterns.</p>{/if}
		</section>

		<section class="band practise" id="practise" aria-labelledby="practise-title">
			<h2 id="practise-title">Practise before you sign</h2>
			<p>The browser game has the same boards, lanterns and rules of life as the one on the chain, where Beep also changes his plan. Everything is worked out on your own device. No wallet, no coins and no account.</p>
			<ol class="boards">
				{#each BOARDS as board (board)}
					<li><Ground world={weeks[1]} side={board} /><b>{board} × {board}</b></li>
				{/each}
			</ol>
			<p>You and Pip draw against Beep, and the board doubles after every round. On the chain a finished world can go on growing, from {WIDER[0]} up to a planet {WIDER.at(-1)?.toLocaleString('en')} squares wide.</p>
			<Action kind="go" href={play} plain>Play in the browser</Action>
		</section>
	</main>

	<footer class="band">
		<p>For adults of 18 and over. Test coins only: nothing here can be bought or sold, and playing never pays coins.</p>
		<p><a href="/dao.html" rel="external">The DAO</a> <a href="/tokenomics.html" rel="external">The dukát</a> <a href="/#about" rel="external">About and privacy</a></p>
	</footer>
</div>

{#snippet eye()}
	<svg class="eye" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM4 20 20 4" /></svg>
{/snippet}
{#if members && entering}<Enter {members} {player} close={() => (entering = false)} />{/if}
{#if members && naming}<Name world={naming} {members} close={() => (naming = null)} />{/if}
{#if report && flagging}<Flag world={flagging} {report} close={() => (flagging = null)} />{/if}

<style>
	@font-face { font-family: Fredoka; src: url('../../../../../public/fredoka.woff2') format('woff2'); font-weight: 300 700; font-display: swap; }
	@font-face { font-family: Nunito; src: url('../../../../../public/nunito.woff2') format('woff2'); font-weight: 200 1000; font-display: swap; }
	.page { --deep: #0a1f38; --sea: #12385c; --line: #2f5a84; --lamp: #ffe08a; --pale: #bcd0e6; background: var(--deep); color: #f4f1ff; font: 1.0625rem/1.55 Nunito, system-ui, sans-serif; color-scheme: dark; }
	.band { padding-block: clamp(2rem, 5vw, 4rem); padding-inline: max(1rem, calc((100% - 75rem) / 2)); }
	h1, h2, h3, .brand { font-family: Fredoka, Nunito, system-ui, sans-serif; font-weight: 600; line-height: 1.1; }
	h1 { font-size: clamp(2.1rem, 5vw, 3.25rem); max-width: 14ch; }
	h2 { font-size: clamp(1.7rem, 3.4vw, 2.4rem); margin-bottom: 1.25rem; }
	h3 { font-size: 1.2rem; }
	p { max-width: 65ch; }
	a { color: inherit; text-underline-offset: 0.2em; }
	:is(a, button, input, select):focus-visible { outline: 3px solid var(--lamp); outline-offset: 2px; }
	section { scroll-margin-top: 1rem; }
	.small { font-size: 0.9rem; color: var(--pale); }
	.row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; }
	.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.25rem 1.5rem; padding-block: 0.5rem; }
	.brand { font-size: 1.25rem; text-decoration: none; }
	nav { display: flex; gap: 1.25rem; }
	nav a, .brand { display: inline-flex; align-items: center; min-height: 2.75rem; }

	.hero { position: relative; background: var(--deep); }
	.map { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); overflow: hidden; max-height: 34rem; }
	.words { display: grid; gap: 1.1rem; padding-block: 1.75rem 2.5rem; }
	@media (max-width: 45rem) { .map { grid-template-columns: repeat(3, minmax(0, 1fr)); max-height: 66vw; } }

	.chain { background: var(--sea); }
	.figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 1.5rem; margin-bottom: 2rem; }
	.figures dt { font-weight: 700; }
	.figures dd:not(.small) { font: 600 clamp(2rem, 4.5vw, 3rem) / 1.15 Fredoka, Nunito, sans-serif; font-variant-numeric: tabular-nums; }
	.bad { color: var(--lamp); font-weight: 700; }
	.nodes { border-top: 1px solid var(--line); margin-bottom: 1rem; }
	.nodes li { display: grid; grid-template-columns: 1rem minmax(0, 1.3fr) minmax(0, 1.2fr) minmax(0, 2fr) minmax(0, 1.2fr); gap: 0.25rem 1rem; align-items: center; padding-block: 0.8rem; border-bottom: 1px solid var(--line); }
	.nodes b { overflow-wrap: anywhere; }
	.light { width: 0.8rem; height: 0.8rem; border: 2px solid var(--pale); }
	.light.on { background: #7fe9a8; border-color: #7fe9a8; }
	.light.off { background: #ff9db4; border-color: #ff9db4; }
	.bar { height: 0.6rem; background: var(--deep); }
	.bar i { display: block; height: 100%; background: var(--pale); }
	.stake { text-align: end; font-variant-numeric: tabular-nums; }
	@media (max-width: 45rem) {
		.nodes li { grid-template-columns: 1rem minmax(0, 1fr); }
		.nodes :is(.state, .bar, .stake) { grid-column: 2; text-align: start; }
	}
	.note { border: 2px dashed var(--line); padding: 1.25rem; max-width: 46rem; }
	.note p { margin-top: 0.5rem; }

	.tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.25rem; }
	.tabs button { min-height: 2.75rem; padding-inline: 1rem; border: 2px solid var(--line); border-radius: 0.75rem; font-weight: 700; cursor: pointer; }
	.tabs button[aria-pressed='true'] { background: #f4f1ff; color: var(--deep); border-color: #f4f1ff; }
	.tabs span { opacity: 0.75; font-variant-numeric: tabular-nums; }
	form { background: var(--sea); padding: 1.25rem; margin-bottom: 1.25rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
	form label { font-weight: 700; }
	form input { flex: 1 1 min(16rem, 100%); }
	.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
	.filters label { display: grid; gap: 0.3rem; font-weight: 700; }
	input, select { min-height: 2.75rem; min-width: 0; padding-inline: 0.75rem; border: 2px solid var(--line); border-radius: 0.6rem; background: var(--deep); color: inherit; font-size: 1rem; }
	input::placeholder { color: var(--pale); opacity: 0.8; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr)); gap: 1.5rem; margin-bottom: 1.5rem; }
	.cards li { background: var(--sea); display: flex; flex-direction: column; }
	.picture { position: relative; }
	.blank { display: grid; place-items: center; aspect-ratio: 1; font: 600 2.5rem Fredoka, sans-serif; color: var(--pale); background: #0d2948; }
	.growing { position: absolute; inset-block-end: 0; inset-inline-start: 0; background: var(--lamp); color: #14173a; font-weight: 800; font-size: 0.9rem; padding: 0.15rem 0.6rem; }
	.about { padding: 1rem; display: grid; gap: 0.6rem; }
	.about h3 { font-size: 1.35rem; text-align: start; }
	.adult { margin-inline-start: 0.5rem; padding: 0.1rem 0.4rem; border: 2px solid var(--lamp); color: var(--lamp); font: 800 0.8rem Nunito, sans-serif; vertical-align: middle; }
	.about h3 { overflow-wrap: anywhere; }
	.about dl { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem 1rem; }
	.about dt { font-size: 0.85rem; color: var(--pale); }
	.about dd { font-weight: 700; font-variant-numeric: tabular-nums; }
	.door { background: var(--sea); padding: 1.25rem; margin-bottom: 1.25rem; display: grid; gap: 0.75rem; justify-items: start; }
	.acts { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.25rem 1rem; }
	.acts button, .hush { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; font-weight: 700; cursor: pointer; }
	.acts .like { min-width: 4rem; font-weight: 800; }
	.acts .like:disabled { cursor: default; }
	.acts svg, .eye { width: 1.5rem; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
	.hush { align-self: end; justify-content: center; padding-inline: 1rem; border: 2px solid var(--line); border-radius: 0.6rem; }
	.hush[aria-pressed='true'] { background: #f4f1ff; color: var(--deep); border-color: #f4f1ff; }
	.cover { aspect-ratio: 1; grid-template-columns: minmax(0, 1fr); display: grid; gap: 0.6rem; align-content: center; justify-items: center; text-align: center; padding: 1rem; background: repeating-linear-gradient(45deg, #0d2948 0 0.75rem, #14365c 0.75rem 1.5rem); }
	.cover .eye { width: 2.25rem; color: var(--lamp); }
	.cover b { display: block; font-size: 1.15rem; }
	.like[aria-pressed='true'] svg { fill: #ff9db4; stroke: #ff9db4; }

	@media (max-width: 45rem) {
		.cards { grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr)); gap: 0.75rem; }
		.about { padding: 0.75rem; }
		.about h3 { font-size: 1.15rem; }
		.about dl { grid-template-columns: 1fr; }
		.about dl div { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 0.5rem; }
		.filters { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); }
	}
	.practise { background: var(--sea); display: grid; gap: 1.5rem; justify-items: start; }
	.practise h2 { margin: 0; }
	.boards { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.75rem; width: 100%; }
	.boards :global(canvas) { outline: 2px solid var(--line); }
	.boards b { display: block; margin-top: 0.4rem; font-size: 0.95rem; }
	@media (max-width: 45rem) { .boards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
	footer { display: grid; gap: 0.75rem; }
	footer a { display: inline-flex; min-height: 2.75rem; align-items: center; margin-inline-end: 1.25rem; }
</style>
