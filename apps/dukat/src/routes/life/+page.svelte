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
	import BigGame from '#lib/ui/BigGame.svelte';
	import Board from '#lib/ui/Board.svelte';
	import Stars from '#lib/ui/Stars.svelte';
	import Views from '#lib/ui/Views.svelte';

	// ---------- what is played ----------
	type Mode = 'grow' | 'free' | 'puzzles' | 'duel';
	const MODES: { is: Mode; name: string }[] = [{ is: 'grow', name: 'Main game' }, { is: 'free', name: 'Free board' }, { is: 'puzzles', name: 'Puzzles' }, { is: 'duel', name: 'Duel of the day' }];
	const mode = $derived(MODES.find((m) => m.is === page.url.searchParams.get('play'))?.is ?? 'grow');
	const board = $derived(mode === 'free' ? free : trial);
	const judged = $derived(mode === 'puzzles' || mode === 'duel');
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
		if (judged) untrack(() => {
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
		if (!judged || watching || verdict) return;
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
		if (piece === 'Glider gun') gun = true;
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

	let heat = $state(false);
	let piece = $state('');
	let rows = $state<string[] | null>(null);
	let said = $state('');
	let wrong = $state('');
	const n = $derived(board.side);
	const choose = () => (rows = PATTERNS.find((p) => p.name === piece)?.rows ?? null);

	function draw(ctx: CanvasRenderingContext2D, size: number, colour: (name: string) => string) {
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
			return;
		}
		const inks = [colour('--life-new'), colour('--life'), colour('--life-old')];
		for (let i = 0; i < cells.length; i++) {
			if (!cells[i]) continue;
			ctx.fillStyle = inks[ages[i] < 2 ? 0 : ages[i] < 12 ? 1 : 2];
			ctx.fillRect((i % n) * size, Math.floor(i / n) * size, size, size);
		}
	}
	$effect(() => () => free.keep());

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

{#if mode === 'grow'}<BigGame />{:else}
<div class="life">
	<div>
		<Board {n} {draw} {rows} on={(i) => Boolean(board.cells[i])} {put} />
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
{/if}
