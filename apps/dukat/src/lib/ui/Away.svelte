<script lang="ts">
	// The short film for somebody who comes back.
	import { play } from '#lib/play.svelte.ts';
	import Dialog from './Dialog.svelte';
	import Lighthouse from './Lighthouse.svelte';
	import { t } from '#lib/tongue.ts';

	const away = $derived(play.away!);
	let shown = $state(1);
	$effect(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void (shown = away.news.length);
		const t = setInterval(() => (shown = Math.min(away.news.length, shown + 1)), 1300);
		return () => clearInterval(t);
	});
	const close = () => (play.away = null);
</script>

<Dialog is="sleeps" title={t('While you were away')} onclose={close}>
	<p class="quiet">{t('You were gone for {0}.', away.gone)}</p>
	<Lighthouse />
	<ol class="film-lines" aria-live="polite">{#each away.news.slice(0, shown) as n (n.text)}<li class={{ care: n.care }}>{n.text}</li>{/each}</ol>
	<div class="acts two">{#if shown < away.news.length}<button type="button" class="raised" onclick={() => (shown = away.news.length)}>{t('Show all')}</button>{:else}<a class="button" href="/node" onclick={close}>{t('To the tower')}</a>{/if}<button class="go" onclick={close}>{t('Good to know')}</button></div>
</Dialog>
