<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import type { Case } from '#lib/types.ts';
	import { answers, sitting } from '#lib/words.ts';
	import Count from '#lib/ui/Count.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Stages from '#lib/ui/Stages.svelte';

	const look = $derived(app.look);
	const juries = $derived(look?.juries);
	const cards = $derived((juries?.cases ?? []).map((x) => ({ x, way: sitting(x, app.now) })));
	const open = $derived(cards.filter((c) => !c.way.over));
	const past = $derived(cards.filter((c) => c.way.over));

	let bringing = $state(false);
	const f = $state({ about: 'fact', world: '', kind: '', value: '', keep: '', extra: '' });
	async function bring() {
		bringing = false;
		const matter =
			f.about === 'fact' ? { fact: { world: f.world, kind: f.kind || (juries?.kinds[0] ?? ''), value: f.value } } : { double: { keep: f.keep, extra: f.extra.split(/[\s,]+/).filter(Boolean) } };
		await app.sign({ do: 'open_case', matter }, 'The case is open');
	}

	/** A panel studies a change to the Charter between its two votes, and may write why. */
	let advising = $state<Case | null>(null);
	let advice = $state('true');
	let note = $state('');
	async function advise() {
		const id = advising!.id;
		advising = null;
		await app.sign({ do: 'answer', id, choice: advice, text: note }, 'Your advice is in');
		note = '';
	}

	let appealing = $state<Case | null>(null);
	const a = $state({ title: '', summary: '', verdict: 'true' });
	async function appeal() {
		const fact = appealing?.matter.fact;
		appealing = null;
		await app.sign({ do: 'propose', proposal: { kind: 'ordinary', title: a.title, summary: a.summary, action: 'set_verdict', fact, verdict: a.verdict } }, 'Proposed');
	}
</script>

{#snippet card({ x, way }: { x: Case; way: ReturnType<typeof sitting> })}
	{const say = $derived(answers(x))}
	<li class="block proposal">
		<p class="quiet small">Case {x.id}</p>
		<h3>{x.question}</h3>
		{#each x.about as line, i (i)}<p class="does">{line}</p>{/each}
		<Stages road={way} />
		{#if x.true + x.false + x.between}
			<Count of={x.seats} rows={[{ name: say.true, n: x.true, look: 'yes' }, { name: say.false, n: x.false, look: 'no' }, { name: say.contested, n: x.between, look: 'abstain' }]} />
		{/if}
		{#each x.advice ?? [] as note, i (i)}<p class="does">{note}</p>{/each}
		{#if x.mine}<p class="quiet">You answered “{say[(x.mine === 'between' ? 'contested' : x.mine) as keyof typeof say].toLowerCase()}”. An answer is final.</p>{/if}
		{#if app.me}
			{#if x.state === 'open' && x.juror && !x.mine}<p>The lot drew you for this jury. An answer is final, and everyone can see it.</p>{/if}
			<div class="acts">
				{#if x.state === 'lot' && x.round_at <= app.now}<button class="go" onclick={() => app.sign({ do: 'draw', id: x.id }, 'The jury is drawn')}>Draw the jury</button>{/if}
				{#if x.state === 'open' && x.juror && !x.mine && x.matter.panel}<button class="go" onclick={() => ((advice = 'true'), (advising = x))}>Give your advice</button>
				{:else if x.state === 'open' && x.juror && !x.mine}
					<button onclick={() => app.sign({ do: 'answer', id: x.id, choice: 'true' }, 'You answered')}>{say.true}</button>
					<button onclick={() => app.sign({ do: 'answer', id: x.id, choice: 'false' }, 'You answered')}>{say.false}</button>
					<button onclick={() => app.sign({ do: 'answer', id: x.id, choice: 'between' }, 'You answered')}>{say.contested}</button>
				{/if}
				{#if x.state === 'ready'}<button class="go" onclick={() => app.sign({ do: 'close_case', id: x.id }, 'The case is closed')}>Close the case</button>{/if}
				{#if x.state === 'decided' && x.matter.fact && (look?.votes || look?.founder)}<button onclick={() => (appealing = x)}>Appeal to the Assembly</button>{/if}
			</div>
		{/if}
	</li>
{/snippet}

<div class="head">
	<h1>Juries</h1>
	{#if app.me && juries}<button class="go" disabled={!look?.votes} onclick={() => (bringing = true)}>Bring a case</button>{/if}
	{#if juries}<p>Up to {juries.seats} members, drawn by lot, answer one question. The lot comes from a public number that nobody knows beforehand, so drawing a jury needs the internet.</p>{/if}
</div>
{#if !look}<NoChain />{:else if !juries}<p class="block quiet">This chain began before there were juries.</p>{:else}
	<ul class="list">
		{#each open as c (c.x.id)}{@render card(c)}{:else}<li class="block quiet">There is no open case.</li>{/each}
	</ul>
	{#if past.length}<details style="margin-top:20px"><summary>Closed before ({past.length})</summary><ul class="list">{#each past as c (c.x.id)}{@render card(c)}{/each}</ul></details>{/if}
{/if}

{#if bringing && juries}
	<Form title="Bring a case" go="Go on" act={bring} onclose={() => (bringing = false)}>
		<p class="quiet">You can have one open case at a time, and you do not sit on its jury. To stop a proposal, use the button on it.</p>
		<fieldset class="pick"><legend>What is it about?</legend>
			<label><input type="radio" name="about" value="fact" bind:group={f.about} /><span>A fact about a world</span></label>
			<label><input type="radio" name="about" value="double" bind:group={f.about} /><span>One person, several memberships</span></label>
		</fieldset>
		{#if f.about === 'fact'}
			<label>Which world?<small>Its ID on this chain, 64 letters and digits. “Worlds” has a button that copies it</small><input bind:value={f.world} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
			<label>Kind of fact<select bind:value={f.kind}>{#each juries.kinds as k, i (k)}<option value={i ? k : ''}>{k}</option>{/each}</select></label>
			<label>What is true of it?<input bind:value={f.value} required maxlength="80" autocomplete="off" placeholder="Icarus" /></label>
		{:else}
			<label>Which membership stays?<input bind:value={f.keep} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="dukat1…" /></label>
			<label>Which ones would end?<small>Up to ten addresses, with spaces between them. Write no reason: it would be about a person</small><textarea bind:value={f.extra} required autocomplete="off" spellcheck="false" placeholder="dukat1…"></textarea></label>
		{/if}
	</Form>
{/if}
{#if advising}
	<Form title="Your advice" go="Go on" act={advise} onclose={() => (advising = null)}>
		<p class="quiet">{advising.question}</p>
		<fieldset class="pick three"><legend>What do you advise the Assembly?</legend>
			{#each [['true', 'For it'], ['false', 'Against it'], ['between', 'In between']] as [is, says] (is)}<label><input type="radio" name="advice" value={is} bind:group={advice} /><span>{says}</span></label>{/each}
		</fieldset>
		<label>Why?<small>Everyone can read it before the second vote. You can leave it empty</small><textarea bind:value={note} maxlength="500"></textarea></label>
	</Form>
{/if}
{#if appealing}
	<Form title="Appeal" go="Go on" act={appeal} onclose={() => (appealing = null)}>
		<p class="quiet">{appealing.matter.fact?.kind}: {appealing.matter.fact?.value}. The jury’s verdict stays in the record, and the Assembly’s goes on top.</p>
		<label>Title<input bind:value={a.title} required maxlength="140" autocomplete="off" /></label>
		<label>What and why<textarea bind:value={a.summary} maxlength="2000"></textarea></label>
		<label>What should stand?<select bind:value={a.verdict}><option value="true">It is true</option><option value="false">It is false</option><option value="between">In between</option></select></label>
	</Form>
{/if}
