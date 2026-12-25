<script lang="ts">
	import { t } from '#lib/tongue.ts';
	// A board of buttons. The arrow keys move, and a finger or a mouse draws a line.
	let { n, cells = $bindable(), label }: { n: number; cells: number[]; label: string } = $props();
	let host: HTMLElement;
	let line: number | null = null; // what a line draws: alive or empty, whichever its first square was not
	let at = $state(0);

	const under = (e: PointerEvent) => [...host.children].indexOf(document.elementFromPoint(e.clientX, e.clientY) as Element);
	function down(e: PointerEvent) {
		const i = under(e);
		if (i < 0 || e.button) return;
		host.setPointerCapture(e.pointerId);
		cells[i] = line = cells[i] ? 0 : 1;
	}
	function move(e: PointerEvent) {
		const i = line === null ? -1 : under(e);
		if (i >= 0) cells[i] = line!;
	}
	function key(e: KeyboardEvent) {
		const [x, y] = [at % n, Math.floor(at / n)];
		const to = ({ ArrowLeft: [x - 1, y], ArrowRight: [x + 1, y], ArrowUp: [x, y - 1], ArrowDown: [x, y + 1] } as Record<string, number[]>)[e.key];
		if (!to) return;
		e.preventDefault();
		if (Math.min(...to) < 0 || Math.max(...to) >= n) return;
		at = to[1] * n + to[0];
		(host.children[at] as HTMLElement).focus();
	}
	// The pointer has done its work above. A click without one comes from the keyboard or a screen reader.
	const press = (e: MouseEvent, i: number) => {
		if (e.detail === 0) cells[i] = cells[i] ? 0 : 1;
	};
</script>

<!-- svelte-ignore a11y_interactive_supports_focus, a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="grid" style:--n={n} role="group" aria-label={label} bind:this={host} onpointerdown={down} onpointermove={move} onpointerup={() => (line = null)} onpointercancel={() => (line = null)} onkeydown={key}>
	{#each cells as on, i (i)}
		<button type="button" tabindex={i === at ? 0 : -1} aria-pressed={Boolean(on)} aria-label={t('Row {0}, column {1}', Math.floor(i / n) + 1, (i % n) + 1)} onclick={(e) => press(e, i)} onfocus={() => (at = i)}></button>
	{/each}
</div>
