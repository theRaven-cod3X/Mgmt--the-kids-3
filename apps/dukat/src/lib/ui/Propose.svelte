<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import type { Drafted } from '#lib/types.ts';
	import { nice, written } from '#lib/words.ts';
	import { t } from '#lib/tongue.ts';
	import Form from './Form.svelte';
	import Trial from './Trial.svelte';

	type Props = { action?: string; who?: string; title?: string; seat?: number; onclose: () => void };
	let { action = '', who = '', title = '', seat = 1, onclose }: Props = $props();
	// svelte-ignore state_referenced_locally
	const f = $state({ title, summary: '', link: '', action, who, amount: '', kind: 'ordinary', seat, days: 10, text: '' });
	let grants = $state([{ to: '', amount: '', purpose: '' }]);
	const can = [
		{ is: '', says: 'Nothing by itself' },
		{ is: 'pay', says: 'The treasury pays' },
		{ is: 'add_member', says: 'Someone joins' },
		{ is: 'let_in', says: 'Someone runs a validator' },
		{ is: 'stake_treasury', says: 'The treasury stakes' }
	];
	/** What a chain with a Senate can also do. */
	const more = $derived(
		app.look?.senate
			? [
					{ is: 'programme', says: 'Grants for one field' },
					{ is: 'give_honour', says: 'An honour for a translation' },
					{ is: 'recall_senator', says: 'A senator loses the seat' },
					{ is: 'recall_validator', says: 'A validator loses the licence' },
					{ is: 'censure', says: 'The whole Senate goes home' },
					{ is: 'ratify_pause', says: 'A longer pause, or its end' },
					{ is: 'exactly', says: 'A rule changes' }
				]
			: []
	);
	const recall = $derived(['recall_senator', 'recall_validator', 'censure'].includes(f.action));
	const seats = $derived(app.look?.senate?.seats ?? []);
	const sitting = $derived(seats.filter((x) => x.holder));
	const named = $derived(['pay', 'add_member', 'let_in', 'give_honour', 'recall_validator'].includes(f.action));
	const paid = $derived(['pay', 'stake_treasury'].includes(f.action));

	const letInAmount = $derived(app.network?.letInAmount ?? '1001');
	const amount = $derived(f.action === 'let_in' ? letInAmount : paid ? f.amount : '');

	function drafted(): Drafted {
		const holder = sitting.find((x) => x.seat === f.seat)?.holder?.addr;
		const extra = {
			recall_senator: { seat: f.seat, who: holder ?? f.who },
			programme: { seat: f.seat, grants: $state.snapshot(grants) },
			ratify_pause: { days: Number(f.days) },
			give_honour: { text: f.text },
			exactly: { text: f.text }
		}[f.action];
		return { kind: recall ? 'recall' : f.kind, title: f.title, summary: f.summary, link: f.link, action: f.action, who: named ? f.who : '', amount, ...extra };
	}
	async function act() {
		onclose();
		await app.sign({ do: 'propose', proposal: drafted() }, t('Proposed'));
	}
	let trying = $state<Drafted | null>(null);
	function tryIt(e: MouseEvent & { currentTarget: HTMLButtonElement }) {
		if (e.currentTarget.form?.reportValidity()) trying = drafted();
	}
</script>

<Form is="propose" title={t('A proposal')} go={t('Go on')} {act} {onclose}>
	{#if app.look?.senate?.steers && app.look.civic?.games.some((g) => g.on)}<p class="note">{t('The Games of Life are on. Until they end, whoever speaks for the Senate opens no new proposal.')}</p>{/if}
	<p class="quiet">{app.look?.founder ? t('As the Founder you put it straight before the Assembly.') : t('Other members first have to support it. Then the talk and the vote begin.')}</p>
	<!-- svelte-ignore a11y_autofocus -->
	<label>{t('Title')}<input bind:value={f.title} required maxlength="140" autocomplete="off" autofocus /></label>
	<label>{t('What and why')}<textarea bind:value={f.summary} maxlength="2000"></textarea></label>
	<fieldset class="pick"><legend>{t('What happens if it passes?')}</legend>
		{#each [...can, ...more] as c (c.is)}<label><input type="radio" name="action" value={c.is} bind:group={f.action} /><span>{t(c.says)}</span></label>{/each}
	</fieldset>
	{#if f.action === 'let_in'}<p class="quiet">{t('This takes two decisions, because only a member can get a licence. The first one makes them a member. Then propose the same again: they get a licence for three years, and the treasury sends them {0} DUKT, which is the bond and one for fees.', nice(letInAmount))}</p>{/if}
	{#if recall}<p class="quiet">{t('A recall is voted in secret: ballots go in sealed, and everyone opens their own once the vote is closed.')}</p>{/if}
	{#if f.action === 'recall_senator'}<label>{t('Which senator?')}<select bind:value={f.seat}>{#each sitting as x (x.seat)}<option value={x.seat}>{x.seat}: {x.holder?.name}, {x.name}</option>{/each}</select></label>{/if}
	{#if f.action === 'programme'}
		<label>{t('Which field?')}<select bind:value={f.seat}>{#each seats as x (x.seat)}<option value={x.seat}>{x.seat}: {x.name}</option>{/each}</select></label>
		<p class="quiet">{t('All 27 fields share a small part of the treasury each year, and one grant takes at most a quarter of its field’s part. Never to a senator, nor to the Founder while they steer.')}</p>
		{#each grants as g, i (i)}
			<fieldset class="paper"><legend>{t('Grant {0}', i + 1)}</legend>
				<label>{t('To whom?')}<input bind:value={g.to} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="dukat1…" /></label>
				<label>{t('How many DUKT')}<input bind:value={g.amount} required inputmode="decimal" autocomplete="off" /></label>
				<label>{t('What will be made?')}<input bind:value={g.purpose} required maxlength="200" autocomplete="off" /></label>
			</fieldset>
		{/each}
		<div class="row"><button type="button" onclick={() => grants.push({ to: '', amount: '', purpose: '' })}>{t('One more grant')}</button>{#if grants.length > 1}<button type="button" onclick={() => grants.pop()}>{t('One less')}</button>{/if}</div>
	{/if}
	{#if f.action === 'ratify_pause'}<label>{t('For how many days?')}<small>{t('Up to 30. With 0 the pause ends')}</small><input type="number" min="0" max="30" bind:value={f.days} required /></label>{/if}
	{#if f.action === 'give_honour'}<label>{t('Which translation?')}<input bind:value={f.text} required maxlength="100" autocomplete="off" placeholder={t('The game in Polish')} /></label>{/if}
	{#if f.action === 'exactly'}<label>{t('The change, as the contracts read it')}<small>{t('For example after how many days a new member’s vote counts. The chain refuses what the Charter does not allow')}</small><textarea bind:value={f.text} required spellcheck="false" autocapitalize="none" placeholder={'{"set_maturity":{"days":40}}'}></textarea></label>{/if}
	{#if named}<label>{t('Whose address?')}<input bind:value={f.who} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="dukat1…" /></label>{/if}
	{#if paid}<label>{t('How many DUKT')}<input bind:value={f.amount} required inputmode="decimal" autocomplete="off" /></label>{/if}
	<label>{t('A link to more')}<small>{t('You can leave this empty')}</small><input bind:value={f.link} autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	{#if !recall}<label>{t('Which vote?')}<select bind:value={f.kind}><option value="ordinary">{t('Ordinary: more than half')}</option><option value="charter">{t('Change to the Charter: two thirds, twice')}</option></select><small>{t('A looser protective rule and new code need two thirds, twice. A stricter rule needs more than half')}</small></label>{/if}
	{#if f.action}<div class="row"><p class="quiet small">{t('See what it would change today. Nothing is sent.')}</p><button type="button" onclick={tryIt}>{t('Try it on a copy')}</button></div>{/if}
</Form>
{#if trying}<Trial title={trying.title} of={{ intent: written({ do: 'propose', proposal: trying }) }} needs={(kind) => (f.kind = kind)} onclose={() => (trying = null)} />{/if}
