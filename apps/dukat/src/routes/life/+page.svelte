<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { lifeSave, whyNot } from '#lib/api.ts';
	import { free, trial } from '#lib/life.svelte.ts';
	import { PATTERNS, turned } from '#lib/patterns.ts';
	import { play } from '#lib/play.svelte.ts';
	import { DUEL, pip, PUZZLES, today } from '#lib/puzzles.ts';
	import { count, plural, square } from '#lib/words.ts';
	import Stars from '#lib/ui/Stars.svelte';
	import Views from '#lib/ui/Views.svelte';

	// ---------- what is played ----------
	type Mode = 'free' | 'puzzles' | 'duel';
	const MODES: { is: Mode; name: string }[] = [{ is: 'free', name: 'Free board' }, { is: 'puzzles', name: 'Puzzles' }, { is: 'duel', name: 'Duel of the day' }];
	const mode = $derived(MODES.find((m) => m.is === page.url.searchParams.get('play'))?.is ?? 'free');
	const board = $derived(mode === 'free' ? free : trial);
	let puzzle = $state(PUZZLES.find((p) => !play.kept.stars[p.id]) ?? PUZZLES[0]);
	const day = today();
	const his = $derived(mode === 'duel' ? pip(day) : null);
	const rule = $derived(mode === 'duel' ? DUEL : puzzle);
	/** Pip's drawing is on the board, so nothing is judged. */
	let watching = $state(false);
	let verdict = $state<{ won: boolean; stars?: number; says: string } | null>(null);
	/** An empty board for this puzzle or for the duel. */
	function fresh() {
		watching = false;
		verdict = null;
		said = wrong = '';
		trial.until = rule.until;
		trial.put(new Uint8Array(rule.side ** 2));
	}
	$effect(() => {
		void rule;
		if (mode !== 'free') untrack(() => {
			piece = '';
			rows = null;
			trial.speed = 30;
			fresh();
		});
		return () => board.pause();
	});
	$effect(() => {
		if (board.over) untrack(judge);
	});
	function judge() {
		if (mode === 'free' || watching || verdict) return;
		const { begun: squares, generation, alive, every, settled } = trial;
		if (his) {
			play.dueled(day, alive, his.alive);
			verdict = { won: alive > his.alive, says: alive > his.alive ? `You have ${count(alive)} squares alive, and Pip has ${count(his.alive)}.` : `You have ${count(alive)}, and Pip has ${count(his.alive)}. You can try as often as you like.` };
			return;
		}
		const stars = puzzle.judge({ squares, generation, alive, every, settled });
		play.solved(puzzle.id, stars);
		verdict = { won: stars > 0, stars, says: stars === 3 ? 'All three stars.' : stars ? 'It counts. Can you do better?' : 'Not this time. Draw something else.' };
	}
	function watchPip() {
		if (!his) return;
		fresh();
		watching = true;
		trial.put(his.cells);
		trial.play();
	}
	/** Puts squares down, as many as the rule allows. */
	function put(squares: number[], to: 0 | 1) {
		if (mode === 'free') return free.set(squares, to);
		if (watching) fresh();
		if (trial.generation) trial.rewind();
		verdict = null;
		said = wrong = '';
		const more = to ? squares.filter((i) => !trial.cells[i]).length : 0;
		if (trial.alive + more > rule.most) return void (wrong = `You have ${plural(rule.most, 'square', 'squares')} here, and no more.`);
		trial.set(squares, to);
	}
	// For the quests.
	let gun = false;
	const hundred = $derived(mode === 'free' && free.generation === 100);
	$effect(() => {
		if (hundred) untrack(() => play.did('hundred'));
	});
	function start() {
		if (gun && mode === 'free') play.did('gun');
		gun = false;
		if (mode !== 'free' && board.over) board.rewind();
		if (!watching) verdict = null;
		board.play();
	}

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
	const n = $derived(board.side);

	// Every square is the same whole number of the screen's own dots, so all of them look the same.
	let wide = $state(0);
	let high = $state(0);
	let dots = $state(1);
	const size = $derived(Math.max(1, Math.floor((Math.min(wide, Math.max(240, high - 306)) * dots) / n)));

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
		const { cells, ages, heat: warm } = board;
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
		if (rows) {
			if (piece === 'Glider gun') gun = true;
			return put(covered(x, y), 1);
		}
		line = board.cells[y * n + x] ? 0 : 1;
		last = { x, y };
		put([y * n + x], line);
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
		put(Array.from({ length: steps }, (_, i) => Math.round(from.y + ((p.y - from.y) * (i + 1)) / steps) * n + Math.round(from.x + ((p.x - from.x) * (i + 1)) / steps)), line);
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
			said = 'Saved as ' + (await lifeSave(board.cells));
		} catch (x) {
			wrong = whyNot(x);
		}
	}
</script>

<div class="head"><h1>Game of Life</h1>
	<p>A square with two or three living neighbours lives on, and an empty one with exactly three comes to life. The board has no edges. Nothing here goes to the chain.</p>
</div>
<div style="margin-bottom:18px"><Views label="Way to play" all={MODES} now={mode} pick={(m) => goto('/life?play=' + m, { replace: true, reset: false })} /></div>

<svelte:window bind:innerHeight={high} bind:devicePixelRatio={dots} />
<div class="life">
	<div bind:clientWidth={wide}>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
		<canvas bind:this={canvas} tabindex="0" role="application" aria-label="The board, {square(n)}. The arrow keys move, and the space bar draws." style="touch-action:none;cursor:crosshair;width:{(size * n) / dots}px"
			onpointerdown={down} onpointermove={move} onpointerup={() => (line = null)} onpointercancel={() => (line = null)} onpointerleave={() => (at = null)} onblur={() => (at = null)} onkeydown={key}></canvas>
		<p class="generation" style="margin-top:8px">Generation <b>{count(board.generation)}</b> · <b>{plural(board.alive, 'square', 'squares')}</b> alive</p>
		<p class="generation quiet" role="status">{board.ending}</p>
	</div>
	<div class="tools">
		{#if mode === 'puzzles'}
			<label>Puzzle<select value={puzzle.id} onchange={(e) => (puzzle = PUZZLES.find((p) => p.id === e.currentTarget.value) ?? puzzle)}>{#each PUZZLES as p (p.id)}<option value={p.id}>{p.name} · {['no star yet', '1 star', '2 stars', '3 stars'][play.kept.stars[p.id] ?? 0]}</option>{/each}</select></label>
			<div class="block rule"><p><b>{puzzle.goal}</b></p>
				<ol>{#each puzzle.stars as s, i (s)}<li><Stars n={i + 1} of={3} size={14} />{s}</li>{/each}</ol></div>
		{:else if his}
			<div class="block rule"><p><b>{DUEL.most} squares each. Who has more alive in generation {DUEL.until}?</b></p>
				<div class="score"><div><b>{play.duel ? count(play.duel.best) : '?'}</b>Your best</div><div><b>{count(his.alive)}</b>Pip</div></div>
				<p class="quiet small">{play.duel?.won ? 'You have beaten him today. ' : ''}Pip draws something new every day.</p></div>
		{/if}
		{#if mode !== 'free'}
			<p class="between"><span>{watching ? 'This is Pip’s drawing' : 'Squares'}</span>{#if !watching}<b>{board.generation ? board.begun : board.alive} of {rule.most}</b>{/if}</p>
			{#if verdict}<div class={['verdict', verdict.won && 'won']} role="status">{#if verdict.stars !== undefined}<Stars n={verdict.stars} of={3} size={30} />{:else}<h3>{verdict.won ? 'You win' : 'Pip wins'}</h3>{/if}<p>{verdict.says}</p></div>{/if}
		{/if}
		<div class="acts">
			{#if board.playing}<button class="cancel wide" onclick={() => board.pause()}>Pause</button>{:else}<button class="go wide" disabled={!board.alive && !board.over} onclick={start}>{board.over ? 'Run it again' : 'Run'}</button>{/if}
			<button disabled={!board.alive || board.over} onclick={() => board.once()}>One step</button>
			<button disabled={!board.generation} onclick={() => { verdict = null; board.rewind(); }}>Back to the start</button>
			{#if mode !== 'free'}<button disabled={!board.alive && !board.generation} onclick={fresh}>{watching ? 'My turn' : 'Clear'}</button>{/if}
			{#if his && !watching}<button disabled={board.playing} onclick={watchPip}>Watch Pip’s</button>{/if}
		</div>
		<label>Speed<input type="range" min="1" max="60" bind:value={board.speed} aria-valuetext="{board.speed} generations a second" /></label>
		<label>What you draw<select bind:value={piece} onchange={choose}><option value="">Single squares</option>{#each PATTERNS.filter((p) => mode === 'free' || p.rows.join('').split('#').length - 1 <= rule.most) as p (p.name)}<option value={p.name}>{p.name} · {p.does}</option>{/each}</select></label>
		{#if rows}<button onclick={() => (rows = rows && turned(rows))}>Turn it</button>{/if}
		{#if mode === 'free'}
		<label>Board<select value={n} onchange={(e) => board.resize(Number(e.currentTarget.value))}>{#each [32, 64, 128, 256] as s (s)}<option value={s}>{square(s)}</option>{/each}</select></label>
		<div class="acts"><button onclick={() => board.chance()}>Draw for me</button><button disabled={!board.alive} onclick={() => board.clear()}>Clear</button><button disabled={!board.alive} onclick={save}>Save</button></div>
		<label>Open a pattern<small>A .rle file, as most Game of Life programs save them</small><input type="file" accept=".rle,.txt,text/plain" onchange={open} /></label>
		{/if}
		<label class="tick"><input type="checkbox" bind:checked={heat} /><span>Show where life was<small style="display:block">The brighter, the longer</small></span></label>
		{#if said}<p class="quiet small" role="status" style="overflow-wrap:anywhere">{said}</p>{/if}
		{#if wrong || board.wrong}<p class="wrong" role="alert">{wrong || board.wrong}</p>{/if}
	</div>
</div>
