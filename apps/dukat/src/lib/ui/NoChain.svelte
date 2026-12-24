<script lang="ts">
	// Shown in place of anything that needs the chain.
	import { app } from '#lib/app.svelte.ts';
</script>

<div class="block" role="status">
	{#if !app.node?.chain}
		<h2>There is no chain on this computer yet</h2>
		<p class="quiet">Begin one of your own, or join one that somebody else runs.</p>
	{:else if !app.node.running}
		<h2>Your node stands still</h2>
		<p class="quiet">Start it, and everything here comes back.</p>
	{:else}
		<h2>The chain does not answer yet</h2>
		<p class="quiet">{app.trouble || 'It begins.'}</p>
	{/if}
	<p style="margin-top:12px"><a href="/node" style="color:var(--hue);font-weight:800">Open “My validator”</a></p>
</div>
