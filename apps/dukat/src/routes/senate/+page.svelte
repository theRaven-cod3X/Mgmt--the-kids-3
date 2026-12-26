<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { election, goesOn, nameOf, OCCASIONS, onPaper, running, terms, winner } from '#lib/senate.ts';
	import type { Candidate, Election, Petition, Senate } from '#lib/types.ts';
	import { t } from '#lib/tongue.ts';
	import { day, moment, short, until } from '#lib/words.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import Ballot from '#lib/ui/Ballot.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Propose from '#lib/ui/Propose.svelte';
	import Stages from '#lib/ui/Stages.svelte';
	import Views from '#lib/ui/Views.svelte';

	const look = $derived(app.look);
	const senate = $derived(look?.senate);
	const me = $derived(app.me?.address);
	let view = $state<'seats' | 'elections' | 'desk'>('seats');
	let picked = $state(1);

	const live = $derived(senate?.elections.filter((e) => goesOn(e, app.now)) ?? []);
	const past = $derived(senate?.elections.filter((e) => !goesOn(e, app.now)) ?? []);
	const seat = $derived(senate?.seats[picked - 1]);
	/** The elections in which this seat is filled now. */
	const up = $derived(live.filter((e) => e.seats.includes(picked)));
	const nominating = $derived(live.find((e) => e.state === 'nominations' && e.seats.includes(picked)));
	const own = (e: Election) => e.candidates.find((c) => c.addr === me && !c.stood_down);

	const time = $derived((s: number) => ((look?.daySeconds ?? 86400) < 86400 ? moment(s) : day(s)));

	let standing = $state<Election | null>(null);
	const f = $state({ seat: 1, name: '', statement: '', link: '' });
	async function stand() {
		const id = standing!.id;
		standing = null;
		await app.sign({ do: 'stand', id, seat: f.seat, name: f.name, text: f.statement, link: f.link }, t('You stand for a seat'));
	}
	let paper = $state<{ e: Election; open: boolean } | null>(null);
	async function openBallot(e: Election) {
		if (e.kept) await app.sign({ do: 'open_ballot', id: e.id }, t('Your ballot is open'), () => t('It counts now.'));
		else paper = { e, open: true };
	}

	let writing = $state<'petition' | 'agenda' | 'report' | 'pause' | null>(null);
	let answering = $state<Petition | null>(null);
	const w = $state({ text: '', link: '' });
	const titles = { petition: t('Write to the Senate'), agenda: t('An agenda'), report: t('A report'), pause: t('Pause the game’s writes?') };
	async function write() {
		const what = writing!;
		writing = null;
		const { text, link } = w;
		if (what === 'petition') await app.sign({ do: 'petition', text, link }, t('The Senate has your letter'));
		else if (what === 'pause') await app.sign({ do: 'pause', text }, t('Your word for a pause is in'));
		else await app.sign({ do: 'publish', choice: what, text, link }, t('Published'));
		w.text = w.link = '';
	}
	async function answer() {
		const id = answering!.id;
		answering = null;
		await app.sign({ do: 'answer_petition', id, text: w.text }, t('Answered'));
		w.text = '';
	}
	let recalling = $state<{ action: 'recall_senator' | 'censure'; who?: string; seat?: number; title: string } | null>(null);
	let leaving = $state(false);

	const mayStand = $derived(Boolean(me && look?.member));
	const speaker = (by: string, s: Senate) => {
		const name = nameOf(by, s);
		return by === me ? t('You') : name.startsWith('dukat1') ? name : name[0].toUpperCase() + name.slice(1);
	};
</script>

{#snippet person(c: Candidate, e: Election, s: Senate)}
	<li>
		<div class="between"><h4>{c.name}</h4><span class="quiet small">{c.stood_down ? t('stood down') : e.state === 'nominations' ? t('Backed by {0} of {1} members', c.endorsements, c.needed) : ''}</span></div>
		<p>{c.statement}</p>
		{#if c.link}<p class="quiet small" style="user-select:text">{c.link}</p>{/if}
		<p class="quiet small">{short(c.addr)}{c.addr === me ? ' · ' + t('you') : ''}</p>
		{#if me && e.state === 'nominations' && !c.stood_down}
			<div class="acts">
				{#if c.addr === me}<button onclick={() => app.sign({ do: 'stand_down', id: e.id }, t('You stood down'))}>{t('Stand down')}</button>
				{:else if c.backed}<span class="quiet">{t('You back them')}</span>
				{:else if look?.votes}<button class="go" onclick={() => app.sign({ do: 'endorse_candidate', id: e.id, to: c.addr }, t('You back {0}', c.name))}>{t('Back {0}', c.name)}</button>{/if}
			</div>
		{/if}
	</li>
{/snippet}

{#snippet vote(e: Election, s: Senate)}
	{const names = $derived(e.seats.filter((n) => running(e, n).length > 0))}
	{const bare = $derived(e.seats.length - names.length)}
	<li class="block proposal">
		<p class="quiet small">{t('Election {0}', e.id)} · {e.takes_seat ? terms(e.term) : t('the rest of {0}', terms(e.term))}</p>
		<h3>{t(OCCASIONS[e.occasion] ?? 'An election')}</h3>
		<Stages road={election(e, app.now)} />
		{#if e.sealed[0]}
			<p class="quiet">{e.state === 'voting' && e.vote === 1 ? t('Ballots so far: {0}.', e.sealed[0]) : t('Ballots handed in: {0}, opened: {1}.', e.sealed[0], e.opened[0])}{#if e.sealed[1]} {t('In the runoff: {0} handed in, {1} opened.', e.sealed[1], e.opened[1])}{/if}</p>
		{/if}
		{#each e.lots.filter((l) => !l.drawn) as l (l.stage)}
			<p>{t('Two or more have the same number of votes. A public number that nobody knows beforehand breaks the tie.')}{l.round_at > app.now ? ' ' + t('It comes in {0}.', until(l.round_at, app.now)) : ''}</p>
			{#if me && l.round_at <= app.now}<div class="acts"><button class="go" onclick={() => app.sign({ do: 'draw_election', id: e.id, stage: l.stage }, t('The tie is broken'))}>{t('Break the tie')}</button></div>{/if}
		{/each}
		{#if me}
			<div class="acts">
				{#if e.state === 'nominations' && !own(e) && mayStand}<button class="go" onclick={() => ((f.seat = e.seats.includes(picked) ? picked : e.seats[0]), (standing = e))}>{t('Stand for a seat')}</button>{/if}
				{#if e.state === 'voting' && e.may && e.seats.some((n) => onPaper(e, n).length)}<button class="go" onclick={() => (paper = { e, open: false })}>{e.handed ? t('Hand in another ballot') : t('Fill in your ballot')}</button>{/if}
				{#if e.state === 'opening' && e.handed && !e.shown}<button class="go" onclick={() => openBallot(e)}>{t('Open my ballot')}</button>{/if}
				{#if e.state === 'ready'}<button class="go" onclick={() => app.sign({ do: 'count', id: e.id }, t('Counted'))}>{t('Count it')}</button>{/if}
			</div>
			{#if e.state === 'voting' && !e.may}<p class="quiet">{t('Your vote counts in votes that open after you have been a member long enough.')}</p>
			{:else if e.handed && e.state === 'voting'}<p class="quiet">{t('Your sealed ballot is in. Come back once the vote is closed and open it.')}</p>
			{:else if e.state === 'opening' && e.shown}<p class="quiet">{t('Your ballot is open and counts.')}</p>
			{:else if e.state === 'opening' && !e.handed}<p class="quiet">{t('You handed in no ballot in this vote.')}</p>{/if}
		{/if}
		{#each names as n (n)}
			{const r = $derived(e.results.find((x) => x.seat === n))}
			{const all = $derived(running(e, n))}
			<details open={names.length < 4 || e.state === 'nominations'}>
				<summary>{t('Seat {0}: {1}', n, t(s.seats[n - 1].name))} · {t('{0|candidate|candidates}', all.length)}{r?.state === 'won' ? ' · ' + t('elected: {0}', all.find((c) => c.number === r.won)?.name ?? '') : r?.state === 'empty' && e.state !== 'nominations' && e.state !== 'voting' ? ' · ' + t('nobody won') : ''}</summary>
				{#if r && r.ballots && e.state !== 'nominations' && !(e.state === 'voting' && e.vote === 1)}
					<div class="count">
						{#each all.filter((c) => c.endorsements >= c.needed) as c (c.number)}
							{const n = $derived(r.runoff_ballots && r.runoff?.includes(c.number) ? c.runoff_votes : c.approvals)}
							<span>{c.name}</span><i class="yes" style:--w="{(100 * n) / Math.max(1, r.runoff_ballots && r.runoff?.includes(c.number) ? r.runoff_ballots : r.ballots)}%"></i><b>{n}</b>
						{/each}
					</div>
				{/if}
				<ul class="people">{#each all as c (c.number)}{@render person(c, e, s)}{/each}</ul>
			</details>
		{/each}
		{#if bare && e.state !== 'soon' && e.state !== 'counted'}<p class="quiet">{names.length ? t('Seats without a candidate: {0}.', bare) : t('Nobody stands yet.')} {t('A seat without a winner stays empty until the next election.')}</p>{/if}
	</li>
{/snippet}

<div class="head">
	<h1>{t('Senate')}</h1>
	{#if senate}<Views label={t('Ways to look at the Senate')} now={view} pick={(v) => (view = v)} all={[{ is: 'seats', name: t('The 27 seats') }, { is: 'elections', name: t('Elections') }, { is: 'desk', name: t('Its work') }]} />{/if}
	<p>{t('Twenty-seven members, one for each field of life. The Senate advises, answers and may pause the game in danger. It never decides for the Assembly.')}</p>
</div>

{#if !look}<NoChain />{:else if !senate}
	<p class="block quiet">{t('This chain began before there was a Senate. A new practice chain has one from its first block.')}</p>
{:else}
	{#if senate.pause.paused}<p class="note" style="margin-bottom:14px">{senate.pause.ratified ? t('The Assembly has paused the game’s writes for {0} more.', until(senate.pause.until, app.now)) : t('The game’s writes are paused for {0} more.', until(senate.pause.until, app.now))} {senate.pause.reason} {t('Votes and payments go on.')}</p>{/if}

	{#if view === 'seats'}
		<div class="chamber">
			<div class="block">
				<p class="quiet">{senate.founding ? t('The Founder steers until {0}. Then the first Senate sits down.', time(senate.term_ends)) : t('{0} of 27 seats are taken. This is {1}, until {2}.', senate.seated, terms(senate.term), time(senate.term_ends))}</p>
				<div class="benches" role="group" aria-label={t('The seats')}>
					{#each senate.seats as x (x.seat)}
						<button class={x.holder ? (x.holder.addr === me ? 'mine' : 'held') : live.some((e) => (e.state === 'counted' ? winner(e, x.seat) : e.seats.includes(x.seat) && running(e, x.seat).length)) ? 'run' : ''} aria-pressed={picked === x.seat} aria-label="{t('Seat {0}: {1}', x.seat, t(x.name))}, {x.holder ? x.holder.name : t('empty')}" title={t(x.name)} onclick={() => (picked = x.seat)}>{x.seat}</button>
					{/each}
				</div>
				<p class="legend small"><span><i class="held"></i>{t('taken')}</span>{#if live.some((e) => e.state === 'counted')}<span><i class="run"></i>{t('elected')}</span>{:else}<span><i class="run"></i>{t('has candidates')}</span>{/if}<span><i></i>{t('empty')}</span>{#if senate.seat}<span><i class="mine"></i>{t('yours')}</span>{/if}</p>
			</div>
			{#if seat}
				<div class="block seat" aria-live="polite">
					<p class="quiet small">{t('Seat {0}', seat.seat)}</p>
					<h2>{t(seat.name)}</h2>
					{#if seat.holder}
						<p><b>{seat.holder.name}</b>{seat.holder.addr === me ? ' · ' + t('you') : ''}</p>
						<p class="quiet small">{short(seat.holder.addr)} · {t('since {0}', time(seat.holder.from))}</p>
					{:else}<p class="quiet">{senate.founding ? t('Nobody sits here yet.') : t('Nobody sits here.')}</p>{/if}
					{#each up as e (e.id)}
						{#if e.state === 'counted'}<p>{winner(e, seat.seat) ? t('{0} won this seat.', winner(e, seat.seat)?.name ?? '') : t('Nobody won this seat.')}</p>
						{:else}<p>{running(e, seat.seat).length ? t('Candidates: {0}.', running(e, seat.seat).map((c) => c.name).join(', ')) : t('Nobody stands for it yet.')}</p>{/if}
						<p class="quiet">{election(e, app.now).says}</p>
					{/each}
					<div class="acts">
						{#if me && nominating && !own(nominating) && mayStand}<button class="go" onclick={() => ((f.seat = picked), (standing = nominating))}>{t('Stand for this seat')}</button>{/if}
						{#if up.length}<button onclick={() => (view = 'elections')}>{t('See the election')}</button>{/if}
						{#if me && seat.holder && seat.holder.addr !== me && (look.votes || look.founder)}<button onclick={() => (recalling = { action: 'recall_senator', who: seat.holder!.addr, seat: seat.seat, title: t('Recall the senator of seat {0}', seat.seat) })}>{t('Propose a recall')}</button>{/if}
						{#if seat.holder && seat.holder.addr === me}<button onclick={() => (leaving = true)}>{t('Give up my seat')}</button>{/if}
					</div>
				</div>
			{/if}
		</div>
	{:else if view === 'elections'}
		<Banner is="ballot" />
		<ul class="list">{#each live as e (e.id)}{@render vote(e, senate)}{:else}<li class="block quiet">{t('There is no election now.')}{senate.founding ? ' ' + t('The first one comes before the founding term ends.') : ''}</li>{/each}</ul>
		{#if past.length}<details style="margin-top:20px"><summary>{t('Elections before ({0})', past.length)}</summary><ul class="list">{#each past as e (e.id)}{@render vote(e, senate)}{/each}</ul></details>{/if}
	{:else}
		{#if senate.steers}
			<div class="block row">
				<div><h3>{look.founder && senate.founding ? t('You speak in the Senate’s place') : t('You speak for your seat')}</h3><p class="quiet">{t('Your opinion on a proposal goes on the proposal itself, under Assembly.')}</p></div>
				<div class="acts"><button onclick={() => (writing = 'agenda')}>{t('Publish an agenda')}</button><button onclick={() => (writing = 'report')}>{t('Publish a report')}</button></div>
			</div>
		{/if}
		<section>
			<Banner is="letter" /><div class="between"><h2>{t('Letters to the Senate')}</h2>{#if me && look.member}<button class="go" onclick={() => (writing = 'petition')}>{t('Write to the Senate')}</button>{/if}</div>
			<ul class="list">
				{#each senate.petitions as p (p.id)}
					<li class="block proposal">
						<p class="quiet small">{t('Letter {0}', p.id)} · {speaker(p.by, senate)} · {time(p.at)}</p>
						<p>{p.text}</p>
						{#if p.link}<p class="quiet small" style="user-select:text">{p.link}</p>{/if}
						{#if p.answer}<p class="does">{t('Answer of {0}: {1}', speaker(p.answer.by, senate), p.answer.text)}</p>
						{:else}<p class="quiet">{p.due > app.now ? t('The Senate has {0} to answer.', until(p.due, app.now)) : t('The time for an answer is over. Everyone can see that none came.')}</p>{/if}
						{#if senate.steers && !p.answer}<div class="acts"><button class="go" onclick={() => (answering = p)}>{t('Answer it')}</button></div>{/if}
					</li>
				{:else}<li class="block quiet">{t('Nobody has written yet. Every letter gets an answer in public.')}</li>{/each}
			</ul>
		</section>
		<section>
			<Banner is="paper" /><h2>{t('Agendas and reports')}</h2>
			<ul class="list">
				{#each senate.papers as p (p.id)}
					<li class="block proposal"><p class="quiet small">{p.paper === 'agenda' ? t('An agenda') : t('A report')} · {speaker(p.by, senate)} · {time(p.at)}</p><p>{p.text}</p>{#if p.link}<p class="quiet small" style="user-select:text">{p.link}</p>{/if}</li>
				{:else}<li class="block quiet">{t('Nothing is published yet.')}</li>{/each}
			</ul>
		</section>
		<section>
			<Banner is="brake" /><h2>{t('In danger')}</h2>
			<div class="block row">
				<div>
					<h3>{senate.pause.paused ? t('The game’s writes are paused') : t('The brake')}</h3>
					<p class="quiet">{senate.founding ? t('The Founder can stop new worlds, growth and matches for up to seven days.') : t('Enough senators together can stop new worlds, growth and matches for up to seven days. Needed: {0}.', senate.pause.needed)} {t('Votes, payments and staking always go on. Only the Assembly makes it longer.')}</p>
					{#if senate.pause.asked.length}<p>{t('Senators who ask for a pause: {0}.', senate.pause.asked.length)} {senate.pause.asked_reason}</p>{/if}
				</div>
				{#if senate.steers}
					<div class="acts">
						{#if senate.pause.paused}<button class="go" onclick={() => app.sign({ do: 'lift' }, t('Your word is in'))}>{t('End the pause')}</button>
						{:else}<button class="cancel" disabled={senate.pause.next_from > app.now} title={senate.pause.next_from > app.now ? t('There was a pause not long ago') : undefined} onclick={() => (writing = 'pause')}>{t('Pause the game')}</button>{/if}
					</div>
				{/if}
			</div>
			{#if me && !senate.founding && senate.seated > 0 && look.votes}<p style="margin-top:14px"><button class="raised" onclick={() => (recalling = { action: 'censure', title: t('Send the whole Senate home') })}>{t('Propose to send the whole Senate home')}</button></p>{/if}
		</section>
	{/if}
{/if}

{#if standing && senate}
	<Form is="propose" title={t('Stand for a seat')} go={t('Go on')} act={stand} onclose={() => (standing = null)}>
		<p class="quiet">{t('Other members have to back you before you are on the paper. A senator cannot run a validator or receive a grant. What you write here stays on the chain.')}</p>
		<label>{t('Which seat?')}<select bind:value={f.seat}>{#each standing.seats as n (n)}<option value={n}>{n}: {t(senate.seats[n - 1].name)}</option>{/each}</select></label>
		<label>{t('The name people know you by')}<small>{t('It can be a pen name. Everyone can read it for ever')}</small><input bind:value={f.name} required maxlength="60" autocomplete="off" /></label>
		<label>{t('What do you stand for?')}<textarea bind:value={f.statement} required maxlength="2000"></textarea></label>
		<label>{t('A link to more')}<small>{t('You can leave this empty')}</small><input bind:value={f.link} autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	</Form>
{/if}
{#if paper}<Ballot e={paper.e} open={paper.open} onclose={() => (paper = null)} />{/if}
{#if writing}
	<Form is={writing === 'pause' ? 'brake' : writing === 'petition' ? 'letter' : 'paper'} title={titles[writing]} go={t('Go on')} act={write} onclose={() => (writing = null)}>
		<p class="quiet">{writing === 'petition' ? t('You can have one letter waiting at a time. Everyone can read it, so write nothing private.') : writing === 'pause' ? (senate?.founding ? t('New worlds, growth and matches stop for seven days, or until you end the pause.') : t('It begins once enough senators ask for it. Needed: {0}.', senate?.pause.needed ?? 0)) : t('Everyone can read it, and it stays on the chain.')}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{writing === 'pause' ? t('What is the danger?') : writing === 'petition' ? t('What do you ask?') : t('What does it say?')}<textarea bind:value={w.text} required maxlength={writing === 'pause' ? 500 : writing === 'petition' ? 2000 : 4000} autofocus></textarea></label>
		{#if writing !== 'pause'}<label>{t('A link to more')}<small>{t('You can leave this empty')}</small><input bind:value={w.link} autocomplete="off" spellcheck="false" autocapitalize="none" /></label>{/if}
	</Form>
{/if}
{#if answering}
	<Form is="letter" title={t('Answer letter {0}', answering.id)} go={t('Go on')} act={answer} onclose={() => (answering = null)}>
		<p class="does">{answering.text}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('The answer')}<textarea bind:value={w.text} required maxlength="2000" autofocus></textarea></label>
	</Form>
{/if}
{#if leaving}
	<Form is="moves" title={t('Give up your seat?')} go={t('Go on')} danger onclose={() => (leaving = false)} act={async () => { leaving = false; await app.sign({ do: 'resign' }, t('Your seat is free')); }}>
		<p>{t('Your seat becomes empty at once. If enough of the term is left, a new election fills it.')}</p>
	</Form>
{/if}
{#if recalling}<Propose {...recalling} onclose={() => (recalling = null)} />{/if}
