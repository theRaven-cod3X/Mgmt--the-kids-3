<script lang="ts">
	// The worlds of the community: on the chain, off it, and the visitor's own, with filters, likes, names and reports.
	import Action from '#lib/ui/Action.svelte';
	import { codeOf, worldOf, worldOfWeek } from '#lib/game/world-seed.ts';
	import Flag from './Flag.svelte';
	import Name from './Name.svelte';
	import Ground from './Ground.svelte';
	import { chainWorlds, chosen, inScope, type ChainStatus, type Members, type Order, type Report, type Scope, type World } from './worlds.ts';

	type Props = {
		chain: ChainStatus | null;
		web: World[];
		own: string[];
		ownedBy: (address: string) => Promise<string[] | null>;
		player: string;
		members?: Members;
		name: string | null;
		liked: string[];
		report?: Report;
		sensitive: boolean;
		/** Opens the way in for a player of this device. */
		enter: () => void;
	};
	let { chain, web, own, ownedBy, player, members, name, liked, report, sensitive = $bindable(), enter }: Props = $props();

	const PAGE = 12;
	const example = codeOf(worldOfWeek(1));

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
	let flagging: World | null = $state(null);
	let naming: World | null = $state(null);
	let busy = $state('');
	let trouble = $state('');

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
		if (name === null) return enter();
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

<section aria-labelledby="worlds-title">
	<h2 id="worlds-title">Worlds of the community</h2>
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
					<Action onclick={enter}>Open your player</Action>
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
				<input type="search" bind:value={code} placeholder={example} autocomplete="off" spellcheck="false" dir="ltr" />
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
	{#if listed.length > shown}<div class="row more"><Action onclick={() => (shown += PAGE)}>Show more</Action></div>{/if}
	{#if listed.length}<p class="small">A shared world shows the land its player made. A world on the chain shows the ground it began with. The same code gives everybody the same ground and lanterns.</p>{/if}
</section>

{#snippet eye()}
	<svg class="eye" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM4 20 20 4" /></svg>
{/snippet}
{#if members && naming}<Name world={naming} {members} close={() => (naming = null)} />{/if}
{#if report && flagging}<Flag world={flagging} {report} close={() => (flagging = null)} />{/if}

<style>
	.tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.25rem; }
	.tabs button { min-height: 2.75rem; padding-inline: 1rem; border: 2px solid var(--line); border-radius: 0.75rem; font-weight: 700; cursor: pointer; }
	.tabs button[aria-pressed='true'] { background: var(--lamp); color: var(--pl-deep); border-color: var(--lamp); }
	.tabs span { opacity: 0.75; font-variant-numeric: tabular-nums; }
	form { border-radius: 14px; background: var(--sea); padding: 1.25rem; margin-bottom: 1.25rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
	form label { font-weight: 700; }
	form input { flex: 1 1 min(16rem, 100%); }
	.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
	.filters label { display: grid; gap: 0.3rem; font-weight: 700; }
	input, select { min-height: 2.75rem; min-width: 0; padding-inline: 0.75rem; border: 2px solid var(--line); border-radius: 0.6rem; background: var(--deep); color: inherit; font-size: 1rem; }
	input::placeholder { color: var(--pale); opacity: 0.8; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr)); gap: 1.5rem; margin-bottom: 1.5rem; }
	.cards li { overflow: hidden; border-radius: 14px; background: var(--sea); display: flex; flex-direction: column; }
	.more { margin-bottom: 1.25rem; }
	.picture { position: relative; }
	.blank { display: grid; place-items: center; aspect-ratio: 1; font: 850 2.5rem Nunito, sans-serif; color: var(--pale); background: #0a1531; }
	.growing { position: absolute; inset-block-end: 0; inset-inline-start: 0; background: var(--lamp); color: #14173a; font-weight: 800; font-size: 0.9rem; padding: 0.15rem 0.6rem; }
	.about { padding: 1rem; display: grid; gap: 0.6rem; }
	.about h3 { font-size: 1.35rem; text-align: start; }
	.adult { margin-inline-start: 0.5rem; padding: 0.1rem 0.4rem; border: 2px solid var(--lamp); color: var(--lamp); font: 800 0.8rem Nunito, sans-serif; vertical-align: middle; }
	.about h3 { overflow-wrap: anywhere; }
	.about dl { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem 1rem; }
	.about dt { font-size: 0.85rem; color: var(--pale); }
	.about dd { font-weight: 700; font-variant-numeric: tabular-nums; }
	.door { border-radius: 14px; background: var(--sea); padding: 1.25rem; margin-bottom: 1.25rem; display: grid; gap: 0.75rem; justify-items: start; }
	.acts { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.25rem 1rem; }
	.acts button, .hush { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; font-weight: 700; cursor: pointer; }
	.acts .like { min-width: 4rem; font-weight: 800; }
	.acts .like:disabled { cursor: default; }
	.acts svg, .eye { width: 1.5rem; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
	.hush { align-self: end; justify-content: center; padding-inline: 1rem; border: 2px solid var(--line); border-radius: 0.6rem; }
	.hush[aria-pressed='true'] { background: #f4f1ff; color: var(--deep); border-color: #f4f1ff; }
	.cover { aspect-ratio: 1; grid-template-columns: minmax(0, 1fr); display: grid; gap: 0.6rem; align-content: center; justify-items: center; text-align: center; padding: 1rem; background: repeating-linear-gradient(45deg, #0a1531 0 0.75rem, #16264a 0.75rem 1.5rem); }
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
</style>
