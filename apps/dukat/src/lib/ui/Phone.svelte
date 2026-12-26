<script lang="ts">
	// The page that shows a phone how the validator is doing. It opens on a press and closes with the window.
	import { phone, whyNot } from '#lib/api.ts';
	import Banner from './Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { date, t } from '#lib/tongue.ts';
	import type { PhonePage } from '#lib/types.ts';
	import Copy from './Copy.svelte';

	let now = $state<PhonePage | null>(null);
	let wrong = $state('');
	let busy = $state(false);
	async function turn(what?: 'open' | 'new_code' | 'close') {
		if (what) [busy, wrong] = [true, ''];
		try {
			now = await phone(what);
		} catch (e) {
			wrong = whyNot(e);
		}
		if (what) busy = false;
	}
	$effect(() => void turn());
	const open = $derived(now?.open);
	$effect(() => {
		if (!open) return;
		const every = setInterval(() => !busy && void turn(), 2000);
		return () => clearInterval(every);
	});
</script>

<div class="block" style="margin-top:14px">
	<Banner is="phone" /><div class="row"><div><h2>{t('Your validator on your phone')}</h2><p class="quiet">{t('A page shows your phone how this validator is doing. It only shows things: it signs, sends and changes nothing.')}</p></div>
		{#if open}<button class="cancel" disabled={busy} onclick={() => turn('close')}>{t('Close the page')}</button>
		{:else}<button class="go" disabled={busy} onclick={() => turn('open')}>{t('Open the page')}</button>{/if}</div>
	{#if wrong}<p class="wrong" role="alert" style="margin-top:12px">{wrong}</p>{/if}
	{#if now?.open}
		<div role="status">
			{#if now.came}<p class="note" style="margin-top:14px">{t('A phone has come in. If that was not you, close the page.')}</p>{/if}
			{#if now.code && now.until > app.now}
				<p style="margin:16px 0 8px">{t('On the phone, open this address and type the code.')}</p>
				<p class="ticket"><bdi dir="ltr">{now.url}</bdi><b class="big" dir="ltr">{now.code.slice(0, 4)} {now.code.slice(4)}</b></p>
				<p class="quiet small" style="margin:8px 0 14px">{t('The code works once, until {0}.', date(new Date(now.until * 1000), { hour: '2-digit', minute: '2-digit' }))} {t('The page closes with this window.')}</p>
				<div class="acts"><Copy text={now.url} /><button disabled={busy} onclick={() => turn('new_code')}>{t('New code')}</button></div>
			{:else}
				<p class="quiet" style="margin:14px 0">{now.code ? t('This code has ended.') + ' ' : ''}{t('The page closes with this window.')}</p>
				<button disabled={busy} onclick={() => turn('new_code')}>{t('New code')}</button>
			{/if}
		</div>
	{:else}<p class="quiet small" style="margin-top:12px">{t('Install Tailscale on this computer and on the phone, with the same account. It joins them in a private network. Leave its Funnel off, because Funnel opens a page to the whole internet.')}</p>{/if}
</div>
