<script lang="ts">
	// The computers that were let in, and what each needs to become a validator.
	import { wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { guests } from '#lib/guests.svelte.ts';
	import { type Guest, heart } from '#lib/nodes.ts';
	import { t } from '#lib/tongue.ts';
	import type { Look } from '#lib/types.ts';
	import { nice, road } from '#lib/words.ts';
	import Form from './Form.svelte';
	import Propose from './Propose.svelte';

	const seats = $derived(app.network?.seats ?? []);
	const bond = $derived(app.network?.bond ?? '1000');
	let members = $state<Record<string, boolean>>({});
	const block = $derived(app.look?.height);
	$effect(() => {
		void block;
		for (const { operator } of guests.all) {
			if (!members[operator]) void wallet<Look>('look', { address: operator }).then((l) => (members[operator] = l.member), () => {});
		}
	});
	let proposing = $state<{ guest: Guest; title: string } | null>(null);
	let beginning = $state<Guest | null>(null);
	let whole = $state(false);
	const seatOf = (g: Guest) => seats.find((s) => heart(s.account) === heart(g.operator) && !s.revoked);
	/** The wallet that owns it, if it is on this computer. */
	const ownerOf = (g: Guest) => app.purses.wallets.find((w) => heart(w.address) === heart(g.operator));
	const openOn = (g: Guest) => app.look?.proposals.find((p) => !road(p, app.look!, app.now).over && JSON.stringify(p.actions).includes(heart(g.operator)));

	async function become() {
		const { signer, name } = beginning!;
		app.choose(ownerOf(beginning!)!.name);
		beginning = null;
		await app.sign({ do: 'create_validator', signer: signer!, name, keeps: '5', amount: bond }, t('Your validator is in'), () => t('It signs blocks from the next one but one.'));
	}
</script>

{#if app.look && guests.all.length}
	<ul class="list" style="margin-top:14px">
		{#each guests.all as g (g.signer ?? g.operator)}
			{const seat = $derived(seatOf(g))}
			{const vote = $derived(openOn(g))}
			<li class="block row">
				<div><h3>{g.name}</h3>
					{#if g.address}<p class="quiet small">{g.address.split(':')[0]}</p>{/if}
					<p class="quiet">{seat?.name ? t('It is a validator.') : seat ? (g.signer && ownerOf(g) ? t('It has a licence. Begin its validator once it has every block.') : t('It has a licence. They begin their validator under “My validator”.')) : vote ? t('The Assembly decides: “{0}”', vote.title) : members[g.operator] ? t('They are a member. Next is the licence.') : t('It may follow the chain. Next they become a member.')}</p></div>
				{#if seat?.name}<b>{t('Done')}</b>
				{:else if seat}{#if g.signer && ownerOf(g)}<button class="go" onclick={() => { whole = false; beginning = g; }}>{t('Begin its validator')}</button>{:else}<b>{t('Licensed')}</b>{/if}
				{:else if vote}<a href="/assembly" style="color:var(--hue);font-weight:800">{t('Open the Assembly')}</a>
				{:else}<button disabled={!(app.look.votes || app.look.founder)} onclick={() => (proposing = { guest: g, title: members[g.operator] ? t('Let {0} run a validator', g.name) : t('Make {0} a member', g.name) })}>{members[g.operator] ? t('Propose a licence') : t('Propose them as a member')}</button>{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if proposing}<Propose action="let_in" who={proposing.guest.operator} title={proposing.title} onclose={() => (proposing = null)} />{/if}
{#if beginning}
	<Form is="follow" title={t('Begin its validator')} go={t('Begin its validator')} act={become} onclose={() => (beginning = null)}>
		<p>{t('The wallet “{0}” stakes {1} DUKT of its own, and “{2}” signs blocks from then on.', ownerOf(beginning)?.name ?? '', nice(bond), beginning.name)}</p>
		<p class="note">{t('A validator that does not have every block yet misses them, and that costs stake. On the server, “dukat-laptop status” shows its newest block.')}</p>
		<label class="tick"><input type="checkbox" required bind:checked={whole} /><span>{t('It shows the same block as here, {0}', app.look?.height ?? 0)}</span></label>
	</Form>
{/if}
