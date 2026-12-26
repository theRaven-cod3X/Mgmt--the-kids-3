<script lang="ts">
	// The small moving picture of one large step or part of a page.
	import type { SceneName } from '#lib/scenes.ts';
	import Scene from './Scene.svelte';

	let { is, at = 0 }: { is: SceneName | 'stroll'; at?: number } = $props();
</script>

<div class="banner"><Scene name={is} high={30} {at} /></div>

<style>
	.banner {
		justify-self: stretch;
		min-width: 0;
		margin-bottom: 12px;
	}
</style>
