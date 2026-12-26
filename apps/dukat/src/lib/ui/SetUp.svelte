<script lang="ts">
	// One more node, step by step: a computer at home that has the app too, or a server without a screen.
	import Banner from './Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { guests } from '#lib/guests.svelte.ts';
	import { begin, cardIn, carry, doorOf, heart, isReady, isTail, isUser, make, pack, type Server } from '#lib/nodes.ts';
	import { t, units } from '#lib/tongue.ts';
	import Copy from './Copy.svelte';
	import Door from './Door.svelte';
	import Guests from './Guests.svelte';
	import NoChain from './NoChain.svelte';
	import Work, { run, work } from './Work.svelte';

	let { server = false }: { server?: boolean } = $props();
	const node = $derived(app.node);
	const door = $derived(doorOf(node?.openAt));
	const busy = $derived(Boolean(work.now));

	// ---------- the server, as its owner describes it ----------
	const KEEP = 'dukat-server';
	let is = $state<Server>({ name: 'vps-1', user: '', ip: '', wallet: '', ...JSON.parse(localStorage.getItem(KEEP) ?? '{}') });
	$effect(() => localStorage.setItem(KEEP, JSON.stringify(is)));
	/** Each validator needs a wallet of its own, so one without a licence comes first. */
	const free = $derived(app.purses.wallets.filter((w) => !app.network?.seats.some((s) => heart(s.account) === heart(w.address))));
	$effect(() => {
		if (server && app.network && !app.purses.wallets.some((w) => w.address === is.wallet)) is.wallet = (free[0] ?? app.purses.wallets[0])?.address ?? '';
	});
	const ready = $derived(isReady(is));

	// ---------- its card, and the invitation ----------
	let pasted = $state('');
	const card = $derived(cardIn(pasted));
	/** The one that was let in here last: its invitation still has to go there. */
	const mine = $derived(guests.all.filter((g) => g.file && Boolean(g.server) === server).at(-1));
	async function letIn() {
		if (!card) return;
		const { name, operator, signer, address } = card;
		const file = await run(t('Writing the invitation.'), '', { do: 'let_in', card: JSON.stringify(card) });
		if (!file) return;
		guests.add({ name, operator, signer, address, file, server });
		pasted = '';
	}
</script>

{#snippet line(where: string, text: string)}
	<div class="line"><p class="small"><b>{where}</b></p><pre class="log">{text}</pre><Copy {text} label={t('Copy it')} /></div>
{/snippet}

<Work />
{#if work.now || work.wrong || work.done}<div style="height:14px"></div>{/if}
{#if !app.look || !app.network || !node?.chain}<NoChain />
{:else if node.newer}<p class="note">{t('Your chain runs an older program than this app brings, and both computers need the same one. Give the chain its new version first, under “My validator”.')}</p>
{:else}
	<ol class="steps cards">
		{#if server}
			<li class={ready ? 'done' : 'now'}><div><Banner is="choose" /><h2>{t('Choose the server')}</h2>
				<dl class="lines"><div><dt>{t('System')}</dt><dd dir="ltr">Linux, systemd, x86-64</dd></div><div><dt>{t('Memory')}</dt><dd dir="ltr">≥ {units('4 GB')}</dd></div><div><dt>{t('Free disk')}</dt><dd dir="ltr">≥ {units('20 GB')}</dd></div></dl>
				<p>{t('Take a server of its own, not one that already runs your websites. Install Tailscale on it as tailscale.com describes, and sign in with your own account.')}</p>
				<div class="pair fields">
					<label>{t('Its Tailscale address')}<input bind:value={is.ip} placeholder="100.…" autocomplete="off" spellcheck="false" aria-invalid={is.ip !== '' && !isTail(is.ip)} /></label>
					<label>{t('Your user name there, not root')}<input bind:value={is.user} autocomplete="off" autocapitalize="none" spellcheck="false" aria-invalid={is.user !== '' && !isUser(is.user)} /></label>
					<label>{t('Name')}<input bind:value={is.name} maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*" autocomplete="off" /></label>
					<label>{t('Whose it is')}<select bind:value={is.wallet}>{#each app.purses.wallets as w (w.address)}<option value={w.address}>{w.name}</option>{/each}</select></label>
				</div>
				<p class="quiet small">{t('Each validator needs a wallet of its own. This one holds its stake if it becomes one later.')}</p></div></li>
		{:else}
			<li class={mine ? 'done' : 'now'}><div><Banner is="install" /><h2>{t('Install Dukát and Tailscale there')}</h2><p>{t('Sign in to Tailscale with your own account on both computers. In your home network it also works without Tailscale.')}</p></div></li>
		{/if}
		<li class={door ? 'done' : 'now'}><div><Banner is="door" /><h2>{t('Open this computer to your network')}</h2><Door /></div></li>
		<li class={mine ? 'done' : door && (ready || !server) ? 'now' : ''}><div>
			{#if server}<Banner is="make" /><h2>{t('Make the node on the server')}</h2><p>{t('Run these two lines in a terminal. The server makes its signing key itself, and prints a public card.')}</p>
				{#if ready}{@render line(t('This computer'), pack(is))}{@render line(t('The server'), make(is))}{:else}<p class="quiet">{t('The lines appear once the first step is filled in.')}</p>{/if}
			{:else}<Banner is="card" /><h2>{t('Take their card')}</h2><p class="quiet">{t('On the other computer they choose “My validator”, then “Join one”. The card appears there.')}</p>{/if}
			<label>{t('Their card')}<textarea dir="ltr" bind:value={pasted} disabled={!door || busy} spellcheck="false" autocomplete="off" placeholder={'{ "name": … }'}></textarea></label>
			{#if card}<p>{`“${card.name}” · ${card.address}`}</p>{:else if pasted.trim()}<p class="wrong">{t('This is not a whole card.')}</p>{/if}
			<button class="go" disabled={!card || busy} onclick={letIn}>{t('Write the invitation')}</button></div></li>
		<li class={mine ? 'now' : ''}><div><Banner is="letter" /><h2>{t('Bring it the invitation')}</h2>
			{#if mine}<p>{t('The invitation is written, and it holds no secret. It lies here:')} <b dir="ltr">{mine.file}</b></p>
				{#if server}{#if ready}{@render line(t('This computer'), carry(is, mine.file!))}{@render line(t('The server'), begin())}{/if}
				{:else}<Copy text={mine.file!} label={t('Copy where it is')} /><p>{t('Take the file to the other computer, and pick it there under “Their invitation”.')}</p>{/if}
			{/if}</div></li>
		<li class={mine ? 'now' : ''}><div><Banner is="follow" /><h2>{t('It follows the chain')}</h2><p>{t('It keeps every block, and needs no coins for that. If you want, the Assembly makes it a validator later.')}</p>
			<div class="wide"><Guests /></div></div></li>
	</ol>
	<div class="block" style="margin-top:14px"><Banner is="keys" /><h2>{t('What stays with you')}</h2><p style="margin-top:8px">{t('The app never asks for a server’s password, a Tailscale key or recovery words. Each computer makes its own signing key, and no key is ever copied: one key on two computers costs 5% of the stake and the licence.')}</p></div>
{/if}

<style>
	.cards > li {
		padding: 20px 24px 24px;
		background: var(--raise);
		clip-path: var(--steps);
	}
	.cards > li > div {
		gap: 12px;
	}
	.cards :global(input),
	.cards :global(select),
	.cards :global(textarea),
	.cards .log {
		background-color: var(--well);
	}
	.lines,
	.fields,
	.line,
	.wide {
		justify-self: stretch;
	}
	.line {
		display: grid;
		gap: 6px;
		justify-items: start;
	}
	.line .log {
		justify-self: stretch;
		margin: 0;
		direction: ltr;
		text-align: left;
	}
	.wide :global(.block) {
		background: var(--well);
	}
	.wide :global(button:not(.go)) {
		background: var(--raise);
	}
</style>
