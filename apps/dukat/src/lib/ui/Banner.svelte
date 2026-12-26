<script lang="ts">
	// The small moving picture of one large step or part of a page.
	import type { SceneName } from '#lib/scenes.ts';
	import Scene from './Scene.svelte';

	let { is, at = 0, of }: { is: SceneName | 'stroll'; at?: number; of?: number } = $props();
</script>

<div class="banner"><Scene name={is} high={30} {at} {of} /></div>

<style>
	.banner {
		justify-self: stretch;
		min-width: 0;
		margin-bottom: 12px;
	}
</style>
