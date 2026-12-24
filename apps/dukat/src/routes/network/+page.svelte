<script lang="ts">
	import { addresses, wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Card, Look } from '#lib/types.ts';
	import { count, day, nice, plural, road } from '#lib/words.ts';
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
	const chairs = $derived(signing.map((s): Chair => ({ id: s.operator, name: s.name + (s.signer === node?.card?.signer ? ' · this computer' : ''), power: s.power, awake: !asleep.includes(s.operator) })));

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
		const file = await run('Writing the invitation.', '', { do: 'let_in', card: pasted });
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
	let proposing = $state<{ guest: Guest; title: string } | null>(null);
	/** An address and a validator's address differ in their beginning and their last six letters. */
	const heart = (address: string) => address.slice(address.indexOf('1') + 1, -6);
	const seatOf = (g: Guest) => seats.find((s) => s.account === g.operator && !s.revoked);
	const openOn = (g: Guest) => app.look?.proposals.find((p) => !road(p, app.look!, app.now).over && JSON.stringify(p.actions).includes(heart(g.operator)));
</script>

<div class="head"><h1>Network</h1>
	{#if app.look}<p>{plural(signing.length, 'validator signs', 'validators sign')} the blocks. A block needs more than two thirds of the stake that counts. {signing.length < 4 ? 'With fewer than four equal validators, the chain stands still while one is away.' : ''}</p>{/if}
</div>
{#if !app.look || !app.network}<NoChain />{:else}
	<ul class="list">
		{#each seats as s (s.operator)}
			<li class="block">
				<div class="row">
					<div><h3>{s.name || 'A licence without a validator yet'}{s.signer && s.signer === node?.card?.signer ? ' · this computer' : ''}</h3>
						<p class="quiet">{s.power ? `${count(s.power)} DUKT · ${((100 * s.power) / all).toFixed(1)}% of the weight · missed ${s.missed ? count(s.missed) : 'none'} of the last ${count(s.window)} blocks` : s.jailed ? s.jailed[0].toUpperCase() + s.jailed.slice(1) : s.name ? 'Does not sign now' : s.account}</p>
						<p class="quiet small">{s.revoked ? 'Its licence was taken back.' : `Licence until ${day(s.until)}`}</p></div>
					{#if app.me && s.power && !s.jailed}<button onclick={() => (stake = s.operator)}>Stake with it</button>{/if}
				</div>
				{#if s.power}<div class="bar" style="margin-top:12px"><i style:--w="{(100 * s.power) / all}%"></i></div>{/if}
			</li>
		{/each}
	</ul>
	{#if chairs.length > 1}
		<div class="block" style="margin-top:14px">
			<h2>What if one sleeps?</h2>
			<p class="quiet" style="margin:6px 0 14px">These are the validators of your chain. Send one to sleep and see what would happen. This is only a picture, and nobody notices.</p>
			<Table {chairs} toggle={(id) => (asleep = asleep.includes(id) ? asleep.filter((a) => a !== id) : [...asleep, id])} middle={enough(chairs) ? 'Goes on' : 'Waits'} under={enough(chairs) ? 'new blocks come' : 'no new block'} />
		</div>
	{/if}

	<section>
		<h2>Let another computer in</h2>
		<p class="quiet">It has to be in the same private network as this one. The chain is never opened to the internet, and only computers you name are let in.</p>
		<div class="block" style="margin-top:14px">
			<div style="margin-bottom:14px"><Work /></div>
			<ol class="steps">
				<li class={node?.openAt ? 'done' : 'now'}><div><h3>Open this computer to your network</h3>
					{#if node?.openAt}<p class="quiet">Others reach it at <b>{node.openAt}</b>. {plural(node.letIn, 'computer is', 'computers are')} on the list, {node.connected} connected now.</p><button disabled={busy} onclick={() => (open = 'close')}>Close it again</button>
					{:else}<p class="quiet">Without this nobody can reach it.</p><button class="go" disabled={busy || !ips.length} onclick={() => (open = 'open')}>Open it</button>{#if !ips.length}<p class="quiet small">This computer has no address in a private network now.</p>{/if}{/if}</div></li>
				<li class={node?.openAt ? 'now' : ''}><div><h3>Take their card</h3><p class="quiet">On the other computer they choose “My validator”, then “Join one”. The card appears there.</p>
					<label>Their card<textarea bind:value={pasted} disabled={!node?.openAt || busy} spellcheck="false" autocomplete="off" placeholder={'{ "name": … }'}></textarea></label>
					{#if card}<p>“{card.name}”, at {card.address}</p>{:else if pasted.trim()}<p class="wrong">This is not a whole card.</p>{/if}
					<button class="go" disabled={!card || busy} onclick={letIn}>Write the invitation</button></div></li>
				<li class={guests.length ? 'now' : ''}><div><h3>Give them the invitation, and let the Assembly vote</h3>
					{#if invitation}<p>The invitation is in <b>{invitation}</b>. It holds no secret.</p><Copy text={invitation} label="Copy where it is" />{/if}
					<p class="quiet">With the invitation their computer follows the chain. Two votes make it a validator: first they become a member, then they get a licence for three years and {nice(app.network.letInAmount)} test DUKT from the treasury, which is the bond and a little for fees.</p></div></li>
			</ol>
		</div>
		{#if guests.length}
			<ul class="list" style="margin-top:14px">
				{#each guests as g (g.operator)}
					{const seat = $derived(seatOf(g))}
					{const vote = $derived(openOn(g))}
					<li class="block row">
						<div><h3>{g.name}</h3>
							<p class="quiet">{seat?.name ? 'It is a validator.' : seat ? 'It has a licence. They begin their validator under “My validator”.' : vote ? 'The Assembly decides: ' + vote.title : members[g.operator] ? 'They are a member. Next is the licence.' : 'It may follow the chain. Next they become a member.'}</p></div>
						{#if seat}<b>{seat.name ? 'Done' : 'Licensed'}</b>
						{:else if vote}<a href="/assembly" style="color:var(--hue);font-weight:800">Open the Assembly</a>
						{:else}<button class="go" disabled={!(app.look.votes || app.look.founder)} onclick={() => (proposing = { guest: g, title: members[g.operator] ? `Let ${g.name} run a validator` : `Make ${g.name} a member` })}>{members[g.operator] ? 'Propose a licence' : 'Propose them as a member'}</button>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{#if open === 'open'}
	<Form title="Open it to your network?" go="Open it" act={async () => { open = ''; await run('Opening. The node starts again for a moment.', 'Computers you let in can reach it now.', { do: 'open', address: at }); }} onclose={() => (open = '')}>
		<label>This computer’s address<select bind:value={at}>{#each ips as ip (ip)}<option>{ip}</option>{/each}</select></label>
		<p>Do this only in a network you trust, such as your home. A stranger is turned away.</p>
		<p class="note">From then on a backup of this chain cannot be put back, because other computers know the later blocks.</p>
	</Form>
{:else if open === 'close'}
	<Form title="Close it again?" go="Close it" danger act={async () => { open = ''; await run('Closing. The node starts again for a moment.', 'No other computer reaches it now.', { do: 'close' }); }} onclose={() => (open = '')}>
		<p>The other computers lose this one. {signing.length > 1 ? 'The chain then stands still or takes a validator out.' : ''} You would have to let each of them in again.</p>
	</Form>
{/if}
{#if stake}<StakeForm how="stake" at={stake} onclose={() => (stake = null)} />{/if}
{#if proposing}<Propose action="let_in" who={proposing.guest.operator} title={proposing.title} onclose={() => (proposing = null)} />{/if}
