<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { nameOf, STANCES } from '#lib/senate.ts';
	import type { Look, Proposal, Senate, Stance } from '#lib/types.ts';
	import { anyMemberFrom, count, nice, road } from '#lib/words.ts';
	import Count from '#lib/ui/Count.svelte';
	import Form from '#lib/ui/Form.svelte';
	import Crowd from '#lib/ui/Crowd.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Propose from '#lib/ui/Propose.svelte';
	import Stages from '#lib/ui/Stages.svelte';
	import Trial from '#lib/ui/Trial.svelte';

	let proposing = $state(false);
	let trying = $state<Proposal | null>(null);
	let stopping = $state(0);
	let reason = $state('');
	const look = $derived(app.look);
	const cards = $derived(look ? look.proposals.toReversed().map((p) => ({ p, way: road(p, look, app.now) })) : []);
	const open = $derived(cards.filter((c) => !c.way.over));
	const past = $derived(cards.filter((c) => c.way.over));

	const kinds: Record<string, string> = { charter: ' · a change to the Charter', recall: ' · a recall, voted in secret' };
	const last = (p: Proposal) => p.rounds.findLast((r) => r.yes + r.no + r.abstain > 0);
	/** Before it is decided, and only if it does something. */
	const canTry = (p: Proposal) => p.actions.length > 0 && !['queued', 'executed'].includes(p.state);
	const canQueue = (p: Proposal, l: Look) => p.state === 'passed' && p.actions.length > 0 && (l.founder || !l.founding || (l.votes && anyMemberFrom(p, l) <= app.now));
	const canCarry = (p: Proposal) => p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at <= app.now;
	/** While a jury may still stop it: before the vote, or in the wait after it. */
	const canStop = (p: Proposal, l: Look) =>
		l.juries && l.votes && p.kind !== 'recall' && (p.state === 'deliberation' || (p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at > app.now) || (p.state === 'passed' && p.actions.length > 0));

	// ---------- the Senate's advice ----------
	const senate = $derived(look?.senate);
	/** The Senate speaks before the vote opens. */
	const early = (p: Proposal) => p.state === 'deliberation';
	const hasPanel = (p: Proposal) => Boolean(look?.juries?.cases.some((x) => x.matter.panel?.proposal === p.id));
	let speaking = $state<Proposal | null>(null);
	let wording = $state<Proposal | null>(null);
	let stance = $state<Stance>('for');
	const s = $state({ title: '', summary: '', link: '', reasons: '' });
	async function speak() {
		const id = speaking!.id;
		speaking = null;
		await app.sign({ do: 'position', id, choice: stance, text: s.reasons }, 'Your opinion is on the record');
		s.reasons = '';
	}
	async function suggest() {
		const id = wording!.id;
		wording = null;
		await app.sign({ do: 'suggest', id, text: s.reasons, proposal: { kind: '', title: s.title, summary: s.summary, link: s.link } }, 'Your wording is there');
		s.reasons = '';
	}

	async function stop() {
		const id = stopping;
		stopping = 0;
		await app.sign({ do: 'open_case', matter: { review: { proposal: id, reason } } }, 'The case is open');
		reason = '';
	}
</script>

{#snippet card({ p, way }: { p: Proposal; way: ReturnType<typeof road> }, l: Look)}
	{const votes = $derived(last(p))}
	<li class="block proposal">
		<p class="quiet small">Number {p.id}{kinds[p.kind] ?? ''}</p>
		<h3>{p.title}</h3>
		{#if p.summary}<p class="quiet">{p.summary}</p>{/if}
		{#if p.link}<p class="quiet" style="user-select:text">{p.link}</p>{/if}
		{#each p.does as d, i (i)}<p class="does">{d}</p>{/each}
		<Stages road={way} />
		{#if p.set_aside}<p class="quiet">The jury did not agree about it. The vote before is set aside, and it is now voted twice, like a change to the Charter.</p>{/if}
		{#if votes}
			<Count of={votes.yes + votes.no + votes.abstain} rows={[{ name: 'Yes', n: votes.yes, look: 'yes' }, { name: 'No', n: votes.no, look: 'no' }, { name: 'Abstain', n: votes.abstain, look: 'abstain' }]} />
		{/if}
		{#if p.original}<details><summary>The first wording</summary><h4>{p.original.title}</h4><p class="quiet">{p.original.summary}</p></details>{/if}
		{#if p.secret && ['voting', 'opening'].includes(p.state)}<p class="quiet">{count(p.secret.sealed)} sealed {p.secret.sealed === 1 ? 'ballot is' : 'ballots are'} in{p.state === 'opening' ? `, ${count(p.secret.opened)} opened` : ''}. Nobody sees how anyone voted before the vote is closed.</p>{/if}
		{#if app.me && p.secret && p.handed && !p.mine}<p class="quiet">{p.state === 'voting' ? 'Your sealed ballot is in. Another one takes its place. Open it once the vote is closed.' : p.state === 'opening' ? 'Your ballot is in and still closed. Open it, or it does not count.' : ''}</p>{/if}
		{#if senate}{@render advice(p, senate)}{/if}
		{#if app.me && p.state === 'voting' && p.mine}<p class="quiet">You voted {p.mine}. A ballot is final.</p>{/if}
		{#if canTry(p) && !way.over}<div class="row"><p class="quiet small">See what it would change if it passed today. Nothing is sent.</p><button onclick={() => (trying = p)}>Try it on a copy</button></div>{/if}
		{#if app.me}
			<div class="acts">
				{#if p.secret && p.state === 'voting' && l.votes}
					<button class="go" onclick={() => app.sign({ do: 'seal_vote', id: p.id, choice: 'yes' }, 'Your sealed ballot is in')}>Seal a yes</button>
					<button class="cancel" onclick={() => app.sign({ do: 'seal_vote', id: p.id, choice: 'no' }, 'Your sealed ballot is in')}>Seal a no</button>
					<button onclick={() => app.sign({ do: 'seal_vote', id: p.id, choice: 'abstain' }, 'Your sealed ballot is in')}>Abstain, sealed</button>
				{:else if p.secret && p.state === 'opening' && p.handed && !p.mine}
					<button class="go" onclick={() => app.sign({ do: 'open_vote', id: p.id }, 'Your ballot is open')}>Open my ballot</button>
				{:else if p.state === 'voting' && !p.mine && l.votes}
					<button class="go" onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'yes' }, 'You voted yes')}>Vote yes</button>
					<button class="cancel" onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'no' }, 'You voted no')}>Vote no</button>
					<button onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'abstain' }, 'You abstained')}>Abstain</button>
				{/if}
				{#if p.state === 'initiative' && l.votes}<button class="go" onclick={() => app.sign({ do: 'endorse', id: p.id }, 'You support it')}>Support it</button>{/if}
				{#if canQueue(p, l)}<button class="go" onclick={() => app.sign({ do: 'queue', id: p.id }, 'It is in the timelock')}>Hand it to the timelock</button>{/if}
				{#if canCarry(p)}<button class="go" onclick={() => app.sign({ do: 'carry_out', id: p.wait!.id }, 'Carried out')}>Carry it out</button>{/if}
				{#if senate?.steers && early(p)}<button onclick={() => (speaking = p)}>Give an opinion</button><button onclick={() => ((s.title = p.title), (s.summary = p.summary), (s.link = p.link ?? ''), (wording = p))}>Suggest other words</button>{/if}
				{#if senate && p.state === 'gap' && l.votes && !hasPanel(p)}<button onclick={() => app.sign({ do: 'open_case', matter: { panel: { proposal: p.id } } }, 'The panel will be drawn')}>Call a citizens’ panel</button>{/if}
				{#if canStop(p, l)}<button onclick={() => (stopping = p.id)}>Ask a jury to stop it</button>{/if}
			</div>
		{/if}
	</li>
{/snippet}

{#snippet advice(p: Proposal, sen: Senate)}
	{const o = $derived(sen.opinions[p.id])}
	{#if o && o.positions.length + o.suggestions.length}
		<details class="advice">
			<summary>{o.opinion ? `The Senate: ${STANCES[o.opinion].toLowerCase()}` : sen.founding ? 'What the Founder says in the Senate’s place' : 'What senators say'} ({o.positions.length + o.suggestions.length})</summary>
			<ul class="people">
				{#each o.positions as x (x.by)}<li><h4>{nameOf(x.by, sen)}{x.seat ? `, seat ${x.seat}` : ''}: {STANCES[x.stance].toLowerCase()}</h4><p>{x.reasons}</p></li>{/each}
				{#each o.suggestions as x (x.by)}
					<li>
						<h4>{nameOf(x.by, sen)} suggests other words{x.taken ? ', and they were taken' : ''}</h4>
						<p><b>{x.title}</b></p><p class="quiet">{x.summary}</p><p>{x.reasons}</p>
						{#if app.me?.address === p.proposer && early(p) && !x.taken}<div class="acts"><button class="go" onclick={() => app.sign({ do: 'accept', id: p.id, to: x.by }, 'The new words stand')}>Take these words</button></div>{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
{/snippet}

<div class="head">
	<h1>Assembly</h1>
	{#if app.me && look}<button class="go" disabled={!look.votes && !look.founder} onclick={() => (proposing = true)}>Propose something</button>{/if}
	{#if look}
		<p>{look.members === 1 ? 'One member, one vote.' : count(look.members) + ' members, one vote each.'} The treasury holds {nice(look.treasury)} DUKT.
			{#if look.daySeconds < 86400}On this chain one of the Charter’s days lasts {look.daySeconds === 60 ? 'a minute' : look.daySeconds + ' seconds'}.{/if}</p>
	{/if}
</div>
{#if !look}<NoChain />{:else}
	{#if look.asleep}<p class="note" style="margin-bottom:14px">Your membership is asleep, because you did nothing here for a year. You are not counted until you act again, and your next vote wakes you.</p>{/if}
	<ul class="list">
		{#each open as c (c.p.id)}{@render card(c, look)}{:else}<li class="block quiet">There is nothing to decide now.</li>{/each}
	</ul>
	{#if past.length}
		<details style="margin-top:20px"><summary>Decided before ({past.length})</summary><ul class="list">{#each past as c (c.p.id)}{@render card(c, look)}{/each}</ul></details>
	{/if}
	<Crowd />
{/if}

{#if proposing}<Propose onclose={() => (proposing = false)} />{/if}
{#if trying}<Trial title={trying.title} of={{ proposal: trying.id }} onclose={() => (trying = null)} />{/if}
{#if speaking}
	<Form title="Your opinion" go="Go on" act={speak} onclose={() => (speaking = null)}>
		<p class="quiet">On “{speaking.title}”. It advises the members and decides nothing. You can change it until the vote opens.</p>
		<fieldset class="pick"><legend>Where do you stand?</legend>
			{#each Object.entries(STANCES) as [is, says] (is)}<label><input type="radio" name="stance" value={is} bind:group={stance} /><span>{says}</span></label>{/each}
		</fieldset>
		<label>Why?<textarea bind:value={s.reasons} required maxlength="2000"></textarea></label>
	</Form>
{/if}
{#if wording}
	<Form title="Suggest other words" go="Go on" act={suggest} onclose={() => (wording = null)}>
		<p class="quiet">Only the words change, never what the proposal does. Whoever proposed it decides whether to take them.</p>
		<label>Title<input bind:value={s.title} required maxlength="140" autocomplete="off" /></label>
		<label>What and why<textarea bind:value={s.summary} maxlength="2000"></textarea></label>
		<label>Why are these words better?<textarea bind:value={s.reasons} required maxlength="2000"></textarea></label>
	</Form>
{/if}
{#if stopping}
	<Form title="Stop proposal {stopping}?" go="Go on" act={stop} onclose={() => (stopping = 0)}>
		<p class="quiet">A jury decides whether it would break a promise of the Charter. Everything about the proposal waits for the verdict.</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>Which promise, and how?<small>Everyone can read this on the chain</small><textarea bind:value={reason} required maxlength="500" autofocus></textarea></label>
	</Form>
{/if}
