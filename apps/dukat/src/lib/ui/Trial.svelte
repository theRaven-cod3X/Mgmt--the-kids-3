<script lang="ts">
	// What a proposal would change, tried by the node on a copy of the chain. Nothing is signed or sent.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Intent, Tried } from '#lib/types.ts';
	import { called, sides, until } from '#lib/words.ts';
	import { heard, t } from '#lib/tongue.ts';
	import Dialog from './Dialog.svelte';

	type Props = { title: string; of: { proposal: number } | { intent: Intent }; /** Told when a draft takes the longer vote. */ needs?: (kind: 'charter') => void; onclose: () => void };
	let { title, of, needs, onclose }: Props = $props();
	// svelte-ignore state_referenced_locally
	const trying = wallet<Tried>('try', of);
	// svelte-ignore state_referenced_locally
	if (needs) trying.then((it) => it.needs === 'charter' && needs('charter'), () => {});
	/** What the node compares by a name of its own. */
	const POTS: Record<string, string> = { treasury: 'The treasury', "treasury's stake": 'The treasury’s stake', "validators' reserve": 'The validators’ reserve', 'training pool': 'The pool for training work', supply: 'All dukáty there are' };
	const said = (value: string) => (value === 'nothing' ? t('nothing') : called(value, names));
	/** The people this app knows, so that a line says a name and not an address. */
	const names = $derived(new Map([...(app.network?.seats ?? []).filter((s) => s.name).map((s) => [s.account, s.name] as const), ...app.purses.wallets.map((w) => [w.address, w.name] as const)]));
</script>

<Dialog is="copies" title={t('Tried on a copy')} {onclose}>
	<p class="quiet">“{title}”</p>
	{#await trying}
		<p role="status">{t('Your node carries it out on a copy of the chain…')}</p>
	{:then it}
		{#if needs && it.needs === 'charter'}<p class="note">{heard(it.needsWhy ?? '')} {t('It needs two votes, with two thirds each time. The form is set to that now.')}</p>{/if}
		{#if it.works}
			<p role="status"><b>{t('It works.')}</b> {it.wait ? t('After the vote is won it waits {0}, and then this changes:', until(it.wait, 0)) : t('Once the vote is won, this changes at once:')}</p>
			{#if it.changes.length}
				<dl class="facts trial">
					{#each it.changes.map((c) => ({ ...sides(c), pot: POTS[c.what] })) as x, i (i)}
						<div><dt>{x.pot ? t(x.pot) : called(x.what, names)}</dt><dd>{#if x.after}<bdi dir="ltr"><span class="quiet">{said(x.before)}</span> → {said(x.after)}</bdi>{:else}{called(x.before, names)}{/if}</dd></div>
					{/each}
				</dl>
			{:else}<p class="note">{t('None of the values that are compared here: the treasury and the pools, the rules, the seats, and the people it names.')}</p>{/if}
		{:else}
			<p class="wrong" role="status"><b>{t('It does not work.')}</b> {t('The chain says: {0}', called(it.why ?? '', names))}</p>
			<p class="quiet">{t('Even after a won vote it would change nothing.')}</p>
		{/if}
		<p class="quiet small">{t('Nothing was sent, and the chain has not changed. This is true for block {0}: until the vote is over, other decisions can change the outcome.', it.height)}</p>
	{:catch e}
		<p class="wrong" role="alert">{whyNot(e)}</p>
	{/await}
	<!-- svelte-ignore a11y_autofocus -->
	<div class="acts one"><button class="go" autofocus onclick={onclose}>{t('Close')}</button></div>
</Dialog>
