<script lang="ts">
	// Two buttons to look closer at a board, for those who cannot pinch it.
	import type { Look } from '#lib/hand.svelte.ts';
	import { t } from '#lib/tongue.ts';

	let { look }: { look: Look | undefined } = $props();
</script>

<span class="zoom">
	<button type="button" aria-label={t('Zoom out')} disabled={!look || look.level <= 1} onclick={() => look?.zoom(0.5)}>−</button>
	<button type="button" aria-label={t('Zoom in')} disabled={!look || look.level >= look.most} onclick={() => look?.zoom(2)}>+</button>
</span>

<style>
	.zoom { display: inline-flex; gap: 4px; margin-inline-start: auto; }
	button { width: 44px; min-height: 44px; padding: 0; font-size: 1.4rem; line-height: 1; background: var(--well); }
	button:disabled { opacity: .45; }
</style>
