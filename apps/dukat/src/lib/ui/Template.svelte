<script lang="ts">
	// A small board to change a shape square by square, and to save it as a template of the player's own.
	import { Drawing, hand, inside, lines, PEN, type Look } from '#lib/hand.svelte.ts';
	import { MOST, trimmed } from '#lib/patterns.ts';
	import { presets } from '#lib/presets.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import Easel from './Easel.svelte';
	import Zoom from './Zoom.svelte';

	/** "rows" is the shape to begin with, or nothing. "onclose" gets the name of what was saved. */
	let { rows, name, onclose }: { rows: string[]; name: string; onclose: (saved?: { name: string; rows: string[] }) => void } = $props();
	// svelte-ignore state_referenced_locally
	const n = [16, 32].find((size) => size >= Math.max(rows.length, rows[0]?.length ?? 0) + 2) ?? 64;
	const cells = new Drawing([n]);
	// svelte-ignore state_referenced_locally
	if (rows.length) cells.put(0, inside(rows, n >> 1, n >> 1, n) ?? []);
	// svelte-ignore state_referenced_locally
	let title = $state(name);
	let says = $state(t('Press single squares to draw them or to take them away.'));
	let look = $state.raw<Look>();
	const label = t('Name of your template');

	const paint = (g: CanvasRenderingContext2D, c: number, colour: (name: string) => string) => {
		g.fillStyle = hand.ink;
		cells.boards[0].forEach((v, i) => v && g.fillRect((i % n) * c, Math.floor(i / n) * c, c, c));
		lines(g, n, colour('--rule'), 4);
	};
	function save() {
		const [made, called] = [trimmed(cells.boards[0], n), title.trim()];
		if (!made) return void (says = t('Draw your squares'));
		if (!called) return void (says = label);
		if (presets.all.length >= MOST && !presets.all.some((p) => p.name === called)) return void (says = t('There is room for {0} templates. Forget one first.', MOST));
		presets.keep(called, made);
		onclose({ name: called, rows: made });
	}
</script>

<div class="template">
	<p class="top"><b>{t('{0|square|squares}', cells.count(0))}</b><Zoom {look} /></p>
	<Easel {n} {label} {paint} held={PEN} pen={(s, first) => cells.pen(0, s, first)} says={(x) => (says = x)} bind:look />
	<div class="row"><button type="button" disabled={!cells.canUndo()} onclick={cells.undo}>{t('Undo')}</button><button type="button" onclick={cells.clear}>{t('Clear')}</button></div>
	<label>{label}<input bind:value={title} maxlength="24" autocomplete="off" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), save())} /></label>
	<div class="row"><button type="button" onclick={() => onclose()}>{t('Cancel')}</button><button type="button" class="go" onclick={save}>{t('Save')}</button></div>
	<p class="quiet small" role="status">{says}</p>
</div>

<style>
	.template { display: grid; gap: 8px; }
	.template :global(canvas) { width: min(100%, 46dvh); margin-inline: auto; }
	.top, .row { display: flex; align-items: center; gap: 6px; }
	.row button { flex: 1 1 auto; min-height: 44px; }
	.row button:not(.go) { background: var(--well); }
	button:disabled { opacity: .45; }
</style>
