<script lang="ts">
	// The main game on the screen: six boards, a round on each. What happens in it is in big.svelte.ts.
	import { big } from '#lib/big.svelte.ts';
	import { turned } from '#lib/patterns.ts';
	import { animalOf, BEEP_CELL, costOf, PIP_CELL, PRIZES, STEPS, type Rival, type Unit } from '#lib/rules.ts';
	import { count, square } from '#lib/words.ts';
	import { t } from '#lib/tongue.ts';
	import Board from './Board.svelte';
	import Rows from './Rows.svelte';

	const RIVAL: { is: Rival; name: string; dot: string }[] = [
		{ is: 'pip', name: t('With Pip'), dot: 'var(--c4)' },
		{ is: 'world', name: t('The world'), dot: 'var(--life)' },
		{ is: 'beep', name: t('Against Beep'), dot: 'var(--beep)' }
	];
	// “Seed” also names what a land grows from, and that is another word in some languages.
	const NAME: Record<string, string> = { seed: t('The seed'), patch: t('Patch'), meadow: t('Meadow'), forest: t('Forest'), island: t('Island'), continent: t('Continent') };
	const goal = $derived(
		big.who === 'pip'
			? t('Pip helps. You both win with {0} living squares at the end.', big.goal)
			: big.who === 'world'
				? t('You draw alone. You win with {0} living squares at the end.', big.goal)
				: t('Beep draws against you. Win with more living squares than Beep at the end.')
	);
	const title = $derived(
		big.won ? (big.who === 'pip' ? t('You and Pip both won') : t('You won the round')) : big.who === 'beep' ? t('Beep won the round') : big.who === 'world' ? t('The world won the round') : t('Not enough life this time')
	);
	/** What this round won. */
	const prize = $derived(big.mode === 'result' && big.won && !big.last ? PRIZES[big.wins - 1] : null);
	const next = $derived(big.last ? null : PRIZES[big.wins]);

	const idOf = (u: Unit) => u.name + (u.n ?? '');
	const nameOf = (u: Unit) => (u.n ? t('My pattern {0}', u.n) : t(u.name));
	let hand = $state('');
	let turns = $state(0);
	const chosen = $derived(big.patterns.find((u) => idOf(u) === hand) ?? null);
	const turn = (rows: readonly string[]) => {
		for (let k = 0; k < turns % 4; k++) rows = turned(rows);
		return rows;
	};
	const rows = $derived(chosen && turn(chosen.rows));
	// At half-time there are only patterns to add.
	$effect(() => {
		if (big.mode === 'half' && !chosen) hand = 'Glider';
	});

	let short = $state(false);
	let clock: ReturnType<typeof setTimeout>;
	function put(squares: number[], to: 0 | 1) {
		if (big.put(squares, to, Boolean(rows))) return;
		short = true;
		clearTimeout(clock);
		clock = setTimeout(() => (short = false), 2500);
	}
	$effect(() => () => {
		clearTimeout(clock);
		big.pause();
	});

	function draw(ctx: CanvasRenderingContext2D, size: number, colour: (name: string) => string) {
		const n = big.now.size;
		const cells = big.shown;
		const inks = ['', '--c1', '--c2', '--c3', '--c4', '--beep'].map((c) => c && colour(c));
		for (let i = 0; i < cells.length; i++) {
			const c = cells[i];
			if (!c) continue;
			const [x, y] = [(i % n) * size, Math.floor(i / n) * size];
			ctx.fillStyle = inks[c];
			ctx.fillRect(x, y, size, size);
			if (size < 8) continue;
			// Pip has two eyes and Beep one long one, so nobody needs the colours.
			ctx.fillStyle = '#24130A';
			const part = (left: number, top: number, wide: number, high: number) => ctx.fillRect(x + Math.round(left * size), y + Math.round(top * size), Math.ceil(wide * size), Math.ceil(high * size));
			if (c === PIP_CELL) for (const left of [0.26, 0.6]) part(left, 0.32, 0.14, 0.24);
			if (c === BEEP_CELL) part(0.24, 0.36, 0.52, 0.16);
		}
		ctx.strokeStyle = colour('--word');
		if (big.step && big.mode === 'draw') {
			// where the old board ended
			ctx.globalAlpha = 0.45;
			ctx.lineWidth = 2;
			ctx.setLineDash([8, 6]);
			ctx.strokeRect((n / 4) * size, (n / 4) * size, (n / 2) * size, (n / 2) * size);
			ctx.setLineDash([]);
			ctx.globalAlpha = 1;
		}
		ctx.lineWidth = Math.max(1, size / 8);
		for (const i of big.extra) ctx.strokeRect((i % n) * size + 1, Math.floor(i / n) * size + 1, Math.max(1, size - 2), Math.max(1, size - 2));
	}
	const undo = (e: KeyboardEvent) => {
		if (!e.ctrlKey || e.key.toLowerCase() !== 'z' || big.mode !== 'draw') return;
		e.preventDefault();
		big.undo();
	};
</script>

{#snippet units()}
	<div class="units" role="group" aria-label={t('What you draw')}>
		{#if big.mode === 'draw'}<button aria-pressed={!chosen} onclick={() => (hand = '')}><Rows rows={['#']} /><span>{t('Single squares')}</span></button>{/if}
		{#each big.patterns as u (idOf(u))}
			<button aria-pressed={chosen === u} class={{ dear: big.mode === 'draw' && costOf(u.rows) > big.left }} onclick={() => (hand = idOf(u))}><Rows rows={turn(u.rows)} /><span>{nameOf(u)} <small>{t('{0|square|squares}', costOf(u.rows))}</small></span></button>
		{/each}
		{#if next && big.mode === 'draw'}<button disabled><Rows rows={next[0].rows} /><span>{t(next[0].name)} <small>{t('Win a round')}</small></span></button>{/if}
	</div>
	<div class="acts">
		<button disabled={!chosen} onclick={() => turns++}>{t('Turn it')}</button>
		{#if big.mode === 'draw'}
			<button onclick={() => big.chance()}>{t('Draw for me')}</button>
			<button disabled={!big.undos} onclick={() => big.undo()} title="Ctrl+Z">{t('Undo')}</button>
			<button disabled={!big.mine.some(Boolean)} onclick={() => big.clear()}>{t('Clear')}</button>
			{#if chosen?.n}<button onclick={() => chosen && big.drop(chosen)}>{t('Forget this pattern')}</button>{:else}<button disabled={!big.keepable} onclick={() => big.keep()}>{t('Keep as my pattern')}</button>{/if}
		{/if}
	</div>
{/snippet}
{#snippet life()}
	{const c = $derived(big.counts)}
	{#if big.who === 'beep'}
		<div class="tug" style:--w="{c.you + c.beep ? (100 * c.you) / (c.you + c.beep) : 50}%"><i></i></div>
		<p class="between"><b>{t('You')} {count(c.you)}</b><b>{t('Beep')} {count(c.beep)}</b></p>
	{:else}
		<div class="bar goal"><i class={{ enough: c.all >= big.goal }} style:--w="{Math.min(100, (50 * c.all) / big.goal)}%"></i></div>
		<p class="between"><b>{t('{0} alive, {1} needed', c.all, big.goal)}</b></p>
	{/if}
{/snippet}

<svelte:window onkeydown={undo} />
<ol class="ladder" aria-label={t('The six boards')}>
	{#each STEPS as s, i (s.key)}
		{const by = $derived(big.rounds[i])}
		<li class={[i === big.step && 'now', by]} aria-current={i === big.step ? 'step' : undefined}><i style:--s="{8 + i * 3}px"></i><span><b>{NAME[s.key]}</b><small>{by ? (by === 'both' ? t('With Pip') : by === 'you' ? t('You') : by === 'pip' ? t('Not enough life this time') : by === 'beep' ? t('Beep') : t('The world')) : square(s.size)}</small></span></li>
	{/each}
</ol>
<div class="life big-game" style:--mine="var(--c{big.color})">
	<div>
		<Board n={big.now.size} {draw} {rows} on={(i) => Boolean(big.mine[i])} {put} begins={() => big.begins()} closed={big.mode !== 'draw' && big.mode !== 'half'} beside={372} />
		<p class="sides" style="margin-top:10px">
			<span><i style="background:var(--mine)"></i>{t('You')} <b>{count(big.counts.you)}</b></span>
			{#if big.counts.pip}<span><i style="background:var(--c4)"></i>{t('Pip')} <b>{count(big.counts.pip)}</b></span>{/if}
			{#if big.counts.beep}<span><i style="background:var(--beep)"></i>{t('Beep')} <b>{count(big.counts.beep)}</b></span>{/if}
			<span class="quiet">{big.mode === 'draw' || big.mode === 'think' ? square(big.now.size) : t('Generation {0} of {1}', big.gen, big.now.gens)}</span>
		</p>
	</div>
	<div class="tools">
		{#if big.mode === 'draw'}
			<fieldset class="pick rivals"><legend>{t('Who do you play this round?')}</legend>
				{#each RIVAL as r (r.is)}<label><input type="radio" name="rival" value={r.is} bind:group={big.who} /><span class="dot" style:--dot={r.dot}>{r.name}</span></label>{/each}
			</fieldset>
			<p class="quiet" role="status">{goal}</p>
			<div class="acts"><button class="go wide" disabled={!big.ready} onclick={() => big.go()}>{t('Begin')}</button></div>
			{#if !big.step}
				<fieldset class="pick three"><legend>{t('Your colour')}</legend>
					{#each [t('Red'), t('Green'), t('Blue')] as c, i (c)}<label><input type="radio" name="mine" value={i + 1} bind:group={big.color} /><span class="dot" style:--dot="var(--c{i + 1})">{c}</span></label>{/each}
				</fieldset>
			{/if}
			<p class={['between', short && 'wrong']} role={short ? 'alert' : undefined}><b>{short ? t('Not enough squares left. Erase some first.') : t('Squares left: {0}', big.left)}</b></p>
			{@render units()}
			<p class="quiet small">{!big.step ? t('This week everybody begins with this animal, on the website too: {0}. Change it as you like.', t(animalOf(big.week).name)) : big.land.some(Boolean) ? t('Everything that lived moved here in its own colour. Draw around it.') : t('Nothing was left alive. Draw a new world.')}</p>
		{:else if big.mode === 'think'}
			<h2>{big.who === 'pip' ? t('Pip is drawing…') : t('Beep is drawing…')}</h2>
			<p class="quiet" role="status">{goal}</p>
		{:else if big.mode === 'watch'}
			<h2>{t('Watching it play out')}</h2>
			<p class="quiet">{goal}</p>
			{@render life()}
			<div class="acts">
				{#if big.running}<button class="cancel wide" onclick={() => big.pause()}>{t('Pause it')}</button>{:else}<button class="go wide" onclick={() => big.play()}>{t('Go on')}</button>{/if}
				<button onclick={() => big.skip()}>{big.gen < big.now.gens / 2 ? t('Skip to half-time') : t('Skip to the end')}</button>
			</div>
		{:else if big.mode === 'half'}
			<h2>{t('Half-time')}</h2>
			<p role="status">{t('Add one pattern anywhere, or go on without.')}{big.who === 'world' ? '' : ' ' + (big.who === 'pip' ? t('Pip adds one too.') : t('Beep adds one too.'))}</p>
			{@render life()}
			<div class="acts"><button class="go wide" onclick={() => big.goOn()}>{big.extra.length ? t('Go on with it') : t('Go on')}</button></div>
			{@render units()}
		{:else}
			<div class={['verdict', big.won && 'won']} role="status"><h2>{title}</h2>
				{#if big.last}<p>{t('Your world is a continent now. Rounds won: {0} of {1}.', big.wins, STEPS.length)}</p>{/if}
				{#if prize}<p class="prizes">{#each prize as u (u.name)}<Rows rows={u.rows} size={54} />{/each}</p><p>{t('New pattern: {0}', prize.map((u) => t(u.name)).join(', '))}</p>{/if}
			</div>
			{@render life()}
			<div class="acts">{#if big.last}<button class="go wide" onclick={() => big.again()}>{t('New game')}</button>{:else}<button class="go wide" onclick={() => big.grow()}>{t('Grow the world')}</button>{/if}</div>
			{#if !big.last}<p class="quiet small">{t('The board doubles, whoever won, and everything alive moves on in its own colour.')}</p>{/if}
		{/if}
		{#if big.step && big.mode !== 'think' && !(big.last && big.mode === 'result')}<div class="acts"><button onclick={() => big.again()}>{t('New game')}</button></div>{/if}
	</div>
</div>
