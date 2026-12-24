<script lang="ts">
	import type { Road } from '#lib/words.ts';
	let { road }: { road: Road } = $props();
</script>

{#if !road.over}
	<ol class="stages">
		{#each road.stages as stage, i (stage)}
			<li class={i < road.at ? 'done' : i === road.at ? 'now' : ''} aria-current={i === road.at ? 'step' : undefined}>{stage}</li>
		{/each}
	</ol>
{/if}
<p>{road.says}</p>
