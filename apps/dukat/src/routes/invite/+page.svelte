<script lang="ts">
	// Invitations: into somebody else's chain, or from this computer's chain to others.
	import { sentence, wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { netClose, netInvite, netJoin, netLeave, netOpen, netPhone, netRefuse, RULES, type Guest } from '#lib/net.ts';
	import type { Look } from '#lib/types.ts';
	import { t as say } from '#lib/tongue.ts';
	import { day, nice, nothing } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';

	const net = $derived(app.net);
	const guests = $derived<Guest[]>(net?.guests ?? []);
	const host = $derived(net?.way === 'host' || net?.way === 'opening');
	const guest = $derived(net?.way === 'guest' || net?.way === 'joining');

	let open = $state<'' | 'join' | 'leave' | 'host' | 'close'>('');
	const shut = () => (open = '');
	let given = $state('');
	let name = $state('');
	let client = $state('');
	let secret = $state('');
	let invitation = $state('');
	let paying = $state<Guest | null>(null);
	let amount = $state('10');
	let refusing = $state<Guest | null>(null);

	/** Who asked and has nothing yet waits for first coins. The chain knows it. */
	let has = $state<Record<string, string>>({});
	const block = $derived(app.look?.height);
	$effect(() => {
		void block;
		for (const { address } of guests)
			if (address && nothing(has[address] ?? '0')) void wallet<Look>('look', { address }).then((l) => (has[address] = l.balance ?? '0'), () => {});
	});
	const waits = (g: Guest) => Boolean(g.address && !g.refused && g.address in has && nothing(has[g.address]));
	const called = (g: Guest) => g.name || say('A new device');

	async function invite() {
		invitation = await netInvite();
	}
	async function pay() {
		const g = paying;
		paying = null;
		if (g?.address) await app.sign({ do: 'send', to: g.address, amount }, say('Sent'));
	}
	let wrong = $state('');
	let busy = $state(false);
	let noPage = $state('');
	async function phone(open: boolean) {
		noPage = '';
		busy = true;
		try {
			app.net = await netPhone(open);
		} catch (e) {
			noPage = whyNot(e);
		} finally {
			busy = false;
		}
	}
	async function now(act: () => Promise<unknown>) {
		wrong = '';
		busy = true;
		try {
			await act();
			await app.refresh();
		} catch (e) {
			wrong = whyNot(e);
		} finally {
			busy = false;
		}
	}
</script>

<div class="head"><h1>{say('Invitations')}</h1><p>{say('One chain, many devices. The way between them is private and encrypted, and nobody else can find it.')}</p></div>

{#if guest}
	<div class="block">
		<h2>{net?.way === 'guest' ? say('You are the guest of “{0}”', net.to) : say('On the way to “{0}”', net?.to ?? '')}</h2>
		<p class="quiet">{net?.way === 'guest' ? say('This app reads their chain. Your keys stay on this device.') : say('The other computer has to be switched on, with its app open. This app keeps trying.')}</p>
		{#if net?.wrong}<p class="wrong" role="status">{sentence(net.wrong)}</p>{/if}
		<div class="acts"><button onclick={() => (open = 'leave')}>{say('Leave')}</button></div>
	</div>
{:else if host}
	<div class="block">
		<h2>{say('“{0}” is open to your guests', net?.to ?? '')}</h2>
		{#if net?.way === 'opening'}<p class="quiet" role="status">{say('It opens again. This can take a minute.')}</p>{/if}
		{#if net?.wrong}<p class="wrong" role="status">{sentence(net.wrong)}</p>{/if}
		<p class="quiet">{say('Each invitation is for one device, works once and is good for a day. Guests reach your chain while this app is open, and nothing else on this computer.')}</p>
		{#if invitation}
			<label>{say('Send this to one person')}<textarea readonly value={invitation}></textarea></label>
			<p class="note">{say('Whoever has it first can use it, so send it only to them. In their app they choose “I have an invitation”.')}</p>
			<div class="acts"><Copy text={invitation} label={say('Copy the invitation')} /><button onclick={() => (invitation = '')}>{say('Done')}</button></div>
		{:else}
			{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
			<div class="acts"><button class="go" disabled={busy || net?.way !== 'host'} onclick={() => now(invite)}>{busy ? say('One moment') : say('Write an invitation')}</button><button disabled={busy} onclick={() => (open = 'close')}>{say('Close it to all guests')}</button></div>
		{/if}
	</div>
	<section>
		<h2>{say('Your guests')}</h2>
		{#if !guests.length}<p class="quiet">{say('Nobody came yet.')}</p>{/if}
		<ul class="list">
			{#each guests as g (g.device)}
				<li class="block row">
					<div><h3>{called(g)}</h3>
						<p class="quiet">{g.refused ? say('You closed the door to this device.') : waits(g) ? say('Asks you for first coins.') : g.address && g.address in has ? say('Has {0} DUKT.', nice(has[g.address])) : say('Came on {0}.', day(g.at))}</p>
						{#if g.address}<p class="quiet small"><code>{g.address}</code></p>{/if}</div>
					<div class="acts">
						{#if waits(g)}<button class="go" onclick={() => (paying = g)}>{say('Send some')}</button>{/if}
						{#if g.refused}<button disabled={busy} onclick={() => now(() => netRefuse(g.device, false))}>{say('Let in again')}</button>{:else}<button onclick={() => (refusing = g)}>{say('Close the door')}</button>{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>
	<section class="block">
		<h2>{say('Your wallet on your iPhone')}</h2>
		<p class="quiet">{say('Apple lets only organisations offer wallet apps. So your iPhone opens a page of this computer, and the app Keplr keeps the key there and signs. Only devices signed in to your Tailscale account reach the page.')}</p>
		{#if net?.page}
			<ol class="steps" style="margin:16px 0">
				<li class="now"><div><h3>{say('Get two apps')}</h3><p class="quiet">{say('Install Tailscale and Keplr on the iPhone. Sign in to Tailscale with the account of this computer, and switch it on.')}</p></div></li>
				<li class="now"><div><h3>{say('Make a new wallet in Keplr')}</h3><p class="quiet">{say('Only for practice, with its own 24 words on paper. Never use a wallet that holds real money.')}</p></div></li>
				<li class="now"><div><h3>{say('Open this address in the browser inside Keplr')}</h3><p class="address"><code dir="ltr">{net.page}</code></p><Copy text={net.page} /></div></li>
				<li class="now"><div><h3>{say('Press “Connect Keplr”')}</h3><p class="quiet">{say('Then send the new address its first coins, from your wallet here.')}</p></div></li>
			</ol>
			<p class="note">{say('Nobody has tried this on a real iPhone yet. If Keplr does not take the chain there, nothing is lost.')} {say('The page closes with this window, and keeps its address for the next time.')}</p>
			<div class="acts"><button disabled={busy} onclick={() => phone(false)}>{say('Close the page')}</button></div>
		{:else}
			<p class="quiet small">{say('It needs an https address. In Tailscale, under “DNS”, switch on “MagicDNS” and “HTTPS Certificates”. The name of this node then stands in a public list of certificates. Nobody outside can open it.')}</p>
			<div class="acts"><button disabled={busy || net?.way !== 'host'} onclick={() => phone(true)}>{busy ? say('One moment') : say('Open the page for my iPhone')}</button></div>
		{/if}
		{#if noPage}<p class="wrong" role="alert">{noPage}</p>{/if}
	</section>
{:else}
	<div class="cols">
		<div class="block"><h2>{say('You have an invitation')}</h2><p class="quiet" style="margin:8px 0 16px">{say('It takes this app to the chain of the person who sent it.')}</p><button class="go" onclick={() => (open = 'join')}>{say('Open it')}</button></div>
		<div class="block"><h2>{say('Invite others')}</h2><p class="quiet" style="margin:8px 0 16px">{net?.node === false ? say('This needs a chain of your own, on a computer with Linux for now.') : app.node?.chain ? say('Let friends use your chain from their own devices. You prepare it once, in about ten minutes.') : say('Begin a chain of your own first, under “My validator”.')}</p><button disabled={!net?.node || !app.node?.chain} onclick={() => (open = 'host')}>{say('Prepare it')}</button></div>
	</div>
{/if}

{#if open === 'join'}
	<Form title={say('Open your invitation')} go={say('Open the door')} wait={say('Building the way. Up to two minutes')} disabled={!given.trim()} onclose={shut} act={async () => { app.net = await netJoin(given); given = ''; app.look = null; await app.refresh(); }}>
		<label>{say('Paste it here')}<small>{say('It begins with dukat-invite. You got it from the person who runs the chain.')}</small><textarea bind:value={given} autocomplete="off" spellcheck="false"></textarea></label>
		{#if app.node?.chain}<p class="note">{say('From then on this app shows their chain and not yours. Your own node goes on. Leave them, and yours is back.')}</p>{/if}
	</Form>
{:else if open === 'leave'}
	<Form title={say('Leave “{0}”?', net?.to ?? '')} go={say('Leave')} danger onclose={shut} act={async () => { app.net = await netLeave(); app.look = null; await app.refresh(); }}>
		<p>{say('This app no longer reaches their chain. Your wallet and its 24 words stay as they are, and so do its coins there. To come back you need a new invitation.')}</p>
	</Form>
{:else if open === 'host'}
	<Form title={say('Prepare your network for guests')} go={say('Open it to guests')} wait={say('Checking your network. Up to two minutes')} disabled={!name.trim() || !client.trim() || !secret.trim()} onclose={shut} act={async () => { app.net = await netOpen(name, client.trim(), secret.trim()); client = secret = ''; }}>
		<p>{say('The way for guests is made by Tailscale, with an account of yours. It is free for personal use. Your guests need no account.')}</p>
		<ol class="steps">
			<li class="now"><div><h3>{say('Say what a guest may reach')}</h3><p class="quiet">{say('On login.tailscale.com, open “Access controls” and its text editor. If you never changed these rules, put this in place of all of it and save. If you did, add its tags and its last line, and make sure that no other rule begins with “*”.')}</p><Copy text={RULES} label={say('Copy the rules')} /></div></li>
			<li class="now"><div><h3>{say('Make the key that writes invitations')}</h3><p class="quiet">{say('There, in the settings, open “Trust credentials”, press “Credential” and choose “OAuth”. Give it Write for “Auth Keys” with the tag tag:dukat-owner, and Read for “Policy File”, with the other Read that Tailscale asks for beside it. No other Write.')}</p></div></li>
			<li class="now"><div><h3>{say('Bring it here')}</h3><p class="quiet">{say('It is kept on this computer only, unencrypted, in a file that just your own user can read: .dukat-net/host.json in your home folder. Never send it to anybody, and not to Claude either. To withdraw it, delete this credential at Tailscale under “Trust credentials”.')}</p>
				<label>{say('Client ID')}<input bind:value={client} autocomplete="off" spellcheck="false" /></label>
				<label>{say('Client secret')}<input type="password" bind:value={secret} autocomplete="off" /></label>
				<label>{say('What should your guests call this computer?')}<input bind:value={name} maxlength="32" autocomplete="off" /></label></div></li>
		</ol>
	</Form>
{:else if open === 'close'}
	<Form title={say('Close it to all guests?')} go={say('Close it')} danger onclose={shut} act={async () => { app.net = await netClose(); invitation = ''; }}>
		<p>{say('No guest reaches your chain any more, and each of them would need a new invitation. Their wallets and coins stay as they are.')} {say('This computer forgets the key that writes invitations. At Tailscale, under “Trust credentials”, you can delete it too.')}</p>
	</Form>
{/if}
{#if paying}
	<Form title={say('First coins for {0}', called(paying))} go={say('Show me what I sign')} onclose={() => (paying = null)} act={pay}>
		<label>{say('How many DUKT?')}<small>{say('Test coins. They are worth nothing.')}</small><input bind:value={amount} inputmode="decimal" required autocomplete="off" /></label>
		<p class="quiet small"><code>{paying.address}</code></p>
	</Form>
{:else if refusing}
	<Form title={say('Close the door to {0}?', called(refusing))} go={say('Close the door')} danger onclose={() => (refusing = null)} act={async () => { app.net = await netRefuse(refusing!.device, true); }}>
		<p>{say('This device no longer reaches your chain. You can let it in again whenever you like.')}</p>
	</Form>
{/if}

<style>
	.block>p,.block>label{margin-top:8px}.block>.acts{margin-top:16px}
	section{margin-top:26px}code{overflow-wrap:anywhere}
</style>
