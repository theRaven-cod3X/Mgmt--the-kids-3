<script lang="ts">
	import { t } from '#lib/tongue.ts';
	import Pixels from './Pixels.svelte';
	let { n, of, size = 20 }: { n: number; of: number; size?: number } = $props();
</script>

<span class="stars" role="img" aria-label={t('{0} of {1} stars', n, of)}>{#each { length: of }, i (i)}<span class={{ on: i < n }}><Pixels icon="star" {size} /></span>{/each}</span>
