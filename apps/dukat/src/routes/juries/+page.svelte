<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import type { Case } from '#lib/types.ts';
	import { answers, sitting } from '#lib/words.ts';
	import { coins, heard, t } from '#lib/tongue.ts';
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
		await app.sign({ do: 'open_case', matter }, t('The case is open'));
	}

	/** A panel studies a change to the Charter between its two votes, and may write why. */
	let advising = $state<Case | null>(null);
	let advice = $state('true');
	let note = $state('');
	async function advise() {
		const id = advising!.id;
		advising = null;
		await app.sign({ do: 'answer', id, choice: advice, text: note }, t('Your advice is in'));
		note = '';
	}

	let appealing = $state<Case | null>(null);
	const a = $state({ title: '', summary: '', verdict: 'true' });
	async function appeal() {
		const fact = appealing?.matter.fact;
		appealing = null;
		await app.sign({ do: 'propose', proposal: { kind: 'ordinary', title: a.title, summary: a.summary, action: 'set_verdict', fact, verdict: a.verdict } }, t('Proposed'));
	}
</script>

{#snippet card({ x, way }: { x: Case; way: ReturnType<typeof sitting> })}
	{const say = $derived(answers(x))}
	<li class="block proposal">
		<p class="quiet small">{t('Case {0}', x.id)}</p>
		<h3>{heard(x.question)}</h3>
		{#each x.about as line, i (i)}<p class="does">{heard(line)}</p>{/each}
		<Stages road={way} />
		{#if x.true + x.false + x.between}
			<Count of={x.seats} rows={[{ name: say.true, n: x.true, look: 'yes' }, { name: say.false, n: x.false, look: 'no' }, { name: say.contested, n: x.between, look: 'abstain' }]} />
		{/if}
		{#each x.advice ?? [] as note, i (i)}<p class="does">{note}</p>{/each}
		{#if x.mine}<p class="quiet">{t('Your answer: “{0}”. An answer is final.', say[(x.mine === 'between' ? 'contested' : x.mine) as keyof typeof say])}</p>{/if}
		{#if app.me}
			{#if x.state === 'open' && x.juror && !x.mine}
				<p>{x.matter.panel ? t('The lot drew you for this jury. An answer is final, and everyone can see it.') : x.handed ? t('Your sealed answer is in. Another one takes its place. Open it once the time to seal is over.') : t('The lot drew you for this jury. Your answer goes in sealed. Open it here once the time to seal is over. Then everyone can see it.')}</p>
			{:else if x.state === 'opening' && x.handed}<p>{t('Your answer is in and still closed. Open it, or it does not count.')}</p>{/if}
			<div class="acts">
				{#if x.state === 'lot' && x.round_at <= app.now}<button class="go" onclick={() => app.sign({ do: 'draw', id: x.id }, t('The jury is drawn'))}>{t('Draw the jury')}</button>{/if}
				{#if x.state === 'open' && x.juror && !x.mine && x.matter.panel}<button class="go" onclick={() => ((advice = 'true'), (advising = x))}>{t('Give your advice')}</button>
				{:else if x.state === 'open' && x.juror && !x.mine}
					<button onclick={() => app.sign({ do: 'seal_answer', id: x.id, choice: 'true' }, t('Your sealed answer is in'))}>{say.true}</button>
					<button onclick={() => app.sign({ do: 'seal_answer', id: x.id, choice: 'false' }, t('Your sealed answer is in'))}>{say.false}</button>
					<button onclick={() => app.sign({ do: 'seal_answer', id: x.id, choice: 'between' }, t('Your sealed answer is in'))}>{say.contested}</button>
				{/if}
				{#if x.state === 'opening' && x.handed}<button class="go" onclick={() => app.sign({ do: 'open_answer', id: x.id }, t('Your answer is open'), () => t('It counts now.'))}>{t('Open my answer')}</button>{/if}
				{#if x.state === 'ready'}<button class="go" onclick={() => app.sign({ do: 'close_case', id: x.id }, t('The case is closed'))}>{t('Close the case')}</button>{/if}
				{#if x.state === 'decided' && x.matter.fact && (look?.votes || look?.founder)}<button onclick={() => (appealing = x)}>{t('Appeal to the Assembly')}</button>{/if}
			</div>
		{/if}
	</li>
{/snippet}

<div class="head">
	<h1>{t('Juries')}</h1>
	{#if app.me && juries}<button class="go" disabled={!look?.votes} onclick={() => (bringing = true)}>{t('Bring a case')}</button>{/if}
	{#if juries}<p>{t('Up to {0} members, drawn by lot, answer one question. The lot comes from a public number that nobody knows beforehand, so drawing a jury needs the internet.', juries.seats)}{#if juries.pay && juries.pay !== '0 DUKT'}{' '}{t('A juror who answers is paid {0} for a case.', coins(juries.pay))}{/if}</p>{/if}
</div>
{#if juries?.owed}
	<div class="block row" style="margin-bottom:14px">
		<div><h3>{t('Your pay for jury duty: {0}', coins(juries.owed))}</h3>{#if juries.short}<p class="quiet">{t('The juries’ purse holds less than all jurors are owed. You get what is there, and the rest stays owed to you.')}</p>{/if}</div>
		<div class="acts"><button class="go" onclick={() => app.sign({ do: 'claim_pay' }, t('Your pay is on its way'))}>{t('Take my pay')}</button></div>
	</div>
{/if}
{#if !look}<NoChain />{:else if !juries}<p class="block quiet">{t('This chain began before there were juries.')}</p>{:else}
	<ul class="list">
		{#each open as c (c.x.id)}{@render card(c)}{:else}<li class="block quiet">{t('There is no open case.')}</li>{/each}
	</ul>
	{#if past.length}<details style="margin-top:20px"><summary>{t('Closed before ({0})', past.length)}</summary><ul class="list">{#each past as c (c.x.id)}{@render card(c)}{/each}</ul></details>{/if}
{/if}

{#if bringing && juries}
	<Form is="exam" title={t('Bring a case')} go={t('Go on')} act={bring} onclose={() => (bringing = false)}>
		<p class="quiet">{t('You can have one open case at a time, and you do not sit on its jury. To stop a proposal, use the button on it.')}</p>
		<fieldset class="pick"><legend>{t('What is it about?')}</legend>
			<label><input type="radio" name="about" value="fact" bind:group={f.about} /><span>{t('A fact about a world')}</span></label>
			<label><input type="radio" name="about" value="double" bind:group={f.about} /><span>{t('One person, several memberships')}</span></label>
		</fieldset>
		{#if f.about === 'fact'}
			<label>{t('Which world?')}<small>{t('Its ID on this chain, 64 letters and digits. “Your worlds” has a button that copies it')}</small><input bind:value={f.world} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
			<label>{t('Kind of fact')}<select bind:value={f.kind}>{#each juries.kinds as k, i (k)}<option value={i ? k : ''}>{t(k)}</option>{/each}</select></label>
			<label>{t('What is true of it?')}<input bind:value={f.value} required maxlength="80" autocomplete="off" placeholder={t('Icarus')} /></label>
		{:else}
			<label>{t('Which membership stays?')}<input bind:value={f.keep} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="dukat1…" /></label>
			<label>{t('Which ones would end?')}<small>{t('Up to ten addresses, with spaces between them. Write no reason: it would be about a person')}</small><textarea bind:value={f.extra} required autocomplete="off" spellcheck="false" placeholder="dukat1…"></textarea></label>
		{/if}
	</Form>
{/if}
{#if advising}
	<Form is="letter" title={t('Your advice')} go={t('Go on')} act={advise} onclose={() => (advising = null)}>
		<p class="quiet">{heard(advising.question)}</p>
		<fieldset class="pick three"><legend>{t('What do you advise the Assembly?')}</legend>
			{#each [['true', t('For it')], ['false', t('Against it')], ['between', t('In between')]] as [is, says] (is)}<label><input type="radio" name="advice" value={is} bind:group={advice} /><span>{says}</span></label>{/each}
		</fieldset>
		<label>{t('Why?')}<small>{t('Everyone can read it before the second vote. You can leave it empty')}</small><textarea bind:value={note} maxlength="500"></textarea></label>
	</Form>
{/if}
{#if appealing}
	<Form is="roads" title={t('Appeal')} go={t('Go on')} act={appeal} onclose={() => (appealing = null)}>
		<p class="quiet">{t('{0}: {1}. The jury’s verdict stays in the record, and the Assembly’s goes on top.', appealing.matter.fact?.kind ?? '', appealing.matter.fact?.value ?? '')}</p>
		<label>{t('Title')}<input bind:value={a.title} required maxlength="140" autocomplete="off" /></label>
		<label>{t('What and why')}<textarea bind:value={a.summary} maxlength="2000"></textarea></label>
		<label>{t('What should stand?')}<select bind:value={a.verdict}><option value="true">{t('It is true')}</option><option value="false">{t('It is false')}</option><option value="between">{t('In between')}</option></select></label>
	</Form>
{/if}
