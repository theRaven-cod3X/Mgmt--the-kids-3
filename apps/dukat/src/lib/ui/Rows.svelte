<script lang="ts">
	// A small picture of a pattern, in the colour of the text around it.
	let { rows, size = 34 }: { rows: readonly string[]; size?: number } = $props();
	const wide = $derived(Math.max(5, rows[0].length));
	const high = $derived(Math.max(5, rows.length));
	const d = $derived(rows.flatMap((r, y) => Array.from(r).flatMap((c, x) => (c === '#' ? [`M${x} ${y}h1v1h-1z`] : []))).join(''));
</script>

<svg viewBox="{(rows[0].length - wide) / 2} {(rows.length - high) / 2} {wide} {high}" width={size} height={size} aria-hidden="true"><path {d} fill="currentColor" /></svg>
