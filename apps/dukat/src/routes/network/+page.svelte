<script lang="ts">
	import { addresses, wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Card, Look } from '#lib/types.ts';
	import { coins, heard, t } from '#lib/tongue.ts';
	import { count, day, nice, road } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Propose from '#lib/ui/Propose.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';
	import Table, { enough, type Chair } from '#lib/ui/Table.svelte';
	import Work, { run, work } from '#lib/ui/Work.svelte';

	const node = $derived(app.node);
	const seats = $derived(app.network?.seats ?? []);
	const signing = $derived(seats.filter((s) => s.power > 0));
	const all = $derived(signing.reduce((n, s) => n + s.power, 0));
	const busy = $derived(Boolean(work.now));

	// ---------- what if one sleeps ----------
	let asleep = $state<string[]>([]);
	const chairs = $derived(signing.map((s): Chair => ({ id: s.operator, name: s.name + (s.signer === node?.card?.signer ? ' · ' + t('this computer') : ''), power: s.power, awake: !asleep.includes(s.operator) })));

	let ips = $state<string[]>([]);
	let at = $state('');
	$effect(() => void addresses().then((a) => ([ips, at] = [a, a[0] ?? '']), () => {}));

	let open = $state<'' | 'open' | 'close'>('');
	let stake = $state<string | null>(null);

	// ---------- letting a computer in ----------
	let pasted = $state('');
	let invitation = $state('');
	const card = $derived.by((): Card | null => {
		try {
			const c = JSON.parse(pasted);
			return c.name && c.operator && c.signer && c.node && c.address ? c : null;
		} catch {
			return null;
		}
	});
	async function letIn() {
		if (!card) return;
		const { name, operator } = card;
		const file = await run(t('Writing the invitation.'), '', { do: 'let_in', card: pasted });
		if (!file) return;
		invitation = file;
		guests = [...guests.filter((g) => g.operator !== operator), { name, operator }];
		localStorage.setItem(keep, JSON.stringify(guests));
		pasted = '';
	}

	// ---------- from a guest to a validator ----------
	type Guest = { name: string; operator: string };
	const keep = $derived('dukat-guests-' + node?.chainId);
	let guests = $state<Guest[]>([]);
	$effect(() => {
		guests = JSON.parse(localStorage.getItem(keep) ?? '[]');
	});
	let members = $state<Record<string, boolean>>({});
	const block = $derived(app.look?.height);
	$effect(() => {
		void block;
		for (const { operator } of guests) {
			if (!members[operator]) void wallet<Look>('look', { address: operator }).then((l) => (members[operator] = l.member), () => {});
		}
	});
	const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
	let proposing = $state<{ guest: Guest; title: string } | null>(null);
	/** An address and a validator's address differ in their beginning and their last six letters. */
	const heart = (address: string) => address.slice(address.indexOf('1') + 1, -6);
	const seatOf = (g: Guest) => seats.find((s) => s.account === g.operator && !s.revoked);
	const openOn = (g: Guest) => app.look?.proposals.find((p) => !road(p, app.look!, app.now).over && JSON.stringify(p.actions).includes(heart(g.operator)));
</script>

<div class="head"><h1>{t('Network')}</h1>
	{#if app.look}<p>{t('{0|validator signs|validators sign} the blocks. A block needs more than two thirds of the stake that counts.', signing.length)} {signing.length < 4 ? t('With fewer than four equal validators, the chain stands still while one is away.') : ''}</p>{/if}
</div>
{#if !app.look || !app.network}<NoChain />{:else}
	<ul class="list">
		{#each seats as s (s.operator)}
			<li class="block">
				<div class="row">
					<div><h3>{s.name || t('A licence without a validator yet')}{s.signer && s.signer === node?.card?.signer ? ' · ' + t('this computer') : ''}</h3>
						<p class="quiet">{s.power ? [coins(String(s.power)), t('{0}% of the weight', nice(((100 * s.power) / all).toFixed(1))), t('missed {0} of the last {1} blocks', s.missed, s.window)].join(' · ') : s.jailed ? upper(heard(s.jailed)) : s.name ? t('Does not sign now') : s.account}</p>
						<p class="quiet small">{s.revoked ? t('Its licence was taken back.') : t('Licence until {0}', day(s.until))}</p></div>
					{#if app.me && s.power && !s.jailed}<button onclick={() => (stake = s.operator)}>{t('Stake with it')}</button>{/if}
				</div>
				{#if s.power}<div class="bar" style="margin-top:12px"><i style:--w="{(100 * s.power) / all}%"></i></div>{/if}
			</li>
		{/each}
	</ul>
	{#if chairs.length > 1}
		<div class="block" style="margin-top:14px">
			<h2>{t('What if one sleeps?')}</h2>
			<p class="quiet" style="margin:6px 0 14px">{t('These are the validators of your chain. Send one to sleep and see what would happen. This is only a picture, and nobody notices.')}</p>
			<Table {chairs} toggle={(id) => (asleep = asleep.includes(id) ? asleep.filter((a) => a !== id) : [...asleep, id])} middle={enough(chairs) ? t('Goes on') : t('Waits')} under={enough(chairs) ? t('new blocks come') : t('no new block')} />
		</div>
	{/if}

	<section>
		<h2>{t('Let another computer in')}</h2>
		<p class="quiet">{t('It has to be in the same private network as this one. The chain is never opened to the internet, and only computers you name are let in.')}</p>
		<div class="block" style="margin-top:14px">
			<div style="margin-bottom:14px"><Work /></div>
			<ol class="steps">
				<li class={node?.openAt ? 'done' : 'now'}><div><h3>{t('Open this computer to your network')}</h3>
					{#if node?.openAt}<p class="quiet">{t('Others reach it at this address:')} <b>{node.openAt}</b><br />{t('On the list: {0}. Connected now: {1}.', node.letIn, node.connected ?? 0)}</p><button disabled={busy} onclick={() => (open = 'close')}>{t('Close it again')}</button>
					{:else}<p class="quiet">{t('Without this nobody can reach it.')}</p><button class="go" disabled={busy || !ips.length} onclick={() => (open = 'open')}>{t('Open it')}</button>{#if !ips.length}<p class="quiet small">{t('This computer has no address in a private network now.')}</p>{/if}{/if}</div></li>
				<li class={node?.openAt ? 'now' : ''}><div><h3>{t('Take their card')}</h3><p class="quiet">{t('On the other computer they choose “My validator”, then “Join one”. The card appears there.')}</p>
					<label>{t('Their card')}<textarea bind:value={pasted} disabled={!node?.openAt || busy} spellcheck="false" autocomplete="off" placeholder={'{ "name": … }'}></textarea></label>
					{#if card}<p>{`“${card.name}” · ${card.address}`}</p>{:else if pasted.trim()}<p class="wrong">{t('This is not a whole card.')}</p>{/if}
					<button class="go" disabled={!card || busy} onclick={letIn}>{t('Write the invitation')}</button></div></li>
				<li class={guests.length ? 'now' : ''}><div><h3>{t('Give them the invitation, and let the Assembly vote')}</h3>
					{#if invitation}<p>{t('The invitation is written, and it holds no secret. It lies here:')} <b>{invitation}</b></p><Copy text={invitation} label={t('Copy where it is')} />{/if}
					<p class="quiet">{t('With the invitation their computer follows the chain. Two votes make it a validator: first they become a member, then they get a licence for three years and {0} test DUKT from the treasury, which is the bond and a little for fees.', nice(app.network.letInAmount))}</p></div></li>
			</ol>
		</div>
		{#if guests.length}
			<ul class="list" style="margin-top:14px">
				{#each guests as g (g.operator)}
					{const seat = $derived(seatOf(g))}
					{const vote = $derived(openOn(g))}
					<li class="block row">
						<div><h3>{g.name}</h3>
							<p class="quiet">{seat?.name ? t('It is a validator.') : seat ? t('It has a licence. They begin their validator under “My validator”.') : vote ? t('The Assembly decides: “{0}”', vote.title) : members[g.operator] ? t('They are a member. Next is the licence.') : t('It may follow the chain. Next they become a member.')}</p></div>
						{#if seat}<b>{seat.name ? t('Done') : t('Licensed')}</b>
						{:else if vote}<a href="/assembly" style="color:var(--hue);font-weight:800">{t('Open the Assembly')}</a>
						{:else}<button class="go" disabled={!(app.look.votes || app.look.founder)} onclick={() => (proposing = { guest: g, title: members[g.operator] ? t('Let {0} run a validator', g.name) : t('Make {0} a member', g.name) })}>{members[g.operator] ? t('Propose a licence') : t('Propose them as a member')}</button>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{#if open === 'open'}
	<Form title={t('Open it to your network?')} go={t('Open it')} act={async () => { open = ''; await run(t('Opening. The node starts again for a moment.'), t('Computers you let in can reach it now.'), { do: 'open', address: at }); }} onclose={() => (open = '')}>
		<label>{t('This computer’s address')}<select bind:value={at}>{#each ips as ip (ip)}<option>{ip}</option>{/each}</select></label>
		<p>{t('Do this only in a network you trust, such as your home. A stranger is turned away.')}</p>
		<p class="note">{t('From then on a backup of this chain cannot be put back, because other computers know the later blocks.')}</p>
	</Form>
{:else if open === 'close'}
	<Form title={t('Close it again?')} go={t('Close it')} danger act={async () => { open = ''; await run(t('Closing. The node starts again for a moment.'), t('No other computer reaches it now.'), { do: 'close' }); }} onclose={() => (open = '')}>
		<p>{t('The other computers lose this one, and you would have to let each of them in again.')} {signing.length > 1 ? t('The chain then stands still or takes a validator out.') : ''}</p>
	</Form>
{/if}
{#if stake}<StakeForm how="stake" at={stake} onclose={() => (stake = null)} />{/if}
{#if proposing}<Propose action="let_in" who={proposing.guest.operator} title={proposing.title} onclose={() => (proposing = null)} />{/if}
