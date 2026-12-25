<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { addresses, nodeLogs, practiceMake, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { crowd } from '#lib/crowd.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { heard, t, units } from '#lib/tongue.ts';
	import { forVersion, versionFrom } from '#lib/version.ts';
	import { count, day, moment, nice, nothing, until } from '#lib/words.ts';
	import Cockpit from '#lib/ui/Cockpit.svelte';
	import Phone from '#lib/ui/Phone.svelte';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import Jobs from '#lib/ui/Jobs.svelte';
	import HowValidator from '#lib/ui/HowValidator.svelte';
	import Rich from '#lib/ui/Rich.svelte';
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
	const views = $derived<{ is: View; name: string }[]>(node?.chain ? [{ is: 'cockpit', name: t('Cockpit') }, { is: 'details', name: t('Details') }, { is: 'learn', name: t('How it works') }] : [{ is: 'details', name: t('Begin or join') }, { is: 'learn', name: t('How it works') }]);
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

	let open = $state<'' | 'begin' | 'join' | 'validator' | 'stop' | 'aside' | 'remove' | 'renew' | 'key' | 'propose' | 'keep'>('');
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
	const company = $derived(app.purses.wallets.filter((w) => w.name !== me?.name));
	let along = $state<string[]>([]);
	let ten = $state(false);
	async function begin() {
		const made = ten ? await practiceMake() : [];
		close();
		await run(t('Beginning your chain. The first block takes about half a minute.'), t('Your chain runs.'), { do: 'prepare' }, { do: 'install', name, address: me!.address, members: company.filter((w) => along.includes(w.name)).map((w) => w.address).concat(made) }, { do: 'start' });
		if (made.length && app.node?.running) await crowd.look(true);
	}

	// ---------- somebody else's chain ----------
	async function join() {
		close();
		await run(t('Making the signing key and the card.'), t('The card is ready.'), { do: 'prepare' }, { do: 'card', name, wallet: me!.address, address: address || ips[0] });
	}
	const cardText = $derived(node?.card ? JSON.stringify(node.card, null, 2) : '');
	let badFile = $state('');
	async function accept(e: Event & { currentTarget: HTMLInputElement }) {
		badFile = '';
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!file) return;
		if (file.size > 32 << 20) return void (badFile = t('This file is too big for an invitation.'));
		await run(t('Joining the chain. The node now fetches every block there is.'), t('This computer belongs to the chain.'), { do: 'accept', invitation: await file.text() }, { do: 'start' });
	}
	async function become() {
		close();
		await app.sign({ do: 'create_validator', signer: node!.card!.signer, name: node!.card!.name, keeps, amount: amount || bond }, t('Your validator is in'), () => t('It signs blocks from the next one but one.'));
	}

	// ---------- another signing key ----------
	async function newKey() {
		close();
		if (!(await run(t('Making the next key.'), '', { do: 'next_key' })) || !app.node?.nextCard) return;
		await app.sign({ do: 'new_key', signer: app.node.nextCard.signer }, t('The chain knows the new key'), () => t('In two blocks it no longer counts the old one. Then press “Sign with the new key”.'));
	}
	/** The chain counts the new key, and this node still holds the old one. */
	const swap = $derived(Boolean(node?.nextCard && app.network?.signers.includes(node.nextCard.signer)));

	// ---------- a new version of the chain ----------
	const next = $derived(node?.next);
	/** The proposal that asks the members about the version in this app. */
	const asking = $derived(
		app.look?.proposals.find((p) => !['rejected', 'stopped'].includes(p.state) && !p.wait?.done && p.actions.some((a) => (a as { upgrade?: { program: string } }).upgrade?.program === node?.offer?.program))
	);
	/** A block takes about five seconds. */
	const wait = $derived(next && node ? until((next.height - node.height) * 5, 0) : '');
	let why = $state('');
	async function propose() {
		close();
		const offer = node!.offer!;
		await app.sign({ do: 'propose', proposal: forVersion(offer, `Version ${offer.name} of the chain`, why) }, t('Proposed'), () => t('The members decide about it under “Assembly”.'));
	}

	let logs = $state('');
	async function readLogs() {
		try {
			logs = (await nodeLogs()) || t('Nothing was written.');
		} catch (e) {
			logs = whyNot(e);
		}
	}
	const backUp = async () => {
		await run(t('Writing the backup. The node stands still for a moment.'), t('The backup is written.'), { do: 'backup' });
		await play.readBackups();
	};
	const others = $derived((app.network?.seats.filter((s) => s.power > 0).length ?? 1) - 1);
	const standing = $derived(
		next?.waits ? t('It waits for a new version') : !node?.running ? t('It stands still') : !node.answers ? t('It is starting') : node.catchingUp ? t('It is catching up') : seat?.jailed ? t('It runs, and signs nothing') : node.power > 0 ? t('It runs, and signs blocks') : t('It runs, and follows the chain')
	);
</script>

<div class="head"><h1>{t('My validator')}</h1>
	<p>{node?.chain ? t('The node on this computer. It runs in the background, also when this app is closed, and starts when you log in.') : t('A validator is a computer that signs the blocks of the chain. Yours can begin a chain of its own or join one of somebody you know.')}</p>
</div>
<div style="margin-bottom:16px"><Views label={t('View')} all={views} now={view} pick={look} /></div>
<Work />
{#if work.now || work.wrong || work.done}<div style="height:14px"></div>{/if}

{#if view === 'learn'}
	<div class="list"><HowValidator /></div>
{:else if !me}
	<p class="block">{t('A validator belongs to a wallet.')} <a href="/" style="color:var(--hue);font-weight:800">{t('Make one first')}</a>.</p>
{:else if !node?.chain}
	{#if node?.card}
		<div class="block">
			<h2>{t('Joining a chain')}</h2>
			<ol class="steps" style="margin-top:16px">
				<li class="done"><div><h3>{t('Your card')}</h3><p class="quiet">{t('It names this computer and holds nothing secret. Send it to the person whose chain you join.')}</p>
					<pre class="log" style="justify-self:stretch">{cardText}</pre><Copy text={cardText} label={t('Copy the card')} /></div></li>
				<li class="now"><div><h3>{t('Their invitation')}</h3><p class="quiet">{t('They paste your card under “Network”, and the app writes a file for you. Pick it here.')}</p>
					<label>{t('The invitation')}<input type="file" accept=".json,application/json" disabled={busy} onchange={accept} /></label>
					{#if badFile}<p class="wrong" role="alert">{badFile}</p>{/if}</div></li>
				<li><div><h3>{t('A licence')}</h3><p class="quiet">{t('Their Assembly votes about it. You then stake {0} DUKT and sign blocks too.', nice(bond))}</p></div></li>
			</ol>
			<div class="acts" style="margin-top:18px"><button onclick={() => (open = 'aside')} disabled={busy}>{t('Do not join')}</button></div>
		</div>
	{:else}
		<div class="cols">
			<div class="block"><h2>{t('Begin a chain')}</h2><p class="quiet" style="margin:8px 0 16px">{t('You are its first validator and its Founder. You can let other computers in later.')}</p><button class="go" disabled={busy} onclick={() => { name = 'My laptop'; open = 'begin'; }}>{t('Begin one')}</button></div>
			<div class="block"><h2>{t('Join a chain')}</h2><p class="quiet" style="margin:8px 0 16px">{t('Somebody in your own network runs one, and this computer becomes a second validator of it.')}</p><button disabled={busy || !ips.length} onclick={() => { name = 'My laptop'; address = ips[0]; open = 'join'; }}>{t('Join one')}</button>
				{#if !ips.length}<p class="quiet small" style="margin-top:10px">{t('This computer has no address in a private network now.')}</p>{/if}</div>
		</div>
		{#if node && (node.freeGb ?? 99) < 20}<p class="note" style="margin-top:14px">{t('Only {0} GB are free on this computer. A chain wants 20.', node.freeGb ?? 0)}</p>{/if}
	{/if}
{:else}
	{#if next?.waits}
		<div class="block" style="margin-bottom:14px">
			<h2>{t('Your chain waits for version {0}', next.name)}</h2>
			<p class="quiet" style="margin:8px 0 14px">{t('Its members decided so, and it stopped for that at block {0}. Coins, stake, votes and worlds stay as they are.', next.height)} {next.here ? t('This app brings the new program. A backup is written first, and if the new one cannot begin, the old one comes back.') : t('This app does not bring that program. Install the newest version of the app, then come back here.')}</p>
			{#if next.here}<button class="go" disabled={busy} onclick={() => run(t('Writing a backup and starting the new version. This takes a minute or two.'), t('The chain goes on with its new version.'), { do: 'upgrade' })}>{t('Go on with it')}</button>{/if}
		</div>
	{:else if next}
		<div class="block" style="margin-bottom:14px">
			<h2>{t('Version {0} is coming', next.name)}</h2>
			<p class="quiet" style="margin-top:8px">{t('The members decided so. At block {0}, in about {1}, the chain stops and waits for it.', next.height, wait)} {next.here ? t('This app brings it. Come back then and press one button.') : t('This app does not bring it yet. Install the newest version of the app before then.')}</p>
		</div>
	{:else if node.offer}
		<div class="block" style="margin-bottom:14px">
			<h2>{t('There is a newer version for your chain')}</h2>
			<p class="quiet" style="margin:8px 0 14px">{t('This app brings version {0}. The same chain can go on with it, and everything on it stays. The members decide that by a vote.', node.offer.name)}</p>
			{#if asking}<a href="/assembly" style="color:var(--hue);font-weight:800">{t('Proposal {0} asks them now', asking.id)}</a>
			{:else if app.look?.votes}<button class="go" disabled={busy} onclick={() => { why = ''; open = 'propose'; }}>{t('Propose it')}</button>
			{:else}<p class="quiet small">{t('Any member can propose it. This wallet is none, or its vote does not count yet.')}</p>{/if}
		</div>
	{/if}
	{#if waiting && node.answers}
		<div class="block" style="margin-bottom:14px">
			<h2>{t('You have a licence')}</h2>
			<p class="quiet" style="margin:8px 0 14px">{t('The Assembly lets you run a validator until {0}.', day(waiting.until))} {node.catchingUp ? t('Wait until this node has every block.') : t('You stake {0} DUKT of your own, and this computer signs blocks from then on.', nice(bond))}</p>
			<button class="go" disabled={busy || node.catchingUp} onclick={() => { amount = bond; sure = false; open = 'validator'; }}>{t('Begin my validator')}</button>
		</div>
	{/if}
	{#if seat?.jailed}
		<div class="block" style="margin-bottom:14px"><h2>{t('It is out')}</h2><p style="margin:8px 0 14px">{t('This validator is {0}.', heard(seat.jailed))}</p>
			{#if seat.account === me.address}<button class="go" disabled={busy} onclick={() => app.sign({ do: 'return' }, t('It is back at work'))}>{t('Return to work')}</button>{/if}</div>
	{/if}
	{#if swap}
		<div class="block" style="margin-bottom:14px"><h2>{t('The new key is ready')}</h2><p class="quiet" style="margin:8px 0 14px">{node.power > 0 ? t('The chain still counts the old key. This takes two blocks.') : t('The chain counts the new key now. The node stops for a moment and signs with it from then on.')}</p>
			<button class="go" disabled={busy || node.power > 0} onclick={() => run(t('Changing the key.'), t('It signs with the new key now.'), { do: 'swap_key' })}>{t('Sign with the new key')}</button></div>
	{/if}
	{#if elsewhere && !swap}
		<p class="note" style="margin-bottom:14px">{t('Your validator “{0}” signs with another key than this computer has. Never start it on two computers: signing twice costs 5% and the licence.', elsewhere.name)}</p>
	{/if}

	<div class="block">
		<div class="row"><div><h2>{node.card?.name ?? t('This node')}</h2><p>{standing}</p></div>
			<div class="acts">
				{#if next?.waits}<!-- the box above has the button -->
				{:else if !node.program}<button class="go" disabled={busy} onclick={() => run(t('Putting the program back.'), t('The program is back.'), { do: 'prepare' })}>{t('Put the program back')}</button>
				{:else if node.running}
					<button disabled={busy} onclick={backUp}>{t('Back up')}</button>
					<button class="cancel" disabled={busy} onclick={() => (open = 'stop')}>{t('Stop')}</button>
				{:else}<button class="go" disabled={busy} onclick={() => run(t('Starting. The first new blocks take a moment.'), t('It runs.'), { do: 'start' })}>{t('Start')}</button>{/if}
			</div>
		</div>
		{#if view === 'details'}<dl class="facts" style="margin-top:18px">
			<div><dt>{t('Chain')}</dt><dd>{node.chainId}</dd></div>
			{#if node.answers}<div><dt>{t('Newest block')}</dt><dd>{count(node.height)}{node.blockTime ? ', ' + t('{0} ago', until(app.now, Date.parse(node.blockTime) / 1000)) : ''}</dd></div>{/if}
			{#if seat}
				<div><dt>{t('Weight')}</dt><dd>{t('{0} DUKT count for each block', seat.power)}</dd></div>
				<div><dt>{t('Missed')}</dt><dd>{seat.missed ? t('{0} of the last {1}', seat.missed, seat.window) : t('None of the last {0} blocks', seat.window)}</dd></div>
				<div><dt>{t('Licence')}</dt><dd>{seat.revoked ? t('Taken back') : t('Until {0}', day(seat.until))}</dd></div>
			{/if}
			{#if node.shared}<div><dt>{t('Others')}</dt><dd>{node.openAt ? t('Reach it at {0}', node.openAt) : t('Cannot reach it')}, {t('{0|computer is|computers are} connected', node.connected ?? 0)}</dd></div>{/if}
			{#if node.running}<div><dt>{t('Memory')}</dt><dd>{t('{0} MB of {1}', node.memoryMb ?? 0, 2048)}</dd></div>{/if}
			<div><dt>{t('Free disk')}</dt><dd>{units(node.freeGb + ' GB')}{(node.freeGb ?? 99) < 20 ? '. ' + t('That is little: stop the node until there is more') : ''}</dd></div>
		</dl>{/if}
	</div>
	{#if view === 'cockpit'}<div class="cockpit"><Cockpit /></div>{#if node.answers}{#if seat && seat.account === me.address}<Jobs />{/if}<Phone />{/if}{/if}
	{#if others > 0 && others < 3 && node.power > 0}
		<p class="quiet small" style="margin-top:10px">{t('This chain has {0} validators. New blocks need more than two thirds of the stake, so it can stand still while one of them is away. From four equal ones on, one may be missing.', others + 1)}</p>
	{/if}

	{#if view === 'details'}
	<section>
		<h2>{t('Backups')}</h2>
		<p class="quiet">{t('A backup holds the whole chain and the key that signs blocks. Keep it private, and never run it on a second computer.')}</p>
		<ul class="list" style="margin-top:12px">
			{#each backups as b (b.file)}
				<li class="row"><div><p><b>{moment(b.made)}</b> <span class="quiet">· {units(b.mb + ' MB')}</span></p><p class="quiet small">{b.file}</p></div>
					<button class="raised" disabled={busy || node.running || node.shared} title={node.shared ? t('Other computers know the later blocks, so an old key would sign twice') : node.running ? t('Stop the node first') : undefined} onclick={() => (restoring = b.file)}>{t('Put back')}</button></li>
			{:else}<li class="quiet">{t('There is none yet.')}</li>{/each}
		</ul>
	</section>

	<details style="margin-top:28px" ontoggle={(e) => e.currentTarget.open && readLogs()}>
		<summary>{t('What the node wrote')}</summary>
		<pre class="log">{logs || t('Reading…')}</pre>
		<div class="acts" style="margin-top:10px"><button class="raised" onclick={readLogs}>{t('Read again')}</button><Copy text={logs} label={t('Copy it')} /></div>
	</details>
	<details style="margin-top:8px">
		<summary>{t('More')}</summary>
		<ul class="list">
			<li class="block row"><div><h3>{t('Change the signing key')}</h3><p class="quiet">{t('If somebody else may have seen it. Your wallet, your stake and your licence stay.')}</p></div><button disabled={busy || !seat || seat.account !== me.address || swap} onclick={() => (open = 'key')}>{t('Change it')}</button></li>
			{#if next?.waits}<li class="block row"><div><h3>{t('Go on without the new version')}</h3><p class="quiet">{t('Only if version {0} is broken. The chain then keeps the program it has.', next.name)}</p></div><button disabled={busy} onclick={() => { sure = false; open = 'keep'; }}>{t('Refuse it')}</button></li>{/if}
			<li class="block row"><div><h3>{t('End this chain and begin a new one')}</h3><p class="quiet">{node.offer || next ? t('The new version does not need this: your chain can go on with it, and everything stays. A new chain starts every balance, stake and world anew.') : node.newer ? t('Your chain runs well as it is and does not need this. It has another program than the one in this app, and that is fine. A new chain starts every balance, stake and world anew.') : t('Your chain has the same program that this app brings, so there is nothing to gain.')}</p></div>{#if node.newer}<button disabled={busy} onclick={() => { typed = ''; open = 'renew'; }}>{t('See what is lost')}</button>{/if}</li>
			<li class="block row"><div><h3>{t('Put this chain away')}</h3><p class="quiet">{t('To begin or join another. Nothing is deleted, but its key never signs again.')}</p></div><button disabled={busy} onclick={() => { sure = false; open = 'aside'; }}>{t('Put it away')}</button></li>
			<li class="block row"><div><h3>{t('Take the node off this computer')}</h3><p class="quiet">{t('The service and its program go. The chain, its key and the backups stay in their folder.')}</p></div><button disabled={busy} onclick={() => (open = 'remove')}>{t('Take it off')}</button></li>
		</ul>
	</details>
	{/if}
{/if}

{#if open === 'begin'}
	<Form title={t('Begin a chain')} go={t('Begin')} act={begin} onclose={close}>
		<label>{t('Your validator’s name')}<small>{t('Everybody on the chain sees it')}</small><input bind:value={name} required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*" autocomplete="off" /></label>
		<p class="quiet">{t('It belongs to the wallet “{0}”, which becomes the Founder and gets the first test coins.', me?.name ?? '')}</p>
		<p class="quiet">{t('On this practice chain your term as Founder ends 2 hours and 10 minutes after the start. Then the elected Senate sits down. The date in the Charter stays 25 April 2030.')}</p>
		{#if company.length}
			<fieldset class="ticks"><legend>{t('Your other wallets that vote too')}<small>{t('Each is a member from the first block and gets 100 test DUKT')}</small></legend>
				{#each company as w (w.name)}<label class="tick"><input type="checkbox" value={w.name} bind:group={along} /><span>{w.name}</span></label>{/each}
			</fieldset>
		{/if}
		<label class="tick"><input type="checkbox" bind:checked={ten} /><span>{t('Ten practice members')}<small>{t('Made-up members who vote with you, stand for the Senate and sit on juries. They are a program, not people')}</small></span></label>
	</Form>
{:else if open === 'join'}
	<Form title={t('Join a chain')} go={t('Make the card')} act={join} onclose={close}>
		<label>{t('Your validator’s name')}<small>{t('Everybody on the chain sees it')}</small><input bind:value={name} required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*" autocomplete="off" /></label>
		<label>{t('This computer’s address')}<small>{t('In the network that you share with the other computer')}</small><select bind:value={address}>{#each ips as ip (ip)}<option>{ip}</option>{/each}</select></label>
		<p class="quiet">{t('Both computers have to be in one private network, such as the same home or a Tailscale network. The chain is never opened to the internet.')}</p>
	</Form>
{:else if open === 'validator'}
	<Form title={t('Begin my validator')} go={t('Go on')} act={become} onclose={close} disabled={!sure}>
		<label>{t('How many DUKT of your own')}<small>{t('At least {0}. You have {1}, and the fee needs a little', nice(bond), nice(app.look?.balance))}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
		<label>{t('What it keeps of the pay')}<small>{t('In percent, from 0 to 10. The rest goes to everybody who stakes with you')}</small><input bind:value={keeps} required inputmode="decimal" autocomplete="off" /></label>
		<label class="tick"><input type="checkbox" bind:checked={sure} /><span>{t('This key runs on this computer only. Signing two different blocks costs 5% and the licence, for good.')}</span></label>
	</Form>
{:else if open === 'stop'}
	<Form title={t('Stop the node?')} go={t('Stop it')} danger act={async () => { close(); await run(t('Stopping.'), t('It stands still. Your coins are safe.'), { do: 'stop' }); }} onclose={close}>
		<p>{others > 0 ? t('The other validators notice that yours is away. After a while the chain takes it out, with a small part of the stake.') : t('You are the only validator, so the whole chain stands still until you start it again.')}</p>
	</Form>
{:else if open === 'aside'}
	<Form title={node?.chain ? t('Put this chain away?') : t('Not join?')} go={t('Put it away')} danger disabled={Boolean(node?.chain) && !sure} act={async () => { close(); await run(t('Putting it away.'), t('It is put away.'), { do: 'aside' }); }} onclose={close}>
		{#if node?.chain}
			<p>{t('The coins, votes and worlds of {0} can no longer be used here. The folder stays, and nothing in it is deleted.', node.chainId ?? '')}</p>
			{#if !nothing(app.look?.staked)}<p class="note">{t('You have {0} DUKT staked on it.', nice(app.look?.staked))}</p>{/if}
			<label class="tick"><input type="checkbox" bind:checked={sure} /><span>{t('I know that this validator never signs again.')}</span></label>
		{:else}<p>{t('The card and its key are put away. You can make a new card at any time.')}</p>{/if}
	</Form>
{:else if open === 'remove'}
	<Form title={t('Take the node off?')} go={t('Take it off')} danger act={async () => { close(); await run(t('Taking it off.'), t('The service and the program are gone. The chain and its key are still in their folder.'), { do: 'remove' }); }} onclose={close}>
		<p>{t('The node stops and no longer starts by itself. “Put the program back” brings it back later.')}</p>
	</Form>
{:else if open === 'renew'}
	<Form title={t('End this chain?')} go={t('End it and begin anew')} danger disabled={typed.trim() !== node?.chainId} act={async () => { const chain = node!.chainId!; close(); await run(t('Beginning again. The old chain is read and put away.'), t('The new chain runs.'), { do: 'renew', chain }, { do: 'start' }); }} onclose={close}>
		<p class="wrong">{t('You cannot take this back. Your chain does not need it.')}</p>
		<p><b>{t('What is lost')}</b></p>
		<ul class="plain">
			<li>{#if app.look?.balance && !nothing(app.look.balance)}<Rich text={t('Every balance of every wallet, **{0} DUKT** in “{1}”. The new chain hands out new test coins.', nice(app.look.balance), me?.name ?? '')} />{:else}{t('Every balance of every wallet. The new chain hands out new test coins.')}{/if}</li>
			<li>{#if !nothing(app.look?.staked)}<Rich text={t('Every stake, **{0} DUKT** of yours, and the rewards you have not collected.', nice(app.look?.staked))} />{:else}{t('Every stake, and the rewards you have not collected.')}{/if}</li>
			<li>{#if mine}<Rich text={t('Every world of the Game of Life, **{0} of them yours**, with all it has grown, carried and earned.', mine)} />{:else}{t('Every world of the Game of Life, with all it has grown, carried and earned.')}{/if}</li>
			<li>{t('Every proposal and vote. The old chain’s key never signs again.')}</li>
		</ul>
		<p>{t('Only the members and the licences come along. If anything fails, the old chain comes back.')}</p>
		{#if node?.shared}<p class="note">{t('Other computers have this chain too. Each of them needs a new invitation afterwards.')}</p>{/if}
		<label>{t('Type the name of your chain to go on')}<small>{node?.chainId}</small><input bind:value={typed} autocomplete="off" autocapitalize="none" spellcheck="false" /></label>
	</Form>
{:else if open === 'propose' && node?.offer}
	<Form title={t('Propose version {0}?', node.offer.name)} go={t('Go on')} act={propose} onclose={close}>
		<p>{t('The members vote on exactly this program, by its fingerprint. When they agree, the chain stops at a block that it names, and every validator starts the new version there.')}</p>
		{#if app.look}<p>{t('It needs two votes, with two thirds each time. At the earliest it begins: {0}.', moment(versionFrom(app.look, app.now)))}</p>{/if}
		<label>{t('What and why')}<textarea bind:value={why} required maxlength="2000"></textarea></label>
		<p class="note">{t('Afterwards a new computer cannot join this chain yet. If another one is to become a validator, let it in first.')}</p>
		<p class="quiet small" style="overflow-wrap:anywhere">{t('Fingerprint (SHA-256)')}: {node.offer.program}</p>
	</Form>
{:else if open === 'keep'}
	<Form title={t('Refuse the new version?')} go={t('Refuse it')} danger disabled={!sure} act={async () => { close(); await run(t('Going on without the new version.'), t('The chain goes on with the program it had.'), { do: 'keep_version' }); }} onclose={close}>
		<p>{t('The members decided for version {0}, and this sets their decision aside. Do it only if the new version does not work.', next?.name ?? '')}</p>
		{#if node?.shared}<p class="note">{t('Every computer of this chain has to do the same, or the chain does not go on.')}</p>{/if}
		<label class="tick"><input type="checkbox" bind:checked={sure} /><span>{t('I have tried the new version, and it does not work.')}</span></label>
	</Form>
{:else if open === 'key'}
	<Form title={t('Change the signing key?')} go={t('Go on')} act={newKey} onclose={close}>
		<p>{t('This computer makes a new key, and your wallet tells the chain about it. This costs 1 DUKT, which is burned, and the key cannot change again for 21 days.')}</p>
		<p class="quiet">{t('Two blocks later you press one more button here, and the node signs with it.')}</p>
	</Form>
{/if}
{#if restoring}
	<Form title={t('Put this backup back?')} go={t('Put it back')} danger act={async () => { const file = restoring; restoring = ''; await run(t('Putting the backup back.'), t('The backup is in place. You can start it.'), { do: 'restore', file }); }} onclose={() => (restoring = '')}>
		<p>{t('Everything that happened after it is gone from this chain. The chain as it is now is put away, not deleted, and its key never signs again.')}</p>
		<p class="quiet small">{restoring}</p>
	</Form>
{/if}
