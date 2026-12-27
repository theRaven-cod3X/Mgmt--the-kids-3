<script lang="ts">
	// Invitations: into somebody else's chain, or from this computer's chain to others.
	import { sentence, wallet, whyNot } from '#lib/api.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { netClose, netInvite, netJoin, netLeave, netOpen, netPhone, netRefuse, RULES, type Guest, type Way } from '#lib/net.ts';
	import type { Look } from '#lib/types.ts';
	import { t } from '#lib/tongue.ts';
	import { day, nice, nothing } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';

	const net = $derived(app.net);
	const guests = $derived<Guest[]>(net?.guests ?? []);
	const host = $derived(net?.way === 'host' || net?.way === 'opening');
	const guest = $derived(net?.way === 'guest' || net?.way === 'joining');

	let open = $state<'' | 'join' | 'second' | 'leave' | 'host' | 'close'>('');
	const shut = () => (open = '');
	let given = $state('');
	let name = $state('');
	let client = $state('');
	let secret = $state('');
	let invitation = $state('');
	let paying = $state<Guest | null>(null);
	let amount = $state('10');
	const doors = $derived<Way[]>(net?.doors ?? []);
	const how = (w: Way) => (w.used && w.is !== 'silent' ? t('In use') : w.is === 'open' ? t('Ready') : w.is === 'late' ? t('It is behind the others') : w.is === 'other' ? t('Its blocks differ from yours, so this app does not use it') : t('It does not answer now'));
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
	const called = (g: Guest) => g.name || t('A new device');

	async function invite() {
		invitation = await netInvite();
	}
	async function pay() {
		const g = paying;
		paying = null;
		if (g?.address) await app.sign({ do: 'send', to: g.address, amount }, t('Sent'));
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

<div class="head"><h1>{t('Invitations')}</h1><p>{t('One chain, many devices. The way between them is private and encrypted, and nobody else can find it.')}</p></div>

{#if guest}
	<div class="block">
		<h2>{net?.way === 'guest' ? t('You are the guest of “{0}”', net.to) : t('On the way to “{0}”', net?.to ?? '')}</h2>
		<p class="quiet">{net?.way === 'guest' ? t('This app reads their chain. Your keys stay on this device.') : t('The other computer has to be switched on, with its app open. This app keeps trying.')}</p>
		{#if net?.wrong}<p class="wrong" role="status">{sentence(net.wrong)}</p>{/if}
		<div class="acts"><button onclick={() => (open = 'leave')}>{t('Leave')}</button></div>
	</div>
	{#if net?.way === 'guest'}
		<section>
			<h2>{t('Your doors to this chain')}</h2>
			<p class="quiet">{t('With a second door you play on when one computer is switched off. The app changes over by itself, and compares the blocks of both.')}</p>
			{#if doors.length > 1}<ul class="list">{#each doors as w (w.at)}
				<li class="block row"><div><b>{w.name}</b><p class={w.is === 'other' ? 'wrong' : 'quiet'}>{how(w)}</p></div><button disabled={busy} aria-label={t('Give up the door “{0}”', w.name)} onclick={() => now(async () => (app.net = await netLeave(w.at)))}>{t('Give up')}</button></li>
			{/each}</ul>{/if}
			{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
			{#if doors.length < 3}<div class="acts"><button onclick={() => (open = 'second')}>{t('Add a door')}</button></div>{/if}
		</section>
	{/if}
{:else if host}
	<div class="block">
		<h2>{t('“{0}” is open to your guests', net?.to ?? '')}</h2>
		{#if net?.way === 'opening'}<p class="quiet" role="status">{t('It opens again. This can take a minute.')}</p>{/if}
		{#if net?.wrong}<p class="wrong" role="status">{sentence(net.wrong)}</p>{/if}
		<p class="quiet">{t('Each invitation is for one device, works once and is good for a day. Guests reach your chain while this app is open, and nothing else on this computer.')}</p>
		{#if invitation}
			<label>{t('Send this to one person')}<textarea readonly value={invitation}></textarea></label>
			<p class="note">{t('Whoever has it first can use it, so send it only to them. In their app they choose “I have an invitation”.')}</p>
			<div class="acts"><Copy text={invitation} label={t('Copy the invitation')} /><button onclick={() => (invitation = '')}>{t('Done')}</button></div>
		{:else}
			{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
			<div class="acts"><button class="go" disabled={busy || net?.way !== 'host'} onclick={() => now(invite)}>{busy ? t('One moment') : t('Write an invitation')}</button><button disabled={busy} onclick={() => (open = 'close')}>{t('Close it to all guests')}</button></div>
		{/if}
	</div>
	<section>
		<h2>{t('Your guests')}</h2>
		{#if !guests.length}<p class="quiet">{t('Nobody came yet.')}</p>{/if}
		<ul class="list">
			{#each guests as g (g.device)}
				<li class="block row">
					<div><h3>{called(g)}</h3>
						<p class="quiet">{g.refused ? t('You closed the door to this device.') : waits(g) ? t('Asks you for first coins.') : g.address && g.address in has ? t('Has {0} DUKT.', nice(has[g.address])) : t('Came on {0}.', day(g.at))}</p>
						{#if g.address}<p class="quiet small"><code>{g.address}</code></p>{/if}</div>
					<div class="acts">
						{#if waits(g)}<button class="go" onclick={() => (paying = g)}>{t('Send some')}</button>{/if}
						{#if g.refused}<button disabled={busy} onclick={() => now(() => netRefuse(g.device, false))}>{t('Let in again')}</button>{:else}<button onclick={() => (refusing = g)}>{t('Close the door')}</button>{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>
	<section class="block">
		<Banner is="phone" /><h2>{t('Your wallet on your iPhone')}</h2>
		<p class="quiet">{t('Apple lets only organisations offer wallet apps. So your iPhone opens a page of this computer, and the app Keplr keeps the key there and signs. Every person’s device in your Tailscale network can open the page, not only yours. Others can look, but not sign for you.')}</p>
		{#if net?.page}
			<ol class="steps" style="margin:16px 0">
				<li class="now"><div><Banner is="install" /><h3>{t('Get two apps')}</h3><p class="quiet">{t('Install Tailscale and Keplr on the iPhone. Sign in to Tailscale with the account of this computer, and switch it on.')}</p></div></li>
				<li class="now"><div><Banner is="paper" /><h3>{t('Make a new wallet in Keplr')}</h3><p class="quiet">{t('Only for practice, with its own 24 words on paper. Never use a wallet that holds real money.')}</p></div></li>
				<li class="now"><div><Banner is="meet" /><h3>{t('Open this address in the browser inside Keplr')}</h3><p class="address"><code dir="ltr">{net.page}</code></p><Copy text={net.page} /></div></li>
				<li class="now"><div><Banner is="pay" /><h3>{t('Press “Connect Keplr”')}</h3><p class="quiet">{t('Then send the new address its first coins, from your wallet here.')}</p></div></li>
			</ol>
			<p class="note">{t('Nobody has tried this on a real iPhone yet. If Keplr does not take the chain there, nothing is lost.')} {t('The page closes with this window, and keeps its address for the next time.')}</p>
			<div class="acts"><button disabled={busy} onclick={() => phone(false)}>{t('Close the page')}</button></div>
		{:else}
			<p class="quiet small">{t('It needs an https address. In Tailscale, under “DNS”, switch on “MagicDNS” and “HTTPS Certificates”. The name of this node then stands in a public list of certificates. Nobody outside can open it.')}</p>
			<div class="acts"><button disabled={busy || net?.way !== 'host'} onclick={() => phone(true)}>{busy ? t('One moment') : t('Open the page for my iPhone')}</button></div>
		{/if}
		{#if noPage}<p class="wrong" role="alert">{noPage}</p>{/if}
	</section>
{:else}
	<div class="cols">
		<div class="block"><Banner is="letter" /><h2>{t('You have an invitation')}</h2><p class="quiet" style="margin:8px 0 16px">{t('It takes this app to the chain of the person who sent it.')}</p><button class="go" onclick={() => (open = 'join')}>{t('Open it')}</button></div>
		<div class="block"><Banner is="door" /><h2>{t('Invite others')}</h2><p class="quiet" style="margin:8px 0 16px">{net?.node === false ? t('This needs a chain of your own, on a computer with Linux for now.') : app.node?.chain ? t('Let friends use your chain from their own devices. You prepare it once, in about ten minutes.') : t('Begin a chain of your own first, under “My validator”.')}</p><button disabled={!net?.node || !app.node?.chain} onclick={() => (open = 'host')}>{t('Prepare it')}</button></div>
	</div>
{/if}

{#if open === 'join'}
	<Form is="door" title={t('Open your invitation')} go={t('Open the door')} wait={t('Building the way. Up to two minutes')} disabled={!given.trim()} onclose={shut} act={async () => { app.net = await netJoin(given); given = ''; app.look = null; await app.refresh(); }}>
		<label>{t('Paste it here')}<small>{t('It begins with dukat-invite. You got it from the person who runs the chain.')}</small><textarea bind:value={given} autocomplete="off" spellcheck="false"></textarea></label>
		{#if app.node?.chain}<p class="note">{t('From then on this app shows their chain and not yours. Your own node goes on. Leave them, and yours is back.')}</p>{/if}
	</Form>
{:else if open === 'second'}
	<Form is="door" title={t('Add a door')} go={t('Open the door')} wait={t('Building the way. Up to two minutes')} disabled={!given.trim()} onclose={shut} act={async () => { app.net = await netJoin(given); given = ''; }}>
		<label>{t('Paste it here')}<small>{t('An invitation from another person who runs this chain.')}</small><textarea bind:value={given} autocomplete="off" spellcheck="false"></textarea></label>
	</Form>
{:else if open === 'leave'}
	<Form is="moves" title={t('Leave “{0}”?', net?.to ?? '')} go={t('Leave')} danger onclose={shut} act={async () => { app.net = await netLeave(); app.look = null; await app.refresh(); }}>
		<p>{t('This app no longer reaches their chain. Your wallet and its 24 words stay as they are, and so do its coins there. To come back you need a new invitation.')}</p>
	</Form>
{:else if open === 'host'}
	<Form is="door" title={t('Prepare your network for guests')} go={t('Open it to guests')} wait={t('Checking your network. Up to two minutes')} disabled={!name.trim() || !client.trim() || !secret.trim()} onclose={shut} act={async () => { app.net = await netOpen(name, client.trim(), secret.trim()); client = secret = ''; }}>
		<p>{t('The way for guests is made by Tailscale, with an account of yours. It is free for personal use. Your guests need no account.')}</p>
		<ol class="steps">
			<li class="now"><div><Banner is="door" /><h3>{t('Say what a guest may reach')}</h3><p class="quiet">{t('On login.tailscale.com, open “Access controls” and its text editor. If you never changed these rules, put this in place of all of it and save. If you did, add its tags and its last line, and make sure that no other rule begins with “*”.')}</p><Copy text={RULES} label={t('Copy the rules')} /></div></li>
			<li class="now"><div><Banner is="make" /><h3>{t('Make the key that writes invitations')}</h3><p class="quiet">{t('There, in the settings, open “Trust credentials”, press “Credential” and choose “OAuth”. Give it Write for “Auth Keys” with the tag tag:dukat-owner, and Read for “Policy File”, with the other Read that Tailscale asks for beside it. No other Write.')}</p></div></li>
			<li class="now"><div><Banner is="keys" /><h3>{t('Bring it here')}</h3><p class="quiet">{t('It is kept on this computer only, unencrypted, in a file that just your own user can read: .dukat-net/host.json in your home folder. Never send it to anybody, and not to Claude either. To withdraw it, delete this credential at Tailscale under “Trust credentials”.')}</p>
				<label>{t('Client ID')}<input bind:value={client} autocomplete="off" spellcheck="false" /></label>
				<label>{t('Client secret')}<input type="password" bind:value={secret} autocomplete="off" /></label>
				<label>{t('What should your guests call this computer?')}<input bind:value={name} maxlength="32" autocomplete="off" /></label></div></li>
		</ol>
	</Form>
{:else if open === 'close'}
	<Form is="nope" title={t('Close it to all guests?')} go={t('Close it')} danger onclose={shut} act={async () => { app.net = await netClose(); invitation = ''; }}>
		<p>{t('No guest reaches your chain any more, and each of them would need a new invitation. Their wallets and coins stay as they are.')} {t('This computer forgets the key that writes invitations. At Tailscale, under “Trust credentials”, you can delete it too.')}</p>
	</Form>
{/if}
{#if paying}
	<Form is="pay" title={t('First coins for {0}', called(paying))} go={t('Show me what I sign')} onclose={() => (paying = null)} act={pay}>
		<label>{t('How many DUKT?')}<small>{t('Test coins. They are worth nothing.')}</small><input bind:value={amount} inputmode="decimal" required autocomplete="off" /></label>
		<p class="quiet small"><code>{paying.address}</code></p>
	</Form>
{:else if refusing}
	<Form is="nope" title={t('Close the door to {0}?', called(refusing))} go={t('Close the door')} danger onclose={() => (refusing = null)} act={async () => { app.net = await netRefuse(refusing!.device, true); }}>
		<p>{t('This device no longer reaches your chain. You can let it in again whenever you like.')}</p>
	</Form>
{/if}

<style>
	.block>p,.block>label{margin-top:8px}.block>.acts{margin-top:16px}
	section{margin-top:26px}section>.list,section>.acts{margin-top:16px}code{overflow-wrap:anywhere}
</style>
