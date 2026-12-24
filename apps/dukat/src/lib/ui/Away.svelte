<script lang="ts">
	// The short film for somebody who comes back.
	import { play } from '#lib/play.svelte.ts';
	import Dialog from './Dialog.svelte';
	import Lighthouse from './Lighthouse.svelte';

	const away = $derived(play.away!);
	let shown = $state(1);
	$effect(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void (shown = away.news.length);
		const t = setInterval(() => (shown = Math.min(away.news.length, shown + 1)), 1300);
		return () => clearInterval(t);
	});
	const close = () => (play.away = null);
</script>

<Dialog title="While you were away" onclose={close}>
	<p class="quiet">You were gone for {away.gone}.</p>
	<Lighthouse />
	<ol class="film-lines" aria-live="polite">{#each away.news.slice(0, shown) as n (n.text)}<li class={{ care: n.care }}>{n.text}</li>{/each}</ol>
	<div class="acts two">{#if shown < away.news.length}<button type="button" class="raised" onclick={() => (shown = away.news.length)}>Show all</button>{:else}<a class="button" href="/node" onclick={close}>To the tower</a>{/if}<button class="go" onclick={close}>Good to know</button></div>
</Dialog>
