<script lang="ts">
	// A picture of squares in the colour of the text around it.
	import { ICONS, type Icon } from '#lib/icons.ts';
	let { icon, size = 22 }: { icon: Icon; size?: number } = $props();
	const rows = $derived(ICONS[icon]);
	const d = $derived(rows.flatMap((r, y) => Array.from(r).flatMap((c, x) => (c === '#' ? [`M${x} ${y}h1v1h-1z`] : []))).join(''));
</script>

<svg viewBox="0 0 {rows[0].length} {rows.length}" width={size} height={(size * rows.length) / rows[0].length} shape-rendering="crispEdges" aria-hidden="true"><path {d} fill="currentColor" /></svg>
