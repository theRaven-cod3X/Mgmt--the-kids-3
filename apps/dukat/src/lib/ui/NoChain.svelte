<script lang="ts">
	// Shown in place of anything that needs the chain.
	import Banner from './Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { t } from '#lib/tongue.ts';
	const guest = $derived(app.net?.way === 'guest' || app.net?.way === 'joining');
</script>

<div class="block" role="status">
	<Banner is="dark" />
	{#if guest}
		<h2>{t('“{0}” does not answer', app.net?.to ?? '')}</h2>
		<p class="quiet">{app.net?.wrong || t('The other computer has to be switched on, with its app open. This app keeps trying.')}</p>
	{:else if !app.node?.chain}
		<h2>{t('There is no chain on this computer yet')}</h2>
		<p class="quiet">{t('Begin one of your own, or join one that somebody else runs.')}</p>
	{:else if !app.node.running}
		<h2>{t('Your node stands still')}</h2>
		<p class="quiet">{t('Start it, and everything here comes back.')}</p>
	{:else}
		<h2>{t('The chain does not answer yet')}</h2>
		<p class="quiet">{app.trouble || t('It begins.')}</p>
	{/if}
	<p class="ways">{#if app.net?.node !== false && !guest}<a href="/node">{t('Open “My validator”')}</a>{/if}{#if guest || !app.node?.chain}<a href="/invite">{t('Open “Invitations”')}</a>{/if}</p>
</div>

<style>.ways{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:12px}a{color:var(--hue);font-weight:800}</style>
