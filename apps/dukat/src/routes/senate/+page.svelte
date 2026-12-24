<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { election, goesOn, nameOf, OCCASIONS, onPaper, running, terms, winner } from '#lib/senate.ts';
	import type { Candidate, Election, Petition, Senate } from '#lib/types.ts';
	import { count, day, moment, plural, short, until } from '#lib/words.ts';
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
		await app.sign({ do: 'stand', id, seat: f.seat, name: f.name, text: f.statement, link: f.link }, 'You stand for a seat');
	}
	let paper = $state<{ e: Election; open: boolean } | null>(null);
	async function openBallot(e: Election) {
		if (e.kept) await app.sign({ do: 'open_ballot', id: e.id }, 'Your ballot is open', () => 'It counts now.');
		else paper = { e, open: true };
	}

	let writing = $state<'petition' | 'agenda' | 'report' | 'pause' | null>(null);
	let answering = $state<Petition | null>(null);
	const w = $state({ text: '', link: '' });
	const titles = { petition: 'Write to the Senate', agenda: 'An agenda', report: 'A report', pause: 'Pause the game’s writes?' };
	async function write() {
		const what = writing!;
		writing = null;
		const { text, link } = w;
		if (what === 'petition') await app.sign({ do: 'petition', text, link }, 'The Senate has your letter');
		else if (what === 'pause') await app.sign({ do: 'pause', text }, 'Your word for a pause is in');
		else await app.sign({ do: 'publish', choice: what, text, link }, 'Published');
		w.text = w.link = '';
	}
	async function answer() {
		const id = answering!.id;
		answering = null;
		await app.sign({ do: 'answer_petition', id, text: w.text }, 'Answered');
		w.text = '';
	}
	let recalling = $state<{ action: 'recall_senator' | 'censure'; who?: string; seat?: number; title: string } | null>(null);
	let leaving = $state(false);

	const mayStand = $derived(Boolean(me && look?.member));
	const speaker = (by: string, s: Senate) => {
		const name = nameOf(by, s);
		return by === me ? 'You' : name.startsWith('dukat1') ? name : name[0].toUpperCase() + name.slice(1);
	};
</script>

{#snippet person(c: Candidate, e: Election, s: Senate)}
	<li>
		<div class="between"><h4>{c.name}</h4><span class="quiet small">{c.stood_down ? 'stood down' : e.state === 'nominations' ? `${c.endorsements} of ${c.needed} members back them` : ''}</span></div>
		<p>{c.statement}</p>
		{#if c.link}<p class="quiet small" style="user-select:text">{c.link}</p>{/if}
		<p class="quiet small">{short(c.addr)}{c.addr === me ? ' · you' : ''}</p>
		{#if me && e.state === 'nominations' && !c.stood_down}
			<div class="acts">
				{#if c.addr === me}<button onclick={() => app.sign({ do: 'stand_down', id: e.id }, 'You stood down')}>Stand down</button>
				{:else if c.backed}<span class="quiet">You back them</span>
				{:else if look?.votes}<button class="go" onclick={() => app.sign({ do: 'endorse_candidate', id: e.id, to: c.addr }, `You back ${c.name}`)}>Back {c.name}</button>{/if}
			</div>
		{/if}
	</li>
{/snippet}

{#snippet vote(e: Election, s: Senate)}
	{const names = $derived(e.seats.filter((n) => running(e, n).length > 0))}
	{const bare = $derived(e.seats.length - names.length)}
	<li class="block proposal">
		<p class="quiet small">Election {e.id} · {e.takes_seat ? terms(e.term) : 'the rest of ' + terms(e.term)}</p>
		<h3>{OCCASIONS[e.occasion] ?? 'An election'}</h3>
		<Stages road={election(e, app.now)} />
		{#if e.sealed[0]}
			<p class="quiet">{plural(e.sealed[0], 'ballot', 'ballots')} came in{e.state === 'voting' && e.vote === 1 ? ' so far' : `, ${count(e.opened[0])} opened`}.{#if e.sealed[1]} In the runoff {count(e.sealed[1])} came in, {count(e.opened[1])} opened.{/if}</p>
		{/if}
		{#each e.lots.filter((l) => !l.drawn) as l (l.stage)}
			<p>Two or more have the same number of votes. A public number that nobody knows beforehand breaks the tie{l.round_at > app.now ? `, in ${until(l.round_at, app.now)}` : ''}.</p>
			{#if me && l.round_at <= app.now}<div class="acts"><button class="go" onclick={() => app.sign({ do: 'draw_election', id: e.id, stage: l.stage }, 'The tie is broken')}>Break the tie</button></div>{/if}
		{/each}
		{#if me}
			<div class="acts">
				{#if e.state === 'nominations' && !own(e) && mayStand}<button class="go" onclick={() => ((f.seat = e.seats.includes(picked) ? picked : e.seats[0]), (standing = e))}>Stand for a seat</button>{/if}
				{#if e.state === 'voting' && e.may && e.seats.some((n) => onPaper(e, n).length)}<button class="go" onclick={() => (paper = { e, open: false })}>{e.handed ? 'Hand in another ballot' : 'Fill in your ballot'}</button>{/if}
				{#if e.state === 'opening' && e.handed && !e.shown}<button class="go" onclick={() => openBallot(e)}>Open my ballot</button>{/if}
				{#if e.state === 'ready'}<button class="go" onclick={() => app.sign({ do: 'count', id: e.id }, 'Counted')}>Count it</button>{/if}
			</div>
			{#if e.state === 'voting' && !e.may}<p class="quiet">Your vote counts in votes that open after you have been a member long enough.</p>
			{:else if e.handed && e.state === 'voting'}<p class="quiet">Your sealed ballot is in. Come back once the vote is closed and open it.</p>
			{:else if e.state === 'opening' && e.shown}<p class="quiet">Your ballot is open and counts.</p>
			{:else if e.state === 'opening' && !e.handed}<p class="quiet">You handed in no ballot in this vote.</p>{/if}
		{/if}
		{#each names as n (n)}
			{const r = $derived(e.results.find((x) => x.seat === n))}
			{const all = $derived(running(e, n))}
			<details open={names.length < 4 || e.state === 'nominations'}>
				<summary>Seat {n}: {s.seats[n - 1].name} · {plural(all.length, 'candidate', 'candidates')}{r?.state === 'won' ? ` · ${all.find((c) => c.number === r.won)?.name ?? ''} won` : r?.state === 'empty' && e.state !== 'nominations' && e.state !== 'voting' ? ' · nobody won' : ''}</summary>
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
		{#if bare && e.state !== 'soon' && e.state !== 'counted'}<p class="quiet">{names.length ? `${plural(bare, 'other seat has', 'other seats have')} no candidate.` : 'Nobody stands yet.'} A seat without a winner stays empty until the next election.</p>{/if}
	</li>
{/snippet}

<div class="head">
	<h1>Senate</h1>
	{#if senate}<Views label="Ways to look at the Senate" now={view} pick={(v) => (view = v)} all={[{ is: 'seats', name: 'The 27 seats' }, { is: 'elections', name: 'Elections' }, { is: 'desk', name: 'Its work' }]} />{/if}
	<p>Twenty-seven members, one for each field of life. The Senate advises, answers and may pause the game in danger. It never decides for the Assembly.</p>
</div>

{#if !look}<NoChain />{:else if !senate}
	<p class="block quiet">This chain began before there was a Senate. A new practice chain has one from its first block.</p>
{:else}
	{#if senate.pause.paused}<p class="note" style="margin-bottom:14px">The game’s writes are paused for {until(senate.pause.until, app.now)} more{senate.pause.ratified ? ', by the Assembly' : ''}. {senate.pause.reason} Votes and payments go on.</p>{/if}

	{#if view === 'seats'}
		<div class="chamber">
			<div class="block">
				<p class="quiet">{senate.founding ? `The Founder steers until ${time(senate.term_ends)}. Then the first Senate sits down.` : `${senate.seated} of 27 seats are taken. This is ${terms(senate.term)}, until ${time(senate.term_ends)}.`}</p>
				<div class="benches" role="group" aria-label="The seats">
					{#each senate.seats as x (x.seat)}
						<button class={x.holder ? (x.holder.addr === me ? 'mine' : 'held') : live.some((e) => (e.state === 'counted' ? winner(e, x.seat) : e.seats.includes(x.seat) && running(e, x.seat).length)) ? 'run' : ''} aria-pressed={picked === x.seat} aria-label="Seat {x.seat}, {x.name}, {x.holder ? x.holder.name : 'empty'}" title={x.name} onclick={() => (picked = x.seat)}>{x.seat}</button>
					{/each}
				</div>
				<p class="legend small"><span><i class="held"></i>taken</span>{#if live.some((e) => e.state === 'counted')}<span><i class="run"></i>elected</span>{:else}<span><i class="run"></i>has candidates</span>{/if}<span><i></i>empty</span>{#if senate.seat}<span><i class="mine"></i>yours</span>{/if}</p>
			</div>
			{#if seat}
				<div class="block seat" aria-live="polite">
					<p class="quiet small">Seat {seat.seat}</p>
					<h2>{seat.name}</h2>
					{#if seat.holder}
						<p><b>{seat.holder.name}</b>{seat.holder.addr === me ? ', that is you' : ''}</p>
						<p class="quiet small">{short(seat.holder.addr)} · since {time(seat.holder.from)}</p>
					{:else}<p class="quiet">Nobody sits here{senate.founding ? ' yet' : ''}.</p>{/if}
					{#each up as e (e.id)}
						{#if e.state === 'counted'}<p>{winner(e, seat.seat) ? `${winner(e, seat.seat)?.name} won this seat.` : 'Nobody won this seat.'}</p>
						{:else}<p>{running(e, seat.seat).length ? running(e, seat.seat).map((c) => c.name).join(', ') + (running(e, seat.seat).length === 1 ? ' stands for it.' : ' stand for it.') : 'Nobody stands for it yet.'}</p>{/if}
						<p class="quiet">{election(e, app.now).says}</p>
					{/each}
					<div class="acts">
						{#if me && nominating && !own(nominating) && mayStand}<button class="go" onclick={() => ((f.seat = picked), (standing = nominating))}>Stand for this seat</button>{/if}
						{#if up.length}<button onclick={() => (view = 'elections')}>See the election</button>{/if}
						{#if me && seat.holder && seat.holder.addr !== me && (look.votes || look.founder)}<button onclick={() => (recalling = { action: 'recall_senator', who: seat.holder!.addr, seat: seat.seat, title: `Recall the senator of seat ${seat.seat}` })}>Propose a recall</button>{/if}
						{#if seat.holder && seat.holder.addr === me}<button onclick={() => (leaving = true)}>Give up my seat</button>{/if}
					</div>
				</div>
			{/if}
		</div>
	{:else if view === 'elections'}
		<ul class="list">{#each live as e (e.id)}{@render vote(e, senate)}{:else}<li class="block quiet">There is no election now.{senate.founding ? ' The first one comes before the founding term ends.' : ''}</li>{/each}</ul>
		{#if past.length}<details style="margin-top:20px"><summary>Elections before ({past.length})</summary><ul class="list">{#each past as e (e.id)}{@render vote(e, senate)}{/each}</ul></details>{/if}
	{:else}
		{#if senate.steers}
			<div class="block row">
				<div><h3>{look.founder && senate.founding ? 'You speak in the Senate’s place' : 'You speak for your seat'}</h3><p class="quiet">Your opinion on a proposal goes on the proposal itself, under Assembly.</p></div>
				<div class="acts"><button onclick={() => (writing = 'agenda')}>Publish an agenda</button><button onclick={() => (writing = 'report')}>Publish a report</button></div>
			</div>
		{/if}
		<section>
			<div class="between"><h2>Letters to the Senate</h2>{#if me && look.member}<button class="go" onclick={() => (writing = 'petition')}>Write to the Senate</button>{/if}</div>
			<ul class="list">
				{#each senate.petitions as p (p.id)}
					<li class="block proposal">
						<p class="quiet small">Letter {p.id} · {speaker(p.by, senate)} · {time(p.at)}</p>
						<p>{p.text}</p>
						{#if p.link}<p class="quiet small" style="user-select:text">{p.link}</p>{/if}
						{#if p.answer}<p class="does">{speaker(p.answer.by, senate)} answered: {p.answer.text}</p>
						{:else}<p class="quiet">{p.due > app.now ? `The Senate has ${until(p.due, app.now)} to answer.` : 'The time for an answer is over. Everyone can see that none came.'}</p>{/if}
						{#if senate.steers && !p.answer}<div class="acts"><button class="go" onclick={() => (answering = p)}>Answer it</button></div>{/if}
					</li>
				{:else}<li class="block quiet">Nobody has written yet. Every letter gets an answer in public.</li>{/each}
			</ul>
		</section>
		<section>
			<h2>Agendas and reports</h2>
			<ul class="list">
				{#each senate.papers as p (p.id)}
					<li class="block proposal"><p class="quiet small">{p.paper === 'agenda' ? 'Agenda' : 'Report'} · {speaker(p.by, senate)} · {time(p.at)}</p><p>{p.text}</p>{#if p.link}<p class="quiet small" style="user-select:text">{p.link}</p>{/if}</li>
				{:else}<li class="block quiet">Nothing is published yet.</li>{/each}
			</ul>
		</section>
		<section>
			<h2>In danger</h2>
			<div class="block row">
				<div>
					<h3>{senate.pause.paused ? 'The game’s writes are paused' : 'The brake'}</h3>
					<p class="quiet">{senate.founding ? 'The Founder' : `${plural(senate.pause.needed, 'senator', 'senators')} together`} can stop new worlds, growth and matches for up to seven days. Votes, payments and staking always go on. Only the Assembly makes it longer.</p>
					{#if senate.pause.asked.length}<p>{plural(senate.pause.asked.length, 'senator asks', 'senators ask')} for a pause: {senate.pause.asked_reason}</p>{/if}
				</div>
				{#if senate.steers}
					<div class="acts">
						{#if senate.pause.paused}<button class="go" onclick={() => app.sign({ do: 'lift' }, 'Your word is in')}>End the pause</button>
						{:else}<button class="cancel" disabled={senate.pause.next_from > app.now} title={senate.pause.next_from > app.now ? 'There was a pause not long ago' : undefined} onclick={() => (writing = 'pause')}>Pause the game</button>{/if}
					</div>
				{/if}
			</div>
			{#if me && !senate.founding && senate.seated > 0 && look.votes}<p style="margin-top:14px"><button class="raised" onclick={() => (recalling = { action: 'censure', title: 'Send the whole Senate home' })}>Propose to send the whole Senate home</button></p>{/if}
		</section>
	{/if}
{/if}

{#if standing && senate}
	<Form title="Stand for a seat" go="Go on" act={stand} onclose={() => (standing = null)}>
		<p class="quiet">Other members have to back you before you are on the paper. A senator cannot run a validator or receive a grant. What you write here stays on the chain.</p>
		<label>Which seat?<select bind:value={f.seat}>{#each standing.seats as n (n)}<option value={n}>{n}: {senate.seats[n - 1].name}</option>{/each}</select></label>
		<label>The name people know you by<small>It can be a pen name. Everyone can read it for ever</small><input bind:value={f.name} required maxlength="60" autocomplete="off" /></label>
		<label>What do you stand for?<textarea bind:value={f.statement} required maxlength="2000"></textarea></label>
		<label>A link to more<small>You can leave this empty</small><input bind:value={f.link} autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	</Form>
{/if}
{#if paper}<Ballot e={paper.e} open={paper.open} onclose={() => (paper = null)} />{/if}
{#if writing}
	<Form title={titles[writing]} go="Go on" act={write} onclose={() => (writing = null)}>
		<p class="quiet">{writing === 'petition' ? 'You can have one letter waiting at a time. Everyone can read it, so write nothing private.' : writing === 'pause' ? (senate?.founding ? 'New worlds, growth and matches stop for seven days, or until you end the pause.' : `It begins once ${senate?.pause.needed} senators ask for it.`) : 'Everyone can read it, and it stays on the chain.'}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{writing === 'pause' ? 'What is the danger?' : writing === 'petition' ? 'What do you ask?' : 'What does it say?'}<textarea bind:value={w.text} required maxlength={writing === 'pause' ? 500 : writing === 'petition' ? 2000 : 4000} autofocus></textarea></label>
		{#if writing !== 'pause'}<label>A link to more<small>You can leave this empty</small><input bind:value={w.link} autocomplete="off" spellcheck="false" autocapitalize="none" /></label>{/if}
	</Form>
{/if}
{#if answering}
	<Form title="Answer letter {answering.id}" go="Go on" act={answer} onclose={() => (answering = null)}>
		<p class="does">{answering.text}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<label>The answer<textarea bind:value={w.text} required maxlength="2000" autofocus></textarea></label>
	</Form>
{/if}
{#if leaving}
	<Form title="Give up your seat?" go="Go on" danger onclose={() => (leaving = false)} act={async () => { leaving = false; await app.sign({ do: 'resign' }, 'Your seat is free'); }}>
		<p>Your seat becomes empty at once. If enough of the term is left, a new election fills it.</p>
	</Form>
{/if}
{#if recalling}<Propose {...recalling} onclose={() => (recalling = null)} />{/if}
