<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { nice } from '#lib/words.ts';
	import Form from './Form.svelte';

	type Props = { action?: string; who?: string; title?: string; onclose: () => void };
	let { action = '', who = '', title = '', onclose }: Props = $props();
	// svelte-ignore state_referenced_locally
	const f = $state({ title, summary: '', link: '', action, who, amount: '', kind: 'ordinary' });
	const can = [
		{ is: '', says: 'Nothing by itself' },
		{ is: 'pay', says: 'The treasury pays' },
		{ is: 'add_member', says: 'Someone joins' },
		{ is: 'let_in', says: 'Someone runs a validator' },
		{ is: 'stake_treasury', says: 'The treasury stakes' },
		{ is: 'remove_member', says: 'A membership ends' }
	];
	const named = $derived(['pay', 'add_member', 'let_in', 'remove_member'].includes(f.action));
	const paid = $derived(['pay', 'stake_treasury'].includes(f.action));

	const letInAmount = $derived(app.network?.letInAmount ?? '1001');
	const amount = $derived(f.action === 'let_in' ? letInAmount : paid ? f.amount : '');

	async function act() {
		onclose();
		await app.sign(
			{ do: 'propose', proposal: { kind: f.kind, title: f.title, summary: f.summary, link: f.link, action: f.action, who: named ? f.who : '', amount } },
			'Proposed'
		);
	}
</script>

<Form title="A proposal" go="Go on" {act} {onclose}>
	<p class="quiet">{app.look?.founder ? 'As the Founder you put it straight before the Assembly.' : 'Other members first have to support it. Then the talk and the vote begin.'}</p>
	<!-- svelte-ignore a11y_autofocus -->
	<label>Title<input bind:value={f.title} required maxlength="140" autocomplete="off" autofocus /></label>
	<label>What and why<textarea bind:value={f.summary} maxlength="2000"></textarea></label>
	<fieldset class="pick"><legend>What happens if it passes?</legend>
		{#each can as c (c.is)}<label><input type="radio" name="action" value={c.is} bind:group={f.action} /><span>{c.says}</span></label>{/each}
	</fieldset>
	{#if f.action === 'let_in'}<p class="quiet">This takes two decisions, because only a member can get a licence. The first one makes them a member. Then propose the same again: they get a licence for three years, and the treasury sends them {nice(letInAmount)} DUKT, which is the bond and one for fees.</p>{/if}
	{#if named}<label>Whose address?<input bind:value={f.who} required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="dukat1…" /></label>{/if}
	{#if paid}<label>How many DUKT<input bind:value={f.amount} required inputmode="decimal" autocomplete="off" /></label>{/if}
	<label>A link to more<small>You can leave this empty</small><input bind:value={f.link} autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	<label>Which vote?<select bind:value={f.kind}><option value="ordinary">Ordinary: more than half</option><option value="charter">Change to the Charter: two thirds, twice</option></select></label>
</Form>
