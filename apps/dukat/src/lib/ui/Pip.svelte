<script lang="ts">
	// Pip in squares. He is always white.
	let { size = 52, worried = false }: { size?: number; worried?: boolean } = $props();
	const ROWS = ['..g.......g..', '...w.....w...', '....wwwww....', '..wwwwwwwww..', '.wwwwwwwwwww.', '.wwwkwwwkwww.', '.wwwkwwwkwww.', '.wpwwwwwwwpw.', '.wwwwMwMwwww.', '.wwwwwmwwwww.', '.wwwwwwwwwww.', '.wwwwwwwwwww.', '.ww.www.www..'];
	const INK: Record<string, string> = { g: '#6BF2C9', w: '#FFFFFF', k: '#17213F', p: '#FFB4A8', m: '#17213F', M: '#17213F' };
	const rows = $derived(worried ? ROWS.with(8, '.wwwwwmwwwww.').with(9, '.wwwwMwMwwww.') : ROWS);
</script>

<svg viewBox="0 0 13 13" width={size} height={size} shape-rendering="crispEdges" aria-hidden="true">{#each rows as r, y (y)}{#each r as c, x (x)}{#if INK[c]}<rect {x} {y} width="1" height="1" fill={INK[c]} />{/if}{/each}{/each}</svg>
