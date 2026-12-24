<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { addresses, nodeLogs, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { count, day, moment, nice, nothing, plural, until } from '#lib/words.ts';
	import Cockpit from '#lib/ui/Cockpit.svelte';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import HowValidator from '#lib/ui/HowValidator.svelte';
	import Views from '#lib/ui/Views.svelte';
	import Work, { run, work } from '#lib/ui/Work.svelte';

	const node = $derived(app.node);
	const me = $derived(app.me);
	const seat = $derived(app.here);
	const busy = $derived(Boolean(work.now));
	/** My licence, while no validator uses it. */
	const waiting = $derived(app.seat && !app.seat.name && !app.seat.revoked ? app.seat : null);
	/** The chain knows this wallet's validator by another key than this computer signs with. */
	const elsewhere = $derived(app.seat?.name && node?.answers && !seat && !app.network?.signers.includes(node.card?.signer ?? '') ? app.seat : null);
	const bond = $derived(app.network?.bond ?? '1000');

	// ---------- the ways to look at it ----------
	type View = 'cockpit' | 'details' | 'learn';
	const KEEP = 'dukat-node-view';
	const views = $derived<{ is: View; name: string }[]>(node?.chain ? [{ is: 'cockpit', name: 'Cockpit' }, { is: 'details', name: 'Details' }, { is: 'learn', name: 'How it works' }] : [{ is: 'details', name: 'Begin or join' }, { is: 'learn', name: 'How it works' }]);
	const asked = $derived(page.url.searchParams.get('view') ?? localStorage.getItem(KEEP));
	const view = $derived(views.find((v) => v.is === asked)?.is ?? views[0].is);
	function look(to: View) {
		localStorage.setItem(KEEP, to);
		void goto('/node?view=' + to, { replace: true, reset: false });
	}

	const backups = $derived(play.backups ?? []);
	let ips = $state<string[]>([]);
	$effect(() => {
		void play.readBackups();
		void addresses().then((a) => (ips = a), () => {});
	});

	let open = $state<'' | 'begin' | 'join' | 'validator' | 'stop' | 'aside' | 'remove' | 'renew' | 'key'>('');
	const close = () => (open = '');
	let restoring = $state('');
	let name = $state('');
	let address = $state('');
	let amount = $state('');
	let keeps = $state('5');
	let sure = $state(false);
	let typed = $state('');
	const mine = $derived(play.game?.worlds.filter((w) => w.owner === me?.address).length ?? 0);

	// ---------- a chain of my own ----------
	async function begin() {
		close();
		await run('Beginning your chain. The first block takes about half a minute.', 'Your chain runs.', { do: 'prepare' }, { do: 'install', name, address: me!.address }, { do: 'start' });
	}

	// ---------- somebody else's chain ----------
	async function join() {
		close();
		await run('Making the signing key and the card.', 'The card is ready.', { do: 'prepare' }, { do: 'card', name, wallet: me!.address, address: address || ips[0] });
	}
	const cardText = $derived(node?.card ? JSON.stringify(node.card, null, 2) : '');
	let badFile = $state('');
	async function accept(e: Event & { currentTarget: HTMLInputElement }) {
		badFile = '';
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!file) return;
		if (file.size > 32 << 20) return void (badFile = 'This file is too big for an invitation.');
		await run('Joining the chain. The node now fetches every block there is.', 'This computer belongs to the chain.', { do: 'accept', invitation: await file.text() }, { do: 'start' });
	}
	async function become() {
		close();
		await app.sign({ do: 'create_validator', signer: node!.card!.signer, name: node!.card!.name, keeps, amount: amount || bond }, 'Your validator is in', () => 'It signs blocks from the next one but one.');
	}

	// ---------- another signing key ----------
	async function newKey() {
		close();
		if (!(await run('Making the next key.', '', { do: 'next_key' })) || !app.node?.nextCard) return;
		await app.sign({ do: 'new_key', signer: app.node.nextCard.signer }, 'The chain knows the new key', () => 'In two blocks it no longer counts the old one. Then press “Sign with the new key”.');
	}
	/** The chain counts the new key, and this node still holds the old one. */
	const swap = $derived(Boolean(node?.nextCard && app.network?.signers.includes(node.nextCard.signer)));

	let logs = $state('');
	async function readLogs() {
		try {
			logs = (await nodeLogs()) || 'Nothing was written.';
		} catch (e) {
			logs = whyNot(e);
		}
	}
	const backUp = async () => {
		await run('Writing the backup. The node stands still for a moment.', 'The backup is written.', { do: 'backup' });
		await play.readBackups();
	};
	const others = $derived((app.network?.seats.filter((s) => s.power > 0).length ?? 1) - 1);
	const standing = $derived(
		!node?.running ? 'It stands still' : !node.answers ? 'It is starting' : node.catchingUp ? 'It is catching up' : seat?.jailed ? 'It runs, and signs nothing' : node.power > 0 ? 'It runs, and signs blocks' : 'It runs, and follows the chain'
	);
</script>

<div class="head"><h1>My validator</h1>
	<p>{node?.chain ? 'The node on this computer. It runs in the background, also when this app is closed, and starts when you log in.' : 'A validator is a computer that signs the blocks of the chain. Yours can begin a chain of its own or join one of somebody you know.'}</p>
</div>
<div style="margin-bottom:16px"><Views label="View" all={views} now={view} pick={look} /></div>
<Work />
{#if work.now || work.wrong || work.done}<div style="height:14px"></div>{/if}

{#if view === 'learn'}
	<div class="list"><HowValidator /></div>
{:else if !me}
	<p class="block">A validator belongs to a wallet. <a href="/" style="color:var(--hue);font-weight:800">Make one first</a>.</p>
{:else if !node?.chain}
	{#if node?.card}
		<div class="block">
			<h2>Joining a chain</h2>
			<ol class="steps" style="margin-top:16px">
				<li class="done"><div><h3>Your card</h3><p class="quiet">It names this computer and holds nothing secret. Send it to the person whose chain you join.</p>
					<pre class="log" style="justify-self:stretch">{cardText}</pre><Copy text={cardText} label="Copy the card" /></div></li>
				<li class="now"><div><h3>Their invitation</h3><p class="quiet">They paste your card under “Network”, and the app writes a file for you. Pick it here.</p>
					<label>The invitation<input type="file" accept=".json,application/json" disabled={busy} onchange={accept} /></label>
					{#if badFile}<p class="wrong" role="alert">{badFile}</p>{/if}</div></li>
				<li><div><h3>A licence</h3><p class="quiet">Their Assembly votes about it. You then stake {nice(bond)} DUKT and sign blocks too.</p></div></li>
			</ol>
			<div class="acts" style="margin-top:18px"><button onclick={() => (open = 'aside')} disabled={busy}>Do not join</button></div>
		</div>
	{:else}
		<div class="cols">
			<div class="block"><h2>Begin a chain</h2><p class="quiet" style="margin:8px 0 16px">You are its first validator and its Founder. You can let other computers in later.</p><button class="go" disabled={busy} onclick={() => { name = 'My laptop'; open = 'begin'; }}>Begin one</button></div>
			<div class="block"><h2>Join a chain</h2><p class="quiet" style="margin:8px 0 16px">Somebody in your own network runs one, and this computer becomes a second validator of it.</p><button disabled={busy || !ips.length} onclick={() => { name = 'My laptop'; address = ips[0]; open = 'join'; }}>Join one</button>
				{#if !ips.length}<p class="quiet small" style="margin-top:10px">This computer has no address in a private network now.</p>{/if}</div>
		</div>
		{#if node && (node.freeGb ?? 99) < 20}<p class="note" style="margin-top:14px">Only {node.freeGb} GB are free on this computer. A chain wants 20.</p>{/if}
	{/if}
{:else}
	{#if waiting && node.answers}
		<div class="block" style="margin-bottom:14px">
			<h2>You have a licence</h2>
			<p class="quiet" style="margin:8px 0 14px">The Assembly lets you run a validator until {day(waiting.until)}. {node.catchingUp ? 'Wait until this node has every block.' : `You stake ${nice(bond)} DUKT of your own, and this computer signs blocks from then on.`}</p>
			<button class="go" disabled={busy || node.catchingUp} onclick={() => { amount = bond; sure = false; open = 'validator'; }}>Begin my validator</button>
		</div>
	{/if}
	{#if seat?.jailed}
		<div class="block" style="margin-bottom:14px"><h2>It is out</h2><p style="margin:8px 0 14px">This validator is {seat.jailed}.</p>
			{#if seat.account === me.address}<button class="go" disabled={busy} onclick={() => app.sign({ do: 'return' }, 'It is back at work')}>Return to work</button>{/if}</div>
	{/if}
	{#if swap}
		<div class="block" style="margin-bottom:14px"><h2>The new key is ready</h2><p class="quiet" style="margin:8px 0 14px">{node.power > 0 ? 'The chain still counts the old key. This takes two blocks.' : 'The chain counts the new key now. The node stops for a moment and signs with it from then on.'}</p>
			<button class="go" disabled={busy || node.power > 0} onclick={() => run('Changing the key.', 'It signs with the new key now.', { do: 'swap_key' })}>Sign with the new key</button></div>
	{/if}
	{#if elsewhere && !swap}
		<p class="note" style="margin-bottom:14px">Your validator “{elsewhere.name}” signs with another key than this computer has. Never start it on two computers: signing twice costs 5% and the licence.</p>
	{/if}

	<div class="block">
		<div class="row"><div><h2>{node.card?.name ?? 'This node'}</h2><p>{standing}</p></div>
			<div class="acts">
				{#if !node.program}<button class="go" disabled={busy} onclick={() => run('Putting the program back.', 'The program is back.', { do: 'prepare' })}>Put the program back</button>
				{:else if node.running}
					<button disabled={busy} onclick={backUp}>Back up</button>
					<button class="cancel" disabled={busy} onclick={() => (open = 'stop')}>Stop</button>
				{:else}<button class="go" disabled={busy} onclick={() => run('Starting. The first new blocks take a moment.', 'It runs.', { do: 'start' })}>Start</button>{/if}
			</div>
		</div>
		{#if view === 'details'}<dl class="facts" style="margin-top:18px">
			<div><dt>Chain</dt><dd>{node.chainId}</dd></div>
			{#if node.answers}<div><dt>Newest block</dt><dd>{count(node.height)}{node.blockTime ? ', ' + until(app.now, Date.parse(node.blockTime) / 1000) + ' ago' : ''}</dd></div>{/if}
			{#if seat}
				<div><dt>Weight</dt><dd>{count(seat.power)} DUKT count for each block</dd></div>
				<div><dt>Missed</dt><dd>{seat.missed ? `${plural(seat.missed, 'block', 'blocks')} of the last ${count(seat.window)}` : `None of the last ${count(seat.window)} blocks`}</dd></div>
				<div><dt>Licence</dt><dd>{seat.revoked ? 'Taken back' : 'Until ' + day(seat.until)}</dd></div>
			{/if}
			{#if node.shared}<div><dt>Others</dt><dd>{node.openAt ? `Reach it at ${node.openAt}` : 'Cannot reach it'}, {plural(node.connected, 'computer is', 'computers are')} connected</dd></div>{/if}
			{#if node.running}<div><dt>Memory</dt><dd>{count(node.memoryMb ?? 0)} MB of 2,048</dd></div>{/if}
			<div><dt>Free disk</dt><dd>{node.freeGb} GB{(node.freeGb ?? 99) < 20 ? '. That is little: stop the node until there is more' : ''}</dd></div>
		</dl>{/if}
	</div>
	{#if view === 'cockpit'}<div class="cockpit"><Cockpit /></div>{/if}
	{#if others > 0 && others < 3 && node.power > 0}
		<p class="quiet small" style="margin-top:10px">This chain has {others + 1} validators. New blocks need more than two thirds of the stake, so it can stand still while one of them is away. From four equal ones on, one may be missing.</p>
	{/if}

	{#if view === 'details'}
	<section>
		<h2>Backups</h2>
		<p class="quiet">A backup holds the whole chain and the key that signs blocks. Keep it private, and never run it on a second computer.</p>
		<ul class="list" style="margin-top:12px">
			{#each backups as b (b.file)}
				<li class="row"><div><p><b>{moment(b.made)}</b> <span class="quiet">· {b.mb} MB</span></p><p class="quiet small">{b.file}</p></div>
					<button class="raised" disabled={busy || node.running || node.shared} title={node.shared ? 'Other computers know the later blocks, so an old key would sign twice' : node.running ? 'Stop the node first' : undefined} onclick={() => (restoring = b.file)}>Put back</button></li>
			{:else}<li class="quiet">There is none yet.</li>{/each}
		</ul>
	</section>

	<details style="margin-top:28px" ontoggle={(e) => e.currentTarget.open && readLogs()}>
		<summary>What the node wrote</summary>
		<pre class="log">{logs || 'Reading…'}</pre>
		<div class="acts" style="margin-top:10px"><button class="raised" onclick={readLogs}>Read again</button><Copy text={logs} label="Copy it" /></div>
	</details>
	<details style="margin-top:8px">
		<summary>More</summary>
		<ul class="list">
			<li class="block row"><div><h3>Change the signing key</h3><p class="quiet">If somebody else may have seen it. Your wallet, your stake and your licence stay.</p></div><button disabled={busy || !seat || seat.account !== me.address || swap} onclick={() => (open = 'key')}>Change it</button></li>
			<li class="block row"><div><h3>End this chain and begin a new one</h3><p class="quiet">{node.newer ? 'Your chain runs well as it is and does not need this. It began with another program than the one in this app, and that is fine. A new chain starts every balance, stake and world anew.' : 'Your chain began with the same program that this app brings, so there is nothing to gain.'}</p></div>{#if node.newer}<button disabled={busy} onclick={() => { typed = ''; open = 'renew'; }}>See what is lost</button>{/if}</li>
			<li class="block row"><div><h3>Put this chain away</h3><p class="quiet">To begin or join another. Nothing is deleted, but its key never signs again.</p></div><button disabled={busy} onclick={() => { sure = false; open = 'aside'; }}>Put it away</button></li>
			<li class="block row"><div><h3>Take the node off this computer</h3><p class="quiet">The service and its program go. The chain, its key and the backups stay in their folder.</p></div><button disabled={busy} onclick={() => (open = 'remove')}>Take it off</button></li>
		</ul>
	</details>
	{/if}
{/if}

{#if open === 'begin'}
	<Form title="Begin a chain" go="Begin" act={begin} onclose={close}>
		<label>Your validator’s name<small>Everybody on the chain sees it</small><input bind:value={name} required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*" autocomplete="off" /></label>
		<p class="quiet">It belongs to the wallet “{me?.name}”, which becomes the Founder and gets the first test coins.</p>
	</Form>
{:else if open === 'join'}
	<Form title="Join a chain" go="Make the card" act={join} onclose={close}>
		<label>Your validator’s name<small>Everybody on the chain sees it</small><input bind:value={name} required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*" autocomplete="off" /></label>
		<label>This computer’s address<small>In the network that you share with the other computer</small><select bind:value={address}>{#each ips as ip (ip)}<option>{ip}</option>{/each}</select></label>
		<p class="quiet">Both computers have to be in one private network, such as the same home or a Tailscale network. The chain is never opened to the internet.</p>
	</Form>
{:else if open === 'validator'}
	<Form title="Begin my validator" go="Go on" act={become} onclose={close} disabled={!sure}>
		<label>How many DUKT of your own<small>At least {nice(bond)}. You have {nice(app.look?.balance)}, and the fee needs a little</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
		<label>What it keeps of the pay<small>In percent, from 0 to 10. The rest goes to everybody who stakes with you</small><input bind:value={keeps} required inputmode="decimal" autocomplete="off" /></label>
		<label class="tick"><input type="checkbox" bind:checked={sure} /><span>This key runs on this computer only. Signing two different blocks costs 5% and the licence, for good.</span></label>
	</Form>
{:else if open === 'stop'}
	<Form title="Stop the node?" go="Stop it" danger act={async () => { close(); await run('Stopping.', 'It stands still. Your coins are safe.', { do: 'stop' }); }} onclose={close}>
		<p>{others > 0 ? 'The other validators notice that yours is away. After a while the chain takes it out, with a small part of the stake.' : 'You are the only validator, so the whole chain stands still until you start it again.'}</p>
	</Form>
{:else if open === 'aside'}
	<Form title={node?.chain ? 'Put this chain away?' : 'Not join?'} go="Put it away" danger disabled={Boolean(node?.chain) && !sure} act={async () => { close(); await run('Putting it away.', 'It is put away.', { do: 'aside' }); }} onclose={close}>
		{#if node?.chain}
			<p>The coins, votes and worlds of {node.chainId} can no longer be used here. The folder stays, and nothing in it is deleted.</p>
			{#if !nothing(app.look?.staked)}<p class="note">You have {nice(app.look?.staked)} DUKT staked on it.</p>{/if}
			<label class="tick"><input type="checkbox" bind:checked={sure} /><span>I know that this validator never signs again.</span></label>
		{:else}<p>The card and its key are put away. You can make a new card at any time.</p>{/if}
	</Form>
{:else if open === 'remove'}
	<Form title="Take the node off?" go="Take it off" danger act={async () => { close(); await run('Taking it off.', 'The service and the program are gone. The chain and its key are still in their folder.', { do: 'remove' }); }} onclose={close}>
		<p>The node stops and no longer starts by itself. “Put the program back” brings it back later.</p>
	</Form>
{:else if open === 'renew'}
	<Form title="End this chain?" go="End it and begin anew" danger disabled={typed.trim() !== node?.chainId} act={async () => { const chain = node!.chainId!; close(); await run('Beginning again. The old chain is read and put away.', 'The new chain runs.', { do: 'renew', chain }, { do: 'start' }); }} onclose={close}>
		<p class="wrong">You cannot take this back. Your chain does not need it.</p>
		<p><b>What is lost</b></p>
		<ul class="plain">
			<li>Every balance of every wallet{#if app.look?.balance && !nothing(app.look.balance)}, <b>{nice(app.look.balance)} DUKT</b> in “{me?.name}”{/if}. The new chain hands out new test coins.</li>
			<li>Every stake{#if !nothing(app.look?.staked)}, <b>{nice(app.look?.staked)} DUKT</b> of yours{/if}, and the rewards you have not collected.</li>
			<li>Every world of the Game of Life{#if mine}, <b>{mine === 1 ? 'one' : count(mine)} of them yours</b>{/if}, with all it has grown, carried and earned.</li>
			<li>Every proposal and vote. The old chain’s key never signs again.</li>
		</ul>
		<p>Only the members and the licences come along. If anything fails, the old chain comes back.</p>
		{#if node?.shared}<p class="note">Other computers have this chain too. Each of them needs a new invitation afterwards.</p>{/if}
		<label>Type the name of your chain to go on<small>{node?.chainId}</small><input bind:value={typed} autocomplete="off" autocapitalize="none" spellcheck="false" /></label>
	</Form>
{:else if open === 'key'}
	<Form title="Change the signing key?" go="Go on" act={newKey} onclose={close}>
		<p>This computer makes a new key, and your wallet tells the chain about it. This costs 1 DUKT, which is burned, and the key cannot change again for 21 days.</p>
		<p class="quiet">Two blocks later you press one more button here, and the node signs with it.</p>
	</Form>
{/if}
{#if restoring}
	<Form title="Put this backup back?" go="Put it back" danger act={async () => { const file = restoring; restoring = ''; await run('Putting the backup back.', 'The backup is in place. You can start it.', { do: 'restore', file }); }} onclose={() => (restoring = '')}>
		<p>Everything that happened after it is gone from this chain. The chain as it is now is put away, not deleted, and its key never signs again.</p>
		<p class="quiet small">{restoring}</p>
	</Form>
{/if}
