<script lang="ts">
	// Pip in cells, as he stands in every land of the site (tools/lands.py).
	const ROWS = ['m.......m', '.w.....w.', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wwdwwwdww', 'wwdwwwdww', 'wpwwwwwpw', 'wwwwwwwww', 'wwwwwwwww', 'wwwwwwwww', 'ww.www.ww', '.w..w..w.'];
	const COLOURS: Record<string, string> = { m: '#7fe9d8', w: '#f6f3ff', d: '#14173a', p: '#ff9fb0' };
	const cells = ROWS.flatMap((row, y) => [...row].flatMap((sign, x) => (sign === '.' ? [] : [{ x, y, fill: COLOURS[sign] }])));
</script>

<svg viewBox="0 0 9 13" shape-rendering="crispEdges" aria-hidden="true">
	{#each cells as { x, y, fill } (`${x} ${y}`)}<rect {x} {y} width="1.02" height="1.02" {fill} />{/each}
</svg>
