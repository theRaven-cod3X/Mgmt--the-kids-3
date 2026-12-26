<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { COLOURS, grantRoad, INKS, nameOf, terms } from '#lib/senate.ts';
	import type { Games, Grant, Honour, Matter, Senate } from '#lib/types.ts';
	import { day, moment, short, until } from '#lib/words.ts';
	import { heard, nice, t } from '#lib/tongue.ts';
	import Banner from '#lib/ui/Banner.svelte';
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
		await app.sign({ do: 'enter', choice: event, world }, t('You are in the Games'));
		world = '';
	}
	let drawing = $state(false);
	let title = $state('');
	let ink = $state(1);
	let squares = $state(Array<number>(256).fill(0));
	async function hang() {
		drawing = false;
		const landed = await app.sign({ do: 'mosaic', name: title, big: squares.join('') }, t('Your mosaic hangs'));
		if (landed) [title, squares] = ['', Array<number>(256).fill(0)];
	}
	/** Approving is a list on the chain, so one more or one less sends the whole list again. */
	const approve = (g: Games, id: number, on: boolean) =>
		app.sign({ do: 'approve', entries: on ? [...(g.approved ?? []), id] : (g.approved ?? []).filter((n) => n !== id) }, on ? t('You like it') : t('Taken back'));

	let delivering = $state<Grant | null>(null);
	let link = $state('');
	async function deliver() {
		const id = delivering!.id;
		delivering = null;
		await app.sign({ do: 'deliver', id, link }, t('Your work is published'));
		link = '';
	}
	let objecting = $state<{ matter: Matter; title: string; asks: string } | null>(null);
	async function object() {
		const matter = objecting!.matter;
		objecting = null;
		await app.sign({ do: 'open_case', matter }, t('The case is open'));
	}
	let giving = $state<Honour | null>(null);
	const icon = (h: Honour) => (h.honour === 'wreath' ? 'wreath' : h.honour === 'senator' ? 'senate' : h.honour === 'juror' || h.honour === 'panelist' ? 'juries' : h.honour === 'validator' ? 'node' : h.honour === 'player' ? 'life' : 'star');
	const who = (address: string, s?: Senate) => (address === me ? t('you') : s ? nameOf(address, s) : short(address));
</script>

{#snippet games(g: Games, now: boolean)}
	{const over = $derived(g.closes <= app.now)}
	<div class="block">
		<Banner is="wreath" /><h2>{now ? t('The Games of Life') : t('The Games before')}</h2>
		<p class="quiet">{t('These belong to {0}.', terms(g.term))} {g.on ? t('They are open for {0} more.', until(g.closes, app.now)) : over ? t('They closed on {0}.', time(g.closes)) : t('They open in {0}, on {1}, and last {2} days.', until(g.opens, app.now), time(g.opens), civic?.rules.games_days ?? 0)} {t('Three contests, a wreath for each, and never a coin.')}</p>
	</div>
	<div class="cols contests">
		<div class="block">
			<Banner is="time" /><h3>{t('The long life')}</h3>
			<p class="quiet">{t('Whose world lives through the most generations before it settles?')}</p>
			<ol class="ranks">{#each g.long_life.slice(0, 5) as x (x.world)}<li><b>{who(x.by, senate)}</b> {t('{0|generation|generations}', x.generations)}</li>{:else}<li class="quiet none">{t('No entry yet.')}</li>{/each}</ol>
			{#if g.on && me && look?.member}<div class="acts"><button class="go" onclick={() => (entering = { event: 'long_life' })}>{t('Enter a world')}</button></div>{/if}
		</div>
		<div class="block">
			<Banner is="grows" /><h3>{t('The shared world')}</h3>
			<p class="quiet">{t('Which world do the most members grow together?')}</p>
			<ol class="ranks">{#each g.shared_world.slice(0, 5) as x (x.world)}<li><b>{t('{0|member|members}', x.members.length)}</b> {x.world.slice(0, 6)}, {t('{0|generation|generations}', x.generations)}</li>{:else}<li class="quiet none">{t('No entry yet.')}</li>{/each}</ol>
			{#if g.on && me && look?.member}<div class="acts"><button class="go" onclick={() => (entering = { event: 'shared_world' })}>{t('Enter a world')}</button></div>{/if}
		</div>
	</div>
	<div class="block">
		<Banner is="mosaic" /><div class="between">
			<h3>{t('The mosaics')}</h3>
			{#if g.on && me && look?.member && !g.mosaics.some((m) => m.by === me)}<button class="go" onclick={() => (drawing = true)}>{t('Make a mosaic')}</button>{/if}
		</div>
		<p class="quiet">{t('Sixteen by sixteen squares. Members say which ones they like, as many as they want.')}{#if g.tie} {g.tie[1] > app.now ? t('Two or more lead. A public number breaks the tie in {0}.', until(g.tie[1], app.now)) : t('Two or more lead. A public number breaks the tie.')}{/if}</p>
		{#if g.tie && g.tie[1] <= app.now && me}<div class="acts" style="margin-top:12px"><button class="go" onclick={() => app.sign({ do: 'draw_games', id: g.term }, t('The tie is broken'))}>{t('Break the tie')}</button></div>{/if}
		<ul class="gallery">
			{#each g.mosaics.toSorted((a, b) => Number(a.struck) - Number(b.struck) || b.approvals - a.approvals || a.id - b.id) as m (m.id)}
				{const liked = $derived(Boolean(g.approved?.includes(m.id)))}
				<li>
					{#if m.struck}<div class="mosaic struck">{t('A jury took it down')}</div>{:else}<Mosaic squares={digits(m.squares)} label={t('{0}, a mosaic', m.title)} />{/if}
					<h4>{m.struck ? t('Mosaic {0}', m.id) : m.title}</h4>
					<p class="quiet small">{t('by {0} · liked by {1}', who(m.by, senate), m.approvals)}{g.best_mosaic === m.id ? ' · ' + t('the wreath') : ''}</p>
					{#if g.on && me && look?.member && !m.struck}
						<div class="acts">
							{#if m.by !== me}<button class={liked ? '' : 'go'} aria-pressed={liked} onclick={() => approve(g, m.id, !liked)}>{liked ? t('Take it back') : t('I like it')}</button>
								<button onclick={() => (objecting = { matter: { mosaic: { term: g.term, entry: m.id } }, title: t('Ask a jury about “{0}”?', m.title), asks: t('A jury decides whether it keeps the rules. If it does not, it is taken down.') })}>{t('Report')}</button>{/if}
						</div>
					{/if}
				</li>
			{:else}<li class="quiet none">{t('No mosaic hangs yet.')}</li>{/each}
		</ul>
	</div>
{/snippet}

<div class="head">
	<h1>{t('Common life')}</h1>
	{#if civic}<Views label={t('Ways to look at the common life')} now={view} pick={(v) => (view = v)} all={[{ is: 'games', name: t('Games of Life') }, { is: 'grants', name: t('Grants') }, { is: 'honours', name: t('Honours') }]} />{/if}
	<p>{t('What members do for each other besides deciding: they play, they work for everyone, and the chain remembers it.')}</p>
</div>

{#if !look}<NoChain />{:else if !civic || !senate}
	<p class="block quiet">{t('This chain began before there were Games, grants and honours. A new practice chain has them from its first block.')}</p>
{:else if view === 'games'}
	<div class="stack">
		{#if civic.games[0]}{@render games(civic.games[0], true)}{/if}
		{#each civic.games.slice(1).filter((g) => g.long_life.length + g.shared_world.length + g.mosaics.length) as g (g.term)}<details><summary>{t('The Games of {0}', terms(g.term))}</summary><div class="stack" style="margin-top:12px">{@render games(g, false)}</div></details>{/each}
	</div>
{:else if view === 'grants'}
	<Banner is="pay" />
	<p class="quiet" style="margin-bottom:14px">{t('Each of the 27 fields has the same small part of the treasury for a year. The Assembly passes a programme of grants. Half is paid at once, and half when the work is published for everyone.')}</p>
	<ul class="list">
		{#each civic.grants as g (g.id)}
			<li class="block proposal">
				<p class="quiet small">{t('Grant {0} · seat {1}, {2}', g.id, g.seat, t(senate.seats[g.seat - 1]?.name ?? ''))}</p>
				<h3>{g.purpose}</h3>
				<p>{t('{0} DUKT to {1}, since {2}', nice(g.amount), who(g.to, senate), time(g.granted))}</p>
				{#if g.link}<p class="does" style="user-select:text">{g.link}</p>{/if}
				<Stages road={grantRoad(g, app.now)} />
				{#if me}
					<div class="acts">
						{#if g.to === me && ['working', 'published'].includes(g.stage)}<button class={g.stage === 'working' ? 'go' : ''} onclick={() => (delivering = g)}>{g.stage === 'working' ? t('Publish the work') : t('Correct the link')}</button>{/if}
						{#if (g.stage === 'published' && (g.objections_until ?? 0) <= app.now) || (g.stage === 'working' && g.due < app.now)}<button class="go" onclick={() => app.sign({ do: 'settle', id: g.id }, t('Settled'))}>{t('Settle it')}</button>{/if}
						{#if g.stage === 'published' && (g.objections_until ?? 0) > app.now && g.to !== me && look.votes}<button onclick={() => (objecting = { matter: { grant: { grant: g.id } }, title: t('Was this work not done?'), asks: t('A jury looks at the published work. If it says the work was not done, the second half goes back to the treasury.') })}>{t('Object')}</button>{/if}
					</div>
				{/if}
			</li>
		{:else}<li class="block quiet">{t('No grant is given yet. A programme for a field is a proposal in the Assembly.')}</li>{/each}
	</ul>
{:else}
	{#if !me}<p class="block quiet">{t('Make a wallet first. Honours belong to a member.')}</p>{:else}
		{#if civic.may_watch}<div class="block row" style="margin-bottom:14px"><div><h3>{t('The watch')}</h3><p class="quiet">{t('Whoever keeps the chain through a whole term can take an honour for it. Begin now, and your validator is on the record.')}</p></div><div class="acts"><button class="go" onclick={() => app.sign({ do: 'watch' }, t('You keep the watch'))}>{t('Begin the watch')}</button></div></div>
		{:else if civic.watching}<p class="note" style="margin-bottom:14px">{t('You keep the watch in {0}. At its end you can take the honour.', terms(senate.term))}</p>{/if}
		{#if civic.earned.length}
			<h2>{t('Yours to take')}</h2>
			<ul class="honours">{#each civic.earned as h (h.honour + h.fact)}<li class="block"><span class="medal"><Pixels icon={icon(h)} size={30} /></span><div><h3>{heard(h.name)}</h3><p class="quiet">{heard(h.for)}</p></div><button class="go" onclick={() => app.sign({ do: 'claim', honour: h.honour, fact: h.fact }, t('{0} is yours', heard(h.name)))}>{t('Take it')}</button></li>{/each}</ul>
		{/if}
		<section style={civic.earned.length ? '' : 'margin-top:0'}>
			<Banner is="medal" /><h2>{t('Your honours')}</h2>
			<ul class="honours">
				{#each civic.honours as h (h.honour + h.fact)}
					<li class={h.ended ? 'block' : 'block done'}><span class="medal"><Pixels icon={icon(h)} size={30} /></span><div><h3>{heard(h.name)}</h3><p class="quiet">{heard(h.for)} · {time(h.at)}{h.ended === 'renounced' ? '. ' + t('You gave it back') : h.ended ? '. ' + t('A jury struck it') : ''}</p></div>{#if !h.ended}<button onclick={() => (giving = h)}>{t('Give back')}</button>{/if}</li>
				{:else}<li class="block quiet none">{t('None yet. Sit on a jury, work for a grant, play in the Games or serve a term, and the record shows it.')}</li>{/each}
			</ul>
			<p class="quiet small" style="margin-top:14px">{t('An honour is worth no coins, gives no extra vote and cannot be passed on. Nobody has to take one.')}</p>
		</section>
	{/if}
{/if}

{#if entering}
	<Form is={entering.event === 'long_life' ? 'wreath' : 'grows'} title={entering.event === 'long_life' ? t('Enter the long life') : t('Enter the shared world')} go={t('Go on')} act={enter} onclose={() => (entering = null)}>
		<p class="quiet">{entering.event === 'long_life' ? t('A world that you brought to the chain while the Games are on, and that settled. Your best one counts.') : t('A world that you helped to grow while the Games are on. Everyone who grew it shares the wreath.')}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('Which world?')}<small>{t('Its ID on this chain, 64 letters and digits. “Your worlds” has a button that copies it')}</small><input bind:value={world} required autocomplete="off" spellcheck="false" autocapitalize="none" autofocus /></label>
	</Form>
{/if}
{#if drawing}
	<Form is="mosaic" title={t('Your mosaic')} go={t('Go on')} disabled={!squares.some(Boolean)} act={hang} onclose={() => (drawing = false)}>
		<div class="inks" role="radiogroup" aria-label={t('Colour')}>{#each INKS as c, i (c)}<label title={t(COLOURS[i])}><input type="radio" name="ink" value={i + 1} bind:group={ink} aria-label={t(COLOURS[i])} /><span style:background={c}></span></label>{/each}</div>
		<Mosaic bind:squares draw {ink} label={t('Your mosaic, sixteen by sixteen squares')} />
		<label>{t('Its title')}<input bind:value={title} required maxlength="60" autocomplete="off" /></label>
		<p class="quiet small">{t('One mosaic for each member in each Games. It stays on the chain and cannot be changed.')}</p>
	</Form>
{/if}
{#if delivering}
	<Form is="letter" title={t('Publish the work')} go={t('Go on')} act={deliver} onclose={() => (delivering = null)}>
		<p class="quiet">{delivering.purpose}. {t('Members have a week to look at it and to object. Then the second half follows.')}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('Where can everyone find it?')}<input bind:value={link} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="https://" autofocus /></label>
	</Form>
{/if}
{#if objecting}<Form is="exam" title={objecting.title} go={t('Go on')} act={object} onclose={() => (objecting = null)}><p>{objecting.asks}</p></Form>{/if}
{#if giving}
	<Form is="medal" title={t('Give it back?')} go={t('Go on')} danger onclose={() => (giving = null)} act={async () => { const h = giving!; giving = null; await app.sign({ do: 'renounce', honour: h.honour, fact: h.fact }, t('Given back')); }}>
		<p>{t('“{0}” ends for good. The record keeps that you had it and gave it back.', heard(giving.name))}</p>
	</Form>
{/if}
