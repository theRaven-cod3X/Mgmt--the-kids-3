<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { COLOURS, grantRoad, INKS, nameOf, terms } from '#lib/senate.ts';
	import type { Games, Grant, Honour, Matter, Senate } from '#lib/types.ts';
	import { count, day, moment, nice, plural, short, until } from '#lib/words.ts';
	import Form from '#lib/ui/Form.svelte';
	import Mosaic from '#lib/ui/Mosaic.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Stages from '#lib/ui/Stages.svelte';
	import Views from '#lib/ui/Views.svelte';

	const look = $derived(app.look);
	const civic = $derived(look?.civic);
	const senate = $derived(look?.senate);
	const me = $derived(app.me?.address);
	let view = $state<'games' | 'grants' | 'honours'>('games');
	const time = $derived((s: number) => ((look?.daySeconds ?? 86400) < 86400 ? moment(s) : day(s)));
	const digits = (text: string) => Array.from(text, Number);

	let entering = $state<{ event: 'long_life' | 'shared_world' } | null>(null);
	let world = $state('');
	async function enter() {
		const event = entering!.event;
		entering = null;
		await app.sign({ do: 'enter', choice: event, world }, 'You are in the Games');
		world = '';
	}
	let drawing = $state(false);
	let title = $state('');
	let ink = $state(1);
	let squares = $state(Array<number>(256).fill(0));
	async function hang() {
		drawing = false;
		const landed = await app.sign({ do: 'mosaic', name: title, big: squares.join('') }, 'Your mosaic hangs');
		if (landed) [title, squares] = ['', Array<number>(256).fill(0)];
	}
	/** Approving is a list on the chain, so one more or one less sends the whole list again. */
	const approve = (g: Games, id: number, on: boolean) =>
		app.sign({ do: 'approve', entries: on ? [...(g.approved ?? []), id] : (g.approved ?? []).filter((n) => n !== id) }, on ? 'You like it' : 'Taken back');

	let delivering = $state<Grant | null>(null);
	let link = $state('');
	async function deliver() {
		const id = delivering!.id;
		delivering = null;
		await app.sign({ do: 'deliver', id, link }, 'Your work is published');
		link = '';
	}
	let objecting = $state<{ matter: Matter; title: string; asks: string } | null>(null);
	async function object() {
		const matter = objecting!.matter;
		objecting = null;
		await app.sign({ do: 'open_case', matter }, 'The case is open');
	}
	let giving = $state<Honour | null>(null);
	const icon = (h: Honour) => (h.honour === 'wreath' ? 'wreath' : h.honour === 'senator' ? 'senate' : h.honour === 'juror' || h.honour === 'panelist' ? 'juries' : h.honour === 'validator' ? 'node' : h.honour === 'player' ? 'life' : 'star');
	const who = (address: string, s?: Senate) => (address === me ? 'you' : s ? nameOf(address, s) : short(address));
</script>

{#snippet games(g: Games, now: boolean)}
	{const over = $derived(g.closes <= app.now)}
	<div class="block">
		<h2>{now ? 'The Games of Life' : 'The Games before'}</h2>
		<p class="quiet">Of {terms(g.term)}. {g.on ? `Open for ${until(g.closes, app.now)} more.` : over ? `They closed on ${time(g.closes)}.` : `They open in ${until(g.opens, app.now)}, on ${time(g.opens)}, and last ${civic?.rules.games_days} days.`} Three contests, a wreath for each, and never a coin.</p>
	</div>
	<div class="cols contests">
		<div class="block">
			<h3>The long life</h3>
			<p class="quiet">Whose world lives through the most generations before it settles?</p>
			<ol class="ranks">{#each g.long_life.slice(0, 5) as x (x.world)}<li><b>{who(x.by, senate)}</b> {count(x.generations)} generations</li>{:else}<li class="quiet none">No entry yet.</li>{/each}</ol>
			{#if g.on && me && look?.member}<div class="acts"><button class="go" onclick={() => (entering = { event: 'long_life' })}>Enter a world</button></div>{/if}
		</div>
		<div class="block">
			<h3>The shared world</h3>
			<p class="quiet">Which world do the most members grow together?</p>
			<ol class="ranks">{#each g.shared_world.slice(0, 5) as x (x.world)}<li><b>{plural(x.members.length, 'member', 'members')}</b> {x.world.slice(0, 6)}, {count(x.generations)} generations</li>{:else}<li class="quiet none">No entry yet.</li>{/each}</ol>
			{#if g.on && me && look?.member}<div class="acts"><button class="go" onclick={() => (entering = { event: 'shared_world' })}>Enter a world</button></div>{/if}
		</div>
	</div>
	<div class="block">
		<div class="between">
			<h3>The mosaics</h3>
			{#if g.on && me && look?.member && !g.mosaics.some((m) => m.by === me)}<button class="go" onclick={() => (drawing = true)}>Make a mosaic</button>{/if}
		</div>
		<p class="quiet">Sixteen by sixteen squares. Members say which ones they like, as many as they want.{#if g.tie} Two or more lead. A public number breaks the tie{g.tie[1] > app.now ? ` in ${until(g.tie[1], app.now)}` : ''}.{/if}</p>
		{#if g.tie && g.tie[1] <= app.now && me}<div class="acts" style="margin-top:12px"><button class="go" onclick={() => app.sign({ do: 'draw_games', id: g.term }, 'The tie is broken')}>Break the tie</button></div>{/if}
		<ul class="gallery">
			{#each g.mosaics.toSorted((a, b) => Number(a.struck) - Number(b.struck) || b.approvals - a.approvals || a.id - b.id) as m (m.id)}
				{const liked = $derived(Boolean(g.approved?.includes(m.id)))}
				<li>
					{#if m.struck}<div class="mosaic struck">A jury took it down</div>{:else}<Mosaic squares={digits(m.squares)} label="{m.title}, a mosaic" />{/if}
					<h4>{m.struck ? 'Mosaic ' + m.id : m.title}</h4>
					<p class="quiet small">by {who(m.by, senate)} · liked by {count(m.approvals)}{g.best_mosaic === m.id ? ' · the wreath' : ''}</p>
					{#if g.on && me && look?.member && !m.struck}
						<div class="acts">
							{#if m.by !== me}<button class={liked ? '' : 'go'} aria-pressed={liked} onclick={() => approve(g, m.id, !liked)}>{liked ? 'Take it back' : 'I like it'}</button>
								<button onclick={() => (objecting = { matter: { mosaic: { term: g.term, entry: m.id } }, title: `Ask a jury about “${m.title}”?`, asks: 'A jury decides whether it keeps the rules. If it does not, it is taken down.' })}>Report</button>{/if}
						</div>
					{/if}
				</li>
			{:else}<li class="quiet none">No mosaic hangs yet.</li>{/each}
		</ul>
	</div>
{/snippet}

<div class="head">
	<h1>Common life</h1>
	{#if civic}<Views label="Ways to look at the common life" now={view} pick={(v) => (view = v)} all={[{ is: 'games', name: 'Games of Life' }, { is: 'grants', name: 'Grants' }, { is: 'honours', name: 'Honours' }]} />{/if}
	<p>What members do for each other besides deciding: they play, they work for everyone, and the chain remembers it.</p>
</div>

{#if !look}<NoChain />{:else if !civic || !senate}
	<p class="block quiet">This chain began before there were Games, grants and honours. A new practice chain has them from its first block.</p>
{:else if view === 'games'}
	<div class="stack">
		{#if civic.games[0]}{@render games(civic.games[0], true)}{/if}
		{#each civic.games.slice(1).filter((g) => g.long_life.length + g.shared_world.length + g.mosaics.length) as g (g.term)}<details><summary>The Games of {terms(g.term)}</summary><div class="stack" style="margin-top:12px">{@render games(g, false)}</div></details>{/each}
	</div>
{:else if view === 'grants'}
	<p class="quiet" style="margin-bottom:14px">Each of the 27 fields has the same small part of the treasury for a year. The Assembly passes a programme of grants. Half is paid at once, and half when the work is published for everyone.</p>
	<ul class="list">
		{#each civic.grants as g (g.id)}
			<li class="block proposal">
				<p class="quiet small">Grant {g.id} · seat {g.seat}, {senate.seats[g.seat - 1]?.name}</p>
				<h3>{g.purpose}</h3>
				<p>{nice(g.amount)} DUKT to {who(g.to, senate)}, since {time(g.granted)}</p>
				{#if g.link}<p class="does" style="user-select:text">{g.link}</p>{/if}
				<Stages road={grantRoad(g, app.now)} />
				{#if me}
					<div class="acts">
						{#if g.to === me && ['working', 'published'].includes(g.stage)}<button class={g.stage === 'working' ? 'go' : ''} onclick={() => (delivering = g)}>{g.stage === 'working' ? 'Publish the work' : 'Correct the link'}</button>{/if}
						{#if (g.stage === 'published' && (g.objections_until ?? 0) <= app.now) || (g.stage === 'working' && g.due < app.now)}<button class="go" onclick={() => app.sign({ do: 'settle', id: g.id }, 'Settled')}>Settle it</button>{/if}
						{#if g.stage === 'published' && (g.objections_until ?? 0) > app.now && g.to !== me && look.votes}<button onclick={() => (objecting = { matter: { grant: { grant: g.id } }, title: 'Was this work not done?', asks: 'A jury looks at the published work. If it says the work was not done, the second half goes back to the treasury.' })}>Object</button>{/if}
					</div>
				{/if}
			</li>
		{:else}<li class="block quiet">No grant is given yet. A programme for a field is a proposal in the Assembly.</li>{/each}
	</ul>
{:else}
	{#if !me}<p class="block quiet">Make a wallet first. Honours belong to a member.</p>{:else}
		{#if civic.may_watch}<div class="block row" style="margin-bottom:14px"><div><h3>The watch</h3><p class="quiet">Whoever keeps the chain through a whole term can take an honour for it. Begin now, and your validator is on the record.</p></div><div class="acts"><button class="go" onclick={() => app.sign({ do: 'watch' }, 'You keep the watch')}>Begin the watch</button></div></div>
		{:else if civic.watching}<p class="note" style="margin-bottom:14px">You keep the watch in {terms(senate.term)}. At its end you can take the honour.</p>{/if}
		{#if civic.earned.length}
			<h2>Yours to take</h2>
			<ul class="honours">{#each civic.earned as h (h.honour + h.fact)}<li class="block"><span class="medal"><Pixels icon={icon(h)} size={30} /></span><div><h3>{h.name}</h3><p class="quiet">{h.for}</p></div><button class="go" onclick={() => app.sign({ do: 'claim', honour: h.honour, fact: h.fact }, h.name + ' is yours')}>Take it</button></li>{/each}</ul>
		{/if}
		<section style={civic.earned.length ? '' : 'margin-top:0'}>
			<h2>Your honours</h2>
			<ul class="honours">
				{#each civic.honours as h (h.honour + h.fact)}
					<li class={h.ended ? 'block' : 'block done'}><span class="medal"><Pixels icon={icon(h)} size={30} /></span><div><h3>{h.name}</h3><p class="quiet">{h.for}, {time(h.at)}{h.ended === 'renounced' ? '. You gave it back' : h.ended ? '. A jury struck it' : ''}</p></div>{#if !h.ended}<button onclick={() => (giving = h)}>Give back</button>{/if}</li>
				{:else}<li class="block quiet none">None yet. Sit on a jury, work for a grant, play in the Games or serve a term, and the record shows it.</li>{/each}
			</ul>
			<p class="quiet small" style="margin-top:14px">An honour is worth no coins, gives no extra vote and cannot be passed on. Nobody has to take one.</p>
		</section>
	{/if}
{/if}

{#if entering}
	<Form title={entering.event === 'long_life' ? 'Enter the long life' : 'Enter the shared world'} go="Go on" act={enter} onclose={() => (entering = null)}>
		<p class="quiet">{entering.event === 'long_life' ? 'A world that you brought to the chain while the Games are on, and that settled. Your best one counts.' : 'A world that you helped to grow while the Games are on. Everyone who grew it shares the wreath.'}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>Which world?<small>Its ID, 64 letters and digits. “Worlds” has a button that copies it</small><input bind:value={world} required autocomplete="off" spellcheck="false" autocapitalize="none" autofocus /></label>
	</Form>
{/if}
{#if drawing}
	<Form title="Your mosaic" go="Go on" disabled={!squares.some(Boolean)} act={hang} onclose={() => (drawing = false)}>
		<div class="inks" role="radiogroup" aria-label="Colour">{#each INKS as c, i (c)}<label title={COLOURS[i]}><input type="radio" name="ink" value={i + 1} bind:group={ink} aria-label={COLOURS[i]} /><span style:background={c}></span></label>{/each}</div>
		<Mosaic bind:squares draw {ink} label="Your mosaic, sixteen by sixteen squares" />
		<label>Its title<input bind:value={title} required maxlength="60" autocomplete="off" /></label>
		<p class="quiet small">One mosaic for each member in each Games. It stays on the chain and cannot be changed.</p>
	</Form>
{/if}
{#if delivering}
	<Form title="Publish the work" go="Go on" act={deliver} onclose={() => (delivering = null)}>
		<p class="quiet">{delivering.purpose}. Members have a week to look at it and to object. Then the second half follows.</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>Where can everyone find it?<input bind:value={link} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="https://" autofocus /></label>
	</Form>
{/if}
{#if objecting}<Form title={objecting.title} go="Go on" act={object} onclose={() => (objecting = null)}><p>{objecting.asks}</p></Form>{/if}
{#if giving}
	<Form title="Give it back?" go="Go on" danger onclose={() => (giving = null)} act={async () => { const h = giving!; giving = null; await app.sign({ do: 'renounce', honour: h.honour, fact: h.fact }, 'Given back'); }}>
		<p>“{giving.name}” ends for good. The record keeps that you had it and gave it back.</p>
	</Form>
{/if}
