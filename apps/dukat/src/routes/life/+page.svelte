<script lang="ts">
	import { lifeSave, whyNot } from '#lib/api.ts';
	import { free } from '#lib/life.svelte.ts';
	import { PATTERNS, turned } from '#lib/patterns.ts';
	import { count, plural, square } from '#lib/words.ts';

	let canvas: HTMLCanvasElement;
	let heat = $state(false);
	let piece = $state('');
	let rows = $state<string[] | null>(null);
	/** The square under the mouse, or the one the arrow keys are on. */
	let at = $state<{ x: number; y: number } | null>(null);
	let line: 0 | 1 | null = null;
	let last: { x: number; y: number } | null = null;
	let said = $state('');
	let wrong = $state('');
	const n = $derived(free.side);

	// Every square is the same whole number of the screen's own dots, so all of them look the same.
	let wide = $state(0);
	let high = $state(0);
	let dots = $state(1);
	const size = $derived(Math.max(1, Math.floor((Math.min(wide, Math.max(240, high - 236)) * dots) / n)));

	const choose = () => (rows = PATTERNS.find((p) => p.name === piece)?.rows ?? null);
	/** The squares a pattern covers when its middle is here. The board has no edges. */
	const covered = (x: number, y: number) => {
		if (!rows) return [];
		const [left, top] = [x - (rows[0].length >> 1), y - (rows.length >> 1)];
		return rows.flatMap((r, dy) => Array.from(r).flatMap((c, dx) => (c === '#' ? [((top + dy + n) % n) * n + ((left + dx + n) % n)] : [])));
	};

	$effect(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const style = getComputedStyle(document.documentElement);
		const colour = (name: string) => style.getPropertyValue(name);
		canvas.width = canvas.height = size * n;
		const { cells, ages, heat: warm } = free;
		if (heat) {
			const most = Math.max(1, warm.reduce((a, b) => Math.max(a, b), 0));
			ctx.fillStyle = colour('--hue');
			for (let i = 0; i < warm.length; i++) {
				if (!warm[i]) continue;
				ctx.globalAlpha = 0.12 + 0.88 * Math.sqrt(warm[i] / most);
				ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
			}
			ctx.globalAlpha = 1;
		} else {
			const inks = [colour('--life-new'), colour('--life'), colour('--life-old')];
			for (let i = 0; i < cells.length; i++) {
				if (!cells[i]) continue;
				ctx.fillStyle = inks[ages[i] < 2 ? 0 : ages[i] < 12 ? 1 : 2];
				ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
			}
		}
		if (size > 5) {
			ctx.fillStyle = colour('--raise');
			for (let i = 1; i < n; i++) {
				ctx.fillRect(i * size, 0, 1, canvas.height);
				ctx.fillRect(0, i * size, canvas.width, 1);
			}
		}
		if (!at) return;
		ctx.globalAlpha = 0.6;
		ctx.fillStyle = colour('--word');
		for (const i of rows ? covered(at.x, at.y) : [at.y * n + at.x]) ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
		ctx.globalAlpha = 1;
	});
	$effect(() => () => free.keep());

	function under(e: PointerEvent) {
		const box = canvas.getBoundingClientRect();
		const [x, y] = [Math.floor(((e.clientX - box.left) / box.width) * n), Math.floor(((e.clientY - box.top) / box.height) * n)];
		return x >= 0 && y >= 0 && x < n && y < n ? { x, y } : null;
	}
	function press(x: number, y: number) {
		if (rows) return free.set(covered(x, y), 1);
		line = free.cells[y * n + x] ? 0 : 1;
		last = { x, y };
		free.set([y * n + x], line);
	}
	function down(e: PointerEvent) {
		const p = under(e);
		if (!p || e.button) return;
		canvas.setPointerCapture(e.pointerId);
		press(p.x, p.y);
	}
	function move(e: PointerEvent) {
		const p = under(e);
		if (p?.x !== at?.x || p?.y !== at?.y) at = p;
		if (line === null || !p || !last) return;
		// A fast hand skips squares, so all between the two are drawn.
		const steps = Math.max(Math.abs(p.x - last.x), Math.abs(p.y - last.y));
		if (!steps) return;
		const from = last;
		free.set(Array.from({ length: steps }, (_, i) => Math.round(from.y + ((p.y - from.y) * (i + 1)) / steps) * n + Math.round(from.x + ((p.x - from.x) * (i + 1)) / steps)), line);
		last = p;
	}
	function key(e: KeyboardEvent) {
		const go = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
		if (go) {
			const from = at ?? { x: n >> 1, y: n >> 1 };
			at = { x: (from.x + go[0] + n) % n, y: (from.y + go[1] + n) % n };
		} else if (e.key === ' ' || e.key === 'Enter') {
			if (at) press(at.x, at.y);
			line = null;
		} else return;
		e.preventDefault();
	}

	async function open(e: Event & { currentTarget: HTMLInputElement }) {
		const input = e.currentTarget;
		const file = input.files?.[0];
		said = wrong = '';
		if (file)
			try {
				if (file.size > 1 << 20) throw new Error('This file is too big for a pattern.');
				await free.open(await file.text());
			} catch (x) {
				wrong = whyNot(x);
			}
		input.value = '';
	}
	async function save() {
		said = wrong = '';
		try {
			said = 'Saved as ' + (await lifeSave(free.cells));
		} catch (x) {
			wrong = whyNot(x);
		}
	}
</script>

<div class="head"><h1>Game of Life</h1>
	<p>A square with two or three living neighbours lives on, and an empty one with exactly three comes to life. The board has no edges. Nothing here goes to the chain.</p>
</div>

<svelte:window bind:innerHeight={high} bind:devicePixelRatio={dots} />
<div class="life">
	<div bind:clientWidth={wide}>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
		<canvas bind:this={canvas} tabindex="0" role="application" aria-label="The board, {square(n)}. The arrow keys move, and the space bar draws." style="touch-action:none;cursor:crosshair;width:{(size * n) / dots}px"
			onpointerdown={down} onpointermove={move} onpointerup={() => (line = null)} onpointercancel={() => (line = null)} onpointerleave={() => (at = null)} onblur={() => (at = null)} onkeydown={key}></canvas>
		<p class="generation" style="margin-top:8px">Generation <b>{count(free.generation)}</b> · <b>{plural(free.alive, 'square', 'squares')}</b> alive</p>
		<p class="generation quiet" role="status">{free.ending}</p>
	</div>
	<div class="tools">
		<div class="acts">
			{#if free.playing}<button class="cancel wide" onclick={() => free.pause()}>Pause</button>{:else}<button class="go wide" disabled={!free.alive} onclick={() => free.play()}>Run</button>{/if}
			<button disabled={!free.alive} onclick={() => free.once()}>One step</button>
			<button disabled={!free.generation} onclick={() => free.rewind()}>Back to the start</button>
		</div>
		<label>Speed<input type="range" min="1" max="60" bind:value={free.speed} aria-valuetext="{free.speed} generations a second" /></label>
		<label>What you draw<select bind:value={piece} onchange={choose}><option value="">Single squares</option>{#each PATTERNS as p (p.name)}<option value={p.name}>{p.name} · {p.does}</option>{/each}</select></label>
		{#if rows}<button onclick={() => (rows = rows && turned(rows))}>Turn it</button>{/if}
		<label>Board<select value={n} onchange={(e) => free.resize(Number(e.currentTarget.value))}>{#each [32, 64, 128, 256] as s (s)}<option value={s}>{square(s)}</option>{/each}</select></label>
		<label class="tick"><input type="checkbox" bind:checked={heat} /><span>Show where life was<small style="display:block">The brighter, the longer</small></span></label>
		<div class="acts"><button onclick={() => free.chance()}>Draw for me</button><button disabled={!free.alive} onclick={() => free.clear()}>Clear</button><button disabled={!free.alive} onclick={save}>Save</button></div>
		<label>Open a pattern<small>A .rle file, as most Game of Life programs save them</small><input type="file" accept=".rle,.txt,text/plain" onchange={open} /></label>
		{#if said}<p class="quiet small" role="status" style="overflow-wrap:anywhere">{said}</p>{/if}
		{#if wrong || free.wrong}<p class="wrong" role="alert">{wrong || free.wrong}</p>{/if}
	</div>
</div>
