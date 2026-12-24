<script lang="ts">
	// A small shape in squares.
	let { rows, size }: { rows: string[]; size: number } = $props();
	const side = $derived(Math.max(rows.length, rows[0].length) + 2);
	const [dx, dy] = $derived([(side - rows[0].length) / 2, (side - rows.length) / 2]);
</script>

<svg viewBox="0 0 {side} {side}" width={size} height={size} shape-rendering="crispEdges" aria-hidden="true">{#each rows as r, y (y)}{#each r as c, x (x)}{#if c === '#'}<rect x={x + dx} y={y + dy} width="1" height="1" fill="currentColor" />{/if}{/each}{/each}</svg>
