<script lang="ts">
	import type { Road } from '#lib/words.ts';
	import Banner from './Banner.svelte';
	let { road }: { road: Road } = $props();
</script>

{#if !road.over}
	<div class="way"><Banner is="road" at={road.at} of={road.stages.length} /></div>
	<ol class="stages">
		{#each road.stages as stage, i (stage)}
			<li class={i < road.at ? 'done' : i === road.at ? 'now' : ''} aria-current={i === road.at ? 'step' : undefined}>{stage}</li>
		{/each}
	</ol>
{/if}
<p>{road.says}</p>

<style>
	.way {
		margin: 16px 0 -8px;
	}
</style>
