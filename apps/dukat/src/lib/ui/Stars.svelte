<script lang="ts">
	import Pixels from './Pixels.svelte';
	let { n, of, size = 20 }: { n: number; of: number; size?: number } = $props();
</script>

<span class="stars" role="img" aria-label="{n} of {of} stars">{#each { length: of }, i (i)}<span class={{ on: i < n }}><Pixels icon="star" {size} /></span>{/each}</span>
