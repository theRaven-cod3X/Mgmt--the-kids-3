<script lang="ts">
	// Sixteen by sixteen squares in nine colours. With "draw" it is a board to draw on: arrow keys, mouse or finger.
	import { t } from '#lib/tongue.ts';
	import { COLOURS, INKS } from '#lib/senate.ts';
	type Props = { squares: number[]; label: string; draw?: boolean; ink?: number };
	let { squares = $bindable(), label, draw = false, ink = 1 }: Props = $props();
	let host: HTMLElement | undefined = $state();
	let line: number | null = null;
	let at = $state(0);
	const path = (c: number) => squares.flatMap((s, i) => (s === c ? [`M${i % 16} ${i >> 4}h1v1h-1z`] : [])).join('');

	const under = (e: PointerEvent) => (host ? [...host.children].indexOf(document.elementFromPoint(e.clientX, e.clientY) as Element) : -1);
	function down(e: PointerEvent) {
		const i = under(e);
		if (i < 0 || e.button) return;
		host!.setPointerCapture(e.pointerId);
		squares[i] = line = squares[i] === ink ? 0 : ink;
	}
	function move(e: PointerEvent) {
		const i = line === null ? -1 : under(e);
		if (i >= 0) squares[i] = line!;
	}
	function key(e: KeyboardEvent) {
		const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -16, ArrowDown: 16 } as Record<string, number>)[e.key];
		if (!step) return;
		e.preventDefault();
		const to = at + step;
		if (to < 0 || to > 255 || (Math.abs(step) === 1 && to >> 4 !== at >> 4)) return;
		at = to;
		(host!.children[at] as HTMLElement).focus();
	}
</script>

{#if draw}
	<!-- svelte-ignore a11y_interactive_supports_focus, a11y_no_static_element_interactions -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="grid" style:--n={16} role="group" aria-label={label} bind:this={host} onpointerdown={down} onpointermove={move} onpointerup={() => (line = null)} onpointercancel={() => (line = null)} onkeydown={key}>
		{#each squares as s, i (i)}
			<button
				type="button"
				tabindex={i === at ? 0 : -1}
				style:background={s ? INKS[s - 1] : undefined}
				aria-label={t('Row {0}, column {1}: {2}', (i >> 4) + 1, (i % 16) + 1, s ? t(COLOURS[s - 1]) : t('empty'))}
				onclick={(e) => e.detail === 0 && (squares[i] = s === ink ? 0 : ink)}
				onfocus={() => (at = i)}
			></button>
		{/each}
	</div>
{:else}
	<svg class="mosaic" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label={label}>{#each INKS as c, i (c)}<path d={path(i + 1)} fill={c} />{/each}</svg>
{/if}
