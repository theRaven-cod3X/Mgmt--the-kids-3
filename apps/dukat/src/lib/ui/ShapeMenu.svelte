<script lang="ts">
	// The menu below the boards: what to draw with. The player's own shapes are those of the testing grounds.
	import { costs, hand, KINDS, PEN, type Shape as Held, type Table } from '#lib/hand.svelte.ts';
	import { turned } from '#lib/patterns.ts';
	import { presets } from '#lib/presets.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import Shape from './Shape.svelte';
	import Template from './Template.svelte';

	let { table, says = $bindable('') }: { table: Table; says?: string } = $props();
	let making = $state.raw<{ name: string; rows: string[] } | null>(null); // the template on the small board
	const NAMES = { zodiac: t('Zodiac animals'), conway: t('Conway’s shapes'), seeds: t('Seeds'), own: t('Your templates') };
	const single = $derived(hand.shape === PEN);
	const list = $derived<Held[]>(hand.kind === 'own' ? presets.all.map((p) => ({ ...p, own: true })) : hand.kind === 'seeds' ? [hand.chance, ...KINDS.seeds] : KINDS[hand.kind]);
	const same = (a: Held, b: Held) => a.name === b.name && Boolean(a.own) === Boolean(b.own);
	const called = (s: Held) => (s.own ? s.name : s === PEN ? t('Single squares') : s === hand.chance ? t('A seed by chance') : t(s.name));
	function press(s: Held) {
		says = '';
		if (!same(s, hand.shape)) hand.shape = s;
		else if (s === hand.chance) hand.another();
		else hand.shape = PEN;
	}
	/** A name that no template has yet: the shape's with a number, or a number alone. */
	function unused(name: string) {
		const base = name && name.slice(0, 20) + ' ';
		let k = name ? 2 : 1;
		while (presets.all.some((p) => p.name === base + k)) k++;
		return base + k;
	}
	function keep() {
		const rows = table.keep();
		if (rows) making = { name: unused(''), rows };
		else says = t('Draw your squares');
	}
	function adjust() {
		const s = hand.shape;
		making = single ? { name: unused(''), rows: [] } : { name: s.own ? s.name : unused(called(s)), rows: s.rows };
	}
	function made(saved?: { name: string; rows: string[] }) {
		making = null;
		says = '';
		if (saved) [hand.kind, hand.shape] = ['own', { ...saved, own: true }];
	}
	function forget() {
		presets.drop(hand.shape.name);
		hand.shape = PEN;
	}
</script>

{#snippet tile(s: Held)}
	{const on = $derived(same(s, hand.shape))}
	{const rows = $derived(on ? hand.shape.rows : s.rows)}
	<button type="button" aria-pressed={on} disabled={Boolean(table.most && costs(rows) > table.most)} onclick={() => press(s)} aria-label="{called(s)}, {t('{0|square|squares}', costs(rows))}"><small>{costs(rows)}</small><Shape {rows} size={44} /><span>{called(s)}</span></button>
{/snippet}

<div class="shape-menu" style:--mine={hand.ink}>
	{#if making}<Template {...making} onclose={made} />{:else}
	<div class="kinds" role="group" aria-label={t('What you draw')}>{#each Object.entries(NAMES) as [is, name] (is)}<button type="button" aria-pressed={is === hand.kind} onclick={() => (hand.kind = is as typeof hand.kind)}>{name}</button>{/each}</div>
	<div class="tiles" role="group" aria-label={t('What you draw')}>{@render tile(PEN)}{#each list as s (s.name + (s.own ? ' own' : ''))}{@render tile(s)}{/each}</div>
	<div class="hands">
		<button type="button" disabled={single} onclick={() => (hand.shape = { ...hand.shape, rows: turned(hand.shape.rows) })}>{t('Turn it')}</button>
		<button type="button" disabled={!table.canUndo()} onclick={() => { says = ''; table.undo(); }}>{t('Undo')}</button>
		{#if table.clear}<button type="button" onclick={() => { says = ''; table.clear?.(); }}>{t('Clear')}</button>{/if}
		<button type="button" onclick={() => { says = ''; table.forMe(); }}>{t('Draw for me')}</button>
		<button type="button" onclick={adjust}>{single ? t('New template') : t('Adjust')}</button>
		<button type="button" onclick={keep}>{t('Keep the board as a template')}</button>{#if hand.shape.own}<button type="button" onclick={forget}>{t('Forget this template')}</button>{/if}
	</div>
	<p class="quiet small" role="status">{says || (table.zooms ? t('Pinch the board to look closer, and move it with two fingers. Or use + and −.') : '')}</p>
	{/if}
</div>

<style>
	.shape-menu { container-type: inline-size; display: grid; gap: 8px; min-width: 0; }
	.kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
	@container (min-width: 30rem) { .kinds { grid-template-columns: repeat(4, 1fr); } }
	button { min-height: 44px; padding: 6px 8px; background: var(--well); }
	[aria-pressed='true'] { background: var(--here); color: var(--ink); }
	.tiles { display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity; padding: 3px 3px 8px; scrollbar-width: thin; }
	.tiles button { flex: 0 0 84px; scroll-snap-align: start; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: end; gap: 2px; min-height: 88px; padding: 6px 4px; font-size: .84rem; line-height: 1.12; overflow-wrap: anywhere; }
	.tiles :global(svg) { color: var(--mine); flex: none; margin-block: auto; }
	.tiles small { position: absolute; inset-block-start: 3px; inset-inline-end: 6px; font-size: .78rem; }
	button:disabled { opacity: .45; }
	.hands { display: flex; flex-wrap: wrap; gap: 6px; }
	.hands button { flex: 1 1 auto; }
	p:empty { display: none; }
	@media (min-width: 760px) {
		.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); overflow: visible; }
		.tiles button { min-height: 80px; }
	}
</style>
