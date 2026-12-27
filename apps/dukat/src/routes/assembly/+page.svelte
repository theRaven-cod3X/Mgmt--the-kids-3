<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { nameOf, STANCES } from '#lib/senate.ts';
	import type { Look, Proposal, Senate, Stance } from '#lib/types.ts';
	import { anyMemberFrom, nice, road, until } from '#lib/words.ts';
	import { heard, t } from '#lib/tongue.ts';
	import Count from '#lib/ui/Count.svelte';
	import Form from '#lib/ui/Form.svelte';
	import Crowd from '#lib/ui/Crowd.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Propose from '#lib/ui/Propose.svelte';
	import Stay from '#lib/ui/Stay.svelte';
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

	const kinds = (p: Proposal) => (p.kind === 'charter' ? t('Number {0} · a change to the Charter', p.id) : p.kind === 'recall' ? t('Number {0} · a recall, voted in secret', p.id) : t('Number {0}', p.id));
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
	const who = (address: string, sen: Senate) => (address === sen.founder ? t('the Founder') : nameOf(address, sen));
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
		await app.sign({ do: 'position', id, choice: stance, text: s.reasons }, t('Your opinion is on the record'));
		s.reasons = '';
	}
	async function suggest() {
		const id = wording!.id;
		wording = null;
		await app.sign({ do: 'suggest', id, text: s.reasons, proposal: { kind: '', title: s.title, summary: s.summary, link: s.link } }, t('Your wording is there'));
		s.reasons = '';
	}

	/** A jury may find that new code cannot wait for two votes. */
	const canHurry = (p: Proposal, l: Look) =>
		l.juries && l.rules && l.votes && p.state === 'deliberation' && p.kind === 'charter' && !p.urgent && p.actions.length > 0 &&
		p.actions.every((a) => ['approve_code', 'migrate', 'upgrade'].some((k) => k in (a as object))) && !l.juries.cases.some((x) => x.matter.urgent?.proposal === p.id);
	let hurrying = $state<Proposal | null>(null);
	async function hurry() {
		const id = hurrying!.id;
		hurrying = null;
		await app.sign({ do: 'open_case', matter: { urgent: { proposal: id, reason } } }, t('The case is open'));
		reason = '';
	}
	async function stop() {
		const id = stopping;
		stopping = 0;
		await app.sign({ do: 'open_case', matter: { review: { proposal: id, reason } } }, t('The case is open'));
		reason = '';
	}
</script>

{#snippet card({ p, way }: { p: Proposal; way: ReturnType<typeof road> }, l: Look)}
	{const votes = $derived(last(p))}
	<li class="block proposal">
		<p class="quiet small">{kinds(p)}</p>
		<h3>{p.title}</h3>
		{#if p.summary}<p class="quiet">{p.summary}</p>{/if}
		{#if p.link}<p class="quiet" style="user-select:text">{p.link}</p>{/if}
		{#each p.does as d, i (i)}<p class="does">{heard(d)}</p>{/each}
		<Stages road={way} />
		{#if p.set_aside}<p class="quiet">{t('The jury did not agree about it. The vote before is set aside, and it is now voted twice, like a change to the Charter.')}</p>{/if}
		{#if p.urgent}<p class="quiet">{t('A jury found that this cannot wait. One vote of seven days decides, by two thirds.')}</p>{/if}
		{#if votes}
			<Count of={votes.yes + votes.no + votes.abstain} rows={[{ name: t('Yes'), n: votes.yes, look: 'yes' }, { name: t('No'), n: votes.no, look: 'no' }, { name: t('Abstain'), n: votes.abstain, look: 'abstain' }]} />
		{/if}
		{#if p.original}<details><summary>{t('The first wording')}</summary><h4>{p.original.title}</h4><p class="quiet">{p.original.summary}</p></details>{/if}
		{#if p.secret && ['voting', 'opening'].includes(p.state)}<p class="quiet">{p.state === 'opening' ? t('{0|sealed ballot is|sealed ballots are} in, {1} opened. Nobody sees how anyone voted before the vote is closed.', p.secret.sealed, p.secret.opened) : t('{0|sealed ballot is|sealed ballots are} in. Nobody sees how anyone voted before the vote is closed.', p.secret.sealed)}{#if l.nameless} {t('Once the vote is closed, everyone can read what is on a ballot, and nobody whose it is.')}{/if}</p>{/if}
		{#if app.me && p.secret && p.shown}<p class="quiet">{t('Your ballot is open and counts.')}</p>
		{:else if app.me && p.secret && p.handed && !p.mine}<p class="quiet">{p.state === 'voting' ? t('Your sealed ballot is in. Another one takes its place. Open it once the vote is closed.') : p.state === 'opening' ? t('Your ballot is in and still closed. Open it, or it does not count.') : ''}</p>{/if}
		{#if senate}{@render advice(p, senate)}{/if}
		{#if app.me && p.state === 'voting' && p.mine}<p class="quiet">{p.mine === 'yes' ? t('You voted yes. A ballot is final.') : p.mine === 'no' ? t('You voted no. A ballot is final.') : t('You abstained. A ballot is final.')}</p>{/if}
		{#if canTry(p) && !way.over}<div class="row"><p class="quiet small">{t('See what it would change if it passed today. Nothing is sent.')}</p><button onclick={() => (trying = p)}>{t('Try it on a copy')}</button></div>{/if}
		{#if app.me}
			<div class="acts">
				{#if p.secret && p.state === 'voting' && l.votes}
					<button class="go" onclick={() => app.sign({ do: 'seal_vote', id: p.id, choice: 'yes' }, t('Your sealed ballot is in'))}>{t('Seal a yes')}</button>
					<button class="cancel" onclick={() => app.sign({ do: 'seal_vote', id: p.id, choice: 'no' }, t('Your sealed ballot is in'))}>{t('Seal a no')}</button>
					<button onclick={() => app.sign({ do: 'seal_vote', id: p.id, choice: 'abstain' }, t('Your sealed ballot is in'))}>{t('Abstain, sealed')}</button>
				{:else if p.secret && p.state === 'opening' && p.handed && !p.mine && !p.shown}
					<button class="go" onclick={() => app.sign({ do: 'open_vote', id: p.id }, t('Your ballot is open'))}>{t('Open my ballot')}</button>
				{:else if p.state === 'voting' && !p.mine && l.votes}
					<button class="go" onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'yes' }, t('You voted yes'))}>{t('Vote yes')}</button>
					<button class="cancel" onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'no' }, t('You voted no'))}>{t('Vote no')}</button>
					<button onclick={() => app.sign({ do: 'vote', id: p.id, choice: 'abstain' }, t('You abstained'))}>{t('Abstain')}</button>
				{/if}
				{#if p.state === 'initiative' && l.votes}<button class="go" onclick={() => app.sign({ do: 'endorse', id: p.id }, t('You support it'))}>{t('Support it')}</button>{/if}
				{#if canQueue(p, l)}<button class="go" onclick={() => app.sign({ do: 'queue', id: p.id }, t('It is in the timelock'))}>{t('Hand it to the timelock')}</button>{/if}
				{#if canCarry(p)}<button class="go" onclick={() => app.sign({ do: 'carry_out', id: p.wait!.id }, t('Carried out'))}>{t('Carry it out')}</button>{/if}
				{#if senate?.steers && early(p)}<button onclick={() => (speaking = p)}>{t('Give an opinion')}</button><button onclick={() => ((s.title = p.title), (s.summary = p.summary), (s.link = p.link ?? ''), (wording = p))}>{t('Suggest other words')}</button>{/if}
				{#if senate && p.state === 'gap' && l.votes && !hasPanel(p)}<button onclick={() => app.sign({ do: 'open_case', matter: { panel: { proposal: p.id } } }, t('The panel will be drawn'))}>{t('Call a citizens’ panel')}</button>{/if}
				{#if canStop(p, l)}<button onclick={() => (stopping = p.id)}>{t('Ask a jury to stop it')}</button>{/if}
				{#if canHurry(p, l)}<button onclick={() => (hurrying = p)}>{t('Ask a jury to hurry it')}</button>{/if}
			</div>
		{/if}
	</li>
{/snippet}

{#snippet advice(p: Proposal, sen: Senate)}
	{const o = $derived(sen.opinions[p.id])}
	{#if o && o.positions.length + o.suggestions.length}
		<details class="advice">
			<summary>{o.opinion ? t('The Senate: {0}', t(STANCES[o.opinion])) : sen.founding ? t('What the Founder says in the Senate’s place') : t('What senators say')} ({o.positions.length + o.suggestions.length})</summary>
			<ul class="people">
				{#each o.positions as x (x.by)}<li><h4>{x.seat ? t('{0}, seat {1}: {2}', who(x.by, sen), x.seat, t(STANCES[x.stance])) : who(x.by, sen) + ': ' + t(STANCES[x.stance])}</h4><p>{x.reasons}</p></li>{/each}
				{#each o.suggestions as x (x.by)}
					<li>
						<h4>{x.taken ? t('{0} suggests other words, and they were taken', who(x.by, sen)) : t('{0} suggests other words', who(x.by, sen))}</h4>
						<p><b>{x.title}</b></p><p class="quiet">{x.summary}</p><p>{x.reasons}</p>
						{#if app.me?.address === p.proposer && early(p) && !x.taken}<div class="acts"><button class="go" onclick={() => app.sign({ do: 'accept', id: p.id, to: x.by }, t('The new words stand'))}>{t('Take these words')}</button></div>{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
{/snippet}

<div class="head">
	<h1>{t('Assembly')}</h1>
	{#if app.me && look}<button class="go" disabled={!look.votes && !look.founder} onclick={() => (proposing = true)}>{t('Propose something')}</button>{/if}
	{#if look}
		<p>{t('{0|member|members}, one vote each. The treasury holds {1} DUKT.', look.members, nice(look.treasury))}
			{#if look.daySeconds < 86400}{t('On this chain one of the Charter’s days lasts {0}.', until(look.daySeconds, 0))}{/if}</p>
	{/if}
</div>
{#if !look}<NoChain />{:else}
	<Stay />
	{#if look.asleep}<p class="note" style="margin-bottom:14px">{t('Your membership is asleep, because you did nothing here for a year. You are not counted until you act again, and your next vote wakes you.')}</p>{/if}
	<ul class="list">
		{#each open as c (c.p.id)}{@render card(c, look)}{:else}<li class="block quiet">{t('There is nothing to decide now.')}</li>{/each}
	</ul>
	{#if past.length}
		<details style="margin-top:20px"><summary>{t('Decided before ({0})', past.length)}</summary><ul class="list">{#each past as c (c.p.id)}{@render card(c, look)}{/each}</ul></details>
	{/if}
	<Crowd />
	{#if app.me && look.member && look.rules}
		<div class="row" style="margin-top:20px"><p class="quiet small">{t('You can end your own membership at any time. No vote can end it for you.')}</p><button onclick={() => app.sign({ do: 'leave_dao' }, t('You left the DAO'))}>{t('Leave the DAO')}</button></div>
	{/if}
{/if}

{#if proposing}<Propose onclose={() => (proposing = false)} />{/if}
{#if trying}<Trial title={trying.title} of={{ proposal: trying.id }} onclose={() => (trying = null)} />{/if}
{#if speaking}
	<Form is="letter" title={t('Your opinion')} go={t('Go on')} act={speak} onclose={() => (speaking = null)}>
		<p class="quiet">{t('On “{0}”. It advises the members and decides nothing. You can change it until the vote opens.', speaking.title)}</p>
		<fieldset class="pick"><legend>{t('Where do you stand?')}</legend>
			{#each Object.entries(STANCES) as [is, says] (is)}<label><input type="radio" name="stance" value={is} bind:group={stance} /><span>{t(says)}</span></label>{/each}
		</fieldset>
		<label>{t('Why?')}<textarea bind:value={s.reasons} required maxlength="2000"></textarea></label>
	</Form>
{/if}
{#if wording}
	<Form is="paper" title={t('Suggest other words')} go={t('Go on')} act={suggest} onclose={() => (wording = null)}>
		<p class="quiet">{t('Only the words change, never what the proposal does. Whoever proposed it decides whether to take them.')}</p>
		<label>{t('Title')}<input bind:value={s.title} required maxlength="140" autocomplete="off" /></label>
		<label>{t('What and why')}<textarea bind:value={s.summary} maxlength="2000"></textarea></label>
		<label>{t('Why are these words better?')}<textarea bind:value={s.reasons} required maxlength="2000"></textarea></label>
	</Form>
{/if}
{#if stopping}
	<Form is="brake" title={t('Stop proposal {0}?', stopping)} go={t('Go on')} act={stop} onclose={() => (stopping = 0)}>
		<p class="quiet">{t('A jury decides whether it would break a promise of the Charter. Everything about the proposal waits for the verdict.')}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('Which promise, and how?')}<small>{t('Everyone can read this on the chain')}</small><textarea bind:value={reason} required maxlength="500" autofocus></textarea></label>
	</Form>
{/if}
{#if hurrying}
	<Form is="time" title={t('Can this not wait?')} go={t('Go on')} act={hurry} onclose={() => (hurrying = null)}>
		<p class="quiet">{t('If a jury agrees, one vote of seven days decides on “{0}”, still by two thirds.', hurrying.title)}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('What would happen meanwhile?')}<small>{t('Everyone can read this on the chain. Leave out what would help an attacker')}</small><textarea bind:value={reason} required maxlength="500" autofocus></textarea></label>
	</Form>
{/if}
