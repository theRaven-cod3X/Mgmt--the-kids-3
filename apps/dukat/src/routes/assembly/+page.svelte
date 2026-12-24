<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import type { Look, Proposal } from '#lib/types.ts';
	import { anyMemberFrom, count, nice, road } from '#lib/words.ts';
	import Count from '#lib/ui/Count.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Propose from '#lib/ui/Propose.svelte';
	import Stages from '#lib/ui/Stages.svelte';

	let proposing = $state(false);
	let stopping = $state(0);
	let reason = $state('');
	const look = $derived(app.look);
	const cards = $derived(look ? look.proposals.toReversed().map((p) => ({ p, way: road(p, look, app.now) })) : []);
	const open = $derived(cards.filter((c) => !c.way.over));
	const past = $derived(cards.filter((c) => c.way.over));

	const kinds: Record<string, string> = { charter: ' · a change to the Charter', recall: ' · a recall' };
	const last = (p: Proposal) => p.rounds.findLast((r) => r.yes + r.no + r.abstain > 0);
	const canQueue = (p: Proposal, l: Look) => p.state === 'passed' && p.actions.length > 0 && (l.founder || !l.founding || (l.votes && anyMemberFrom(p, l) <= app.now));
	const canCarry = (p: Proposal) => p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at <= app.now;
	/** While a jury may still stop it: before the vote, or in the wait after it. */
	const canStop = (p: Proposal, l: Look) =>
		l.juries && l.votes && p.kind !== 'recall' && (p.state === 'deliberation' || (p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at > app.now) || (p.state === 'passed' && p.actions.length > 0));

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
		{#if app.me && p.state === 'voting' && p.mine}<p class="quiet">You voted {p.mine}. A ballot is final.</p>{/if}
		{#if app.me}
			<div class="acts">
				{#if p.state === 'voting' && !p.mine && l.votes}
					<button class="go" onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'yes' }, 'You voted yes')}>Vote yes</button>
					<button class="cancel" onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'no' }, 'You voted no')}>Vote no</button>
					<button onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'abstain' }, 'You abstained')}>Abstain</button>
				{/if}
				{#if p.state === 'initiative' && l.votes}<button class="go" onclick={() => app.sign({ do: 'endorse', id: p.id }, 'You support it')}>Support it</button>{/if}
				{#if canQueue(p, l)}<button class="go" onclick={() => app.sign({ do: 'queue', id: p.id }, 'It is in the timelock')}>Hand it to the timelock</button>{/if}
				{#if canCarry(p)}<button class="go" onclick={() => app.sign({ do: 'carry_out', id: p.wait!.id }, 'Carried out')}>Carry it out</button>{/if}
				{#if canStop(p, l)}<button onclick={() => (stopping = p.id)}>Ask a jury to stop it</button>{/if}
			</div>
		{/if}
	</li>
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
	<ul class="list">
		{#each open as c (c.p.id)}{@render card(c, look)}{:else}<li class="block quiet">There is nothing to decide now.</li>{/each}
	</ul>
	{#if past.length}
		<details style="margin-top:20px"><summary>Decided before ({past.length})</summary><ul class="list">{#each past as c (c.p.id)}{@render card(c, look)}{/each}</ul></details>
	{/if}
{/if}

{#if proposing}<Propose onclose={() => (proposing = false)} />{/if}
{#if stopping}
	<Form title="Stop proposal {stopping}?" go="Go on" act={stop} onclose={() => (stopping = 0)}>
		<p class="quiet">A jury decides whether it would break a promise of the Charter. Everything about the proposal waits for the verdict.</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>Which promise, and how?<small>Everyone can read this on the chain</small><textarea bind:value={reason} required maxlength="500" autofocus></textarea></label>
	</Form>
{/if}
