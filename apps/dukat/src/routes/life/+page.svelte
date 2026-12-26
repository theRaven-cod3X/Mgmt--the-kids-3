<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { lifeSave, whyNot } from '#lib/api.ts';
	import { free, trial } from '#lib/life.svelte.ts';
	import { MOST, PATTERNS, trimmed, turned, WIDEST } from '#lib/patterns.ts';
	import { play } from '#lib/play.svelte.ts';
	import { presets } from '#lib/presets.svelte.ts';
	import { DUEL, pip, PUZZLES, today } from '#lib/puzzles.ts';
	import { costOf, WEEK_ANIMALS } from '#lib/rules.ts';
	import { t } from '#lib/tongue.ts';
	import { count, square } from '#lib/words.ts';
	import Beep from '#lib/ui/Beep.svelte';
	import Board from '#lib/ui/Board.svelte';
	import InkPicker from '#lib/ui/InkPicker.svelte';
	import Lanterns from '#lib/ui/Lanterns.svelte';
	import Rows from '#lib/ui/Rows.svelte';
	import Stars from '#lib/ui/Stars.svelte';
	import Views from '#lib/ui/Views.svelte';

	// ---------- what is played ----------
	type Mode = 'grow' | 'free' | 'puzzles' | 'duel';
	const MODES: { is: Mode; name: string }[] = [{ is: 'free', name: t('Free board') }, { is: 'puzzles', name: t('Puzzles') }, { is: 'duel', name: t('Duel of the day') }, { is: 'grow', name: t('The six boards') }];
	const mode = $derived(MODES.find((m) => m.is === page.url.searchParams.get('play'))?.is ?? 'free');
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
			verdict = { won: alive > his.alive, says: t('Alive at the end: you {0}, Pip {1}.', alive, his.alive) + (alive > his.alive ? '' : ' ' + t('You can try as often as you like.')) };
			return;
		}
		const stars = puzzle.judge({ squares, generation, alive, every, settled });
		play.solved(puzzle.id, stars);
		verdict = { won: stars > 0, stars, says: stars === 3 ? t('All three stars.') : stars ? t('It counts. Can you do better?') : t('Not this time. Draw something else.') };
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
		if (trial.alive + more > rule.most) return void (wrong = t('You have {0|square|squares} here, and no more.', rule.most));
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

	let practice = $state(false);
	let heat = $state(false);
	let piece = $state('');
	let rows = $state<string[] | null>(null);
	let said = $state('');
	let wrong = $state('');
	const n = $derived(board.side);
	const choose = () => (rows = PATTERNS.find((p) => p.name === piece)?.rows ?? null);

	// ---------- the shapes of the free board ----------
	type Shape = { id: string; name: string; does: string; rows: readonly string[] };
	const squares = (r: readonly string[]) => t('{0|square|squares}', costOf(r));
	const SHELVES: { name: string; shapes: Shape[] }[] = [
		{ name: t('Zodiac animals'), shapes: WEEK_ANIMALS.map((a) => ({ id: a.name, name: t(a.name), does: squares(a.rows), rows: a.rows })) },
		{ name: t('Conway’s shapes'), shapes: PATTERNS.map((p) => ({ id: p.name, name: t(p.name), does: t(p.does), rows: p.rows })) }
	];
	const own = $derived<Shape[]>(presets.all.map((p) => ({ id: 'own ' + p.name, name: p.name, does: squares(p.rows), rows: p.rows })));
	const chosen = $derived(own.find((s) => s.id === piece));
	function take(s: Shape | null) {
		piece = s?.id ?? '';
		rows = s && [...s.rows];
	}
	let title = $state('');
	function keep(e: SubmitEvent) {
		e.preventDefault();
		said = wrong = '';
		const drawing = trimmed(free.cells, free.side);
		if (!drawing) return;
		if (Math.max(drawing.length, drawing[0].length) > WIDEST) return void (wrong = t('A template can be {0} squares wide and high at most.', WIDEST));
		if (presets.all.length >= MOST && !presets.all.some((p) => p.name === title.trim())) return void (wrong = t('There is room for {0} templates. Forget one first.', MOST));
		try {
			presets.keep(title.trim(), drawing);
			title = '';
		} catch (x) {
			wrong = whyNot(x);
		}
	}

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
				if (file.size > 1 << 20) throw new Error(t('This file is too big for a pattern.'));
				await free.open(await file.text());
			} catch (x) {
				wrong = whyNot(x);
			}
		input.value = '';
	}
	async function save() {
		said = wrong = '';
		try {
			said = t('Saved as {0}', await lifeSave(board.cells));
		} catch (x) {
			wrong = whyNot(x);
		}
	}
</script>

{#snippet shelf(name: string, shapes: Shape[])}
	<h3>{name}</h3>
	<div class="units" role="group" aria-label={name}>
		{#each shapes as s (s.id)}<button type="button" aria-pressed={piece === s.id} disabled={Math.max(s.rows.length, s.rows[0].length) > n} onclick={() => take(piece === s.id ? null : s)}><Rows rows={piece === s.id && rows ? rows : s.rows} /><span>{s.name} <small>{s.does}</small></span></button>{/each}
	</div>
{/snippet}

{#snippet top()}
<div class="head"><h1>{t('Conway’s Game of Life testing grounds')}</h1>
	<p>{t('A square with two or three living neighbours lives on, and an empty one with exactly three comes to life. The board has no edges. Nothing here goes to the chain.')}</p>
</div>
<div style="margin-bottom:18px"><Views label={t('Way to play')} all={MODES} now={mode} pick={(m) => goto('/life?play=' + m, { replace: true, reset: false })} /></div>
<div class="block meet"><p><b>{t('Beep wants to play')}</b> {t('A practice match on a ready board. You need no wallet, and nothing is kept or sent.')}</p><button type="button" class="go" onclick={() => (practice = true)}>{t('Play Beep')}</button></div>
{/snippet}
{#if practice}<Beep onclose={() => (practice = false)} />{/if}

{#if mode === 'grow'}
<div class="lantern-room"><Lanterns /><div class="below">{@render top()}<InkPicker /></div></div>
{:else}
{@render top()}
<div class="life">
	<div>
		<Board {n} {draw} {rows} on={(i) => Boolean(board.cells[i])} {put} />
		<p class="generation" style="margin-top:8px"><b>{t('Generation {0}', board.generation)}</b> · {t('Squares alive: {0}', board.alive)}</p>
		<p class="generation quiet" role="status">{board.ending}</p>
	</div>
	<div class="tools">
		{#if mode === 'puzzles'}
			<label>{t('Puzzle')}<select value={puzzle.id} onchange={(e) => (puzzle = PUZZLES.find((p) => p.id === e.currentTarget.value) ?? puzzle)}>{#each PUZZLES as p (p.id)}<option value={p.id}>{t(p.name)} · {play.kept.stars[p.id] ? t('{0|star|stars}', play.kept.stars[p.id]) : t('no star yet')}</option>{/each}</select></label>
			<div class="block rule"><p><b>{t(puzzle.goal)}</b></p>
				<ol>{#each puzzle.stars as s, i (s)}<li><Stars n={i + 1} of={3} size={14} />{t(puzzle.says, s)}</li>{/each}</ol></div>
		{:else if his}
			<div class="block rule"><p><b>{t('{0|square|squares} each. Who has more alive in generation {1}?', DUEL.most, DUEL.until)}</b></p>
				<div class="score"><div><b>{play.duel ? count(play.duel.best) : '?'}</b>{t('Your best')}</div><div><b>{count(his.alive)}</b>Pip</div></div>
				<p class="quiet small">{play.duel?.won ? t('You have beaten Pip today.') : ''} {t('Pip draws something new every day.')}</p></div>
		{/if}
		{#if mode !== 'free'}
			<p class="between"><span>{watching ? t('This is Pip’s drawing') : t('Squares')}</span>{#if !watching}<b>{t('{0} of {1}', board.generation ? board.begun : board.alive, rule.most)}</b>{/if}</p>
			{#if verdict}<div class={['verdict', verdict.won && 'won']} role="status">{#if verdict.stars !== undefined}<Stars n={verdict.stars} of={3} size={30} />{:else}<h3>{verdict.won ? t('You win') : t('Pip wins')}</h3>{/if}<p>{verdict.says}</p></div>{/if}
		{/if}
		<div class="acts">
			{#if board.playing}<button class="cancel wide" onclick={() => board.pause()}>{t('Pause it')}</button>{:else}<button class="go wide" disabled={!board.alive && !board.over} onclick={start}>{board.over ? t('Run it again') : t('Run')}</button>{/if}
			<button disabled={!board.alive || board.over} onclick={() => board.once()}>{t('One step')}</button>
			<button disabled={!board.generation} onclick={() => { verdict = null; board.rewind(); }}>{t('Back to the start')}</button>
			{#if mode !== 'free'}<button disabled={!board.alive && !board.generation} onclick={fresh}>{watching ? t('My turn') : t('Clear')}</button>{/if}
			{#if his && !watching}<button disabled={board.playing} onclick={watchPip}>{t('Watch Pip’s')}</button>{/if}
		</div>
		<label>{t('Speed')}<input type="range" min="1" max="60" bind:value={board.speed} aria-valuetext={t('Generations a second: {0}', board.speed)} /></label>
		{#if mode !== 'free'}<label>{t('What you draw')}<select bind:value={piece} onchange={choose}><option value="">{t('Single squares')}</option>{#each PATTERNS.filter((p) => p.rows.join('').split('#').length - 1 <= rule.most) as p (p.name)}<option value={p.name}>{t(p.name)} · {t(p.does)}</option>{/each}</select></label>
		{:else}
			<div class="shelves">
				{#if own.length}{@render shelf(t('Your templates'), own)}{/if}
				{#each SHELVES as s (s.name)}{@render shelf(s.name, s.shapes)}{/each}
			</div>
			<p class="quiet small">{rows ? t('Now click on the board, and it is there.') : t('Choose a shape, then click on the board. Or draw your own and keep it as a template.')}</p>
		{/if}
		{#if rows}<div class="acts"><button onclick={() => (rows = rows && turned(rows))}>{t('Turn it')}</button>
			{#if chosen}<button onclick={() => { presets.drop(chosen.name); take(null); }}>{t('Forget this template')}</button>{/if}
			{#if mode === 'free'}<button onclick={() => take(null)}>{t('Single squares')}</button>{/if}</div>{/if}
		{#if mode === 'free'}
		<label>{t('Board')}<select value={n} onchange={(e) => board.resize(Number(e.currentTarget.value))}>{#each [32, 64, 128, 256] as s (s)}<option value={s}>{square(s)}</option>{/each}</select></label>
		<div class="acts"><button onclick={() => board.chance()}>{t('Draw for me')}</button><button disabled={!board.alive} onclick={() => board.clear()}>{t('Clear')}</button><button disabled={!board.alive} onclick={save}>{t('Save')}</button></div>
		<form class="keeper" onsubmit={keep}><label>{t('Name of your template')}<input bind:value={title} required maxlength="24" autocomplete="off" /></label><button disabled={!board.alive}>{t('Keep the board as a template')}</button></form>
		<label>{t('Open a pattern')}<small>{t('A .rle file, as most Game of Life programs save them')}</small><input type="file" accept=".rle,.txt,text/plain" onchange={open} /></label>
		{/if}
		<label class="tick"><input type="checkbox" bind:checked={heat} /><span>{t('Show where life was')}<small style="display:block">{t('The brighter, the longer')}</small></span></label>
		{#if said}<p class="quiet small" role="status" style="overflow-wrap:anywhere">{said}</p>{/if}
		{#if wrong || board.wrong}<p class="wrong" role="alert">{wrong || board.wrong}</p>{/if}
	</div>
</div>
{/if}
