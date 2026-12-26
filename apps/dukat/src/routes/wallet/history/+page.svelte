<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import History from '#lib/ui/History.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { t } from '#lib/tongue.ts';
	/** So many dukat-wallet reads (historyShown in desktop.go). */
	const MOST = 25;
</script>

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('What happened')}</h1><p>{t('What “{0}” signed and was sent, the newest first. The list ends after {1}.', app.me.name, MOST)}</p></div>
	{#if app.look}{#key app.me.address}<History />{/key}{:else}<NoChain />{/if}
{/if}
