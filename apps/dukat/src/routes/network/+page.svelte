<script lang="ts">
	import { addresses } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Card } from '#lib/types.ts';
	import { count, day, nice, plural } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Propose from '#lib/ui/Propose.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';
	import Work, { run, work } from '#lib/ui/Work.svelte';

	const node = $derived(app.node);
	const seats = $derived(app.network?.seats ?? []);
	const signing = $derived(seats.filter((s) => s.power > 0));
	const all = $derived(signing.reduce((n, s) => n + s.power, 0));
	const busy = $derived(Boolean(work.now));

	let ips = $state<string[]>([]);
	let at = $state('');
	$effect(() => void addresses().then((a) => ([ips, at] = [a, a[0] ?? '']), () => {}));

	let open = $state<'' | 'open' | 'close'>('');
	let stake = $state<string | null>(null);

	// ---------- letting a computer in ----------
	let pasted = $state('');
	let invited = $state<{ card: Card; file: string } | null>(null);
	const card = $derived.by((): Card | null => {
		try {
			const c = JSON.parse(pasted);
			return c.name && c.operator && c.signer && c.node && c.address ? c : null;
		} catch {
			return null;
		}
	});
	let proposing = $state<Card | null>(null);
	async function letIn() {
		if (!card) return;
		const given = card;
		const file = await run('Writing the invitation.', '', { do: 'let_in', card: pasted });
		if (!file) return;
		invited = { card: given, file };
		pasted = '';
	}
	const seatOf = (c: Card) => seats.find((s) => s.operator === c.operator || s.account === c.operator);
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
				<li class={invited ? 'now' : ''}><div><h3>Give them the invitation, and let the Assembly vote</h3>
					{#if invited}<p>The invitation for “{invited.card.name}” is in <b>{invited.file}</b>. It holds no secret.</p><Copy text={invited.file} label="Copy where it is" />
					{:else}<p class="quiet">With the invitation their computer follows the chain. To sign blocks it needs a licence, and the Assembly votes about that.</p>{/if}
					<button class={invited ? 'go' : ''} disabled={!invited || Boolean(seatOf(invited.card)) || !(app.look.votes || app.look.founder)} onclick={() => (proposing = invited!.card)}>Propose a licence for them</button></div></li>
			</ol>
		</div>
		<p class="quiet small" style="margin-top:10px">If the proposal passes, they get a licence for three years and {nice(app.network.letInAmount)} test DUKT from the treasury, which is their bond and a little for fees.</p>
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
{#if proposing}<Propose action="let_in" who={proposing.operator} title="Let {proposing.name} run a validator" onclose={() => (proposing = null)} />{/if}
