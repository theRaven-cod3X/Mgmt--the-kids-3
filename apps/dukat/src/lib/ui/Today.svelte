<script lang="ts">
	// The world of the day and the pick before noon (docs/WORLD-OF-THE-DAY.md). The pick is kept on this computer only: nothing is signed or sent.
	import { wallet, whyNot } from '#lib/api.ts';
	import { paint } from '#lib/board.ts';
	import { isOpen, isOver, lastPicked, midnight, most, noon, pick, picks, PICKS, stands } from '#lib/day.ts';
	import { count, date, t } from '#lib/tongue.ts';
	import type { Day } from '#lib/types.ts';

	const NAMES = [t('Red'), t('Green'), t('Blue')];
	const FRAME = 120; // milliseconds for a picture of the film
	let day = $state.raw<Day | null>(null);
	let last = $state.raw<Day | null>(null); // the last day before it with a pick
	let mine = $state.raw(picks());
	let film = $state.raw<string[] | null>(null);
	let at = $state(0);
	let wrong = $state('');
	let lost = $state(false);
	let canvas: HTMLCanvasElement | undefined = $state();

	const ask = (number: number, film = false) => wallet<Day>('today', { day: number, film });
	/** Asks for a day. A step to a day on which the chain stood still goes on to the one after it. */
	async function show(number: number, step = 0) {
		film = null;
		for (let n = number; ; n += step) {
			try {
				day = await ask(n);
				wrong = '';
				break;
			} catch (e) {
				if (step && day && n > day.first && n < day.newest) continue;
				if (!day) wrong = whyNot(e);
				return;
			}
		}
		const back = day.number === day.newest ? lastPicked(mine, day.number) : 0;
		if (!back) last = null;
		else if (last?.number !== back) last = await ask(back).catch(() => null);
	}
	$effect(() => {
		void show(0);
		const clock = setInterval(() => !document.hidden && !film && (!day || day.number === day.newest) && void show(0), 60_000);
		return () => clearInterval(clock);
	});
	async function watch() {
		if (film || !day) return void (film = null);
		const got = await ask(day.number, true).catch(() => null);
		at = 0;
		film = got?.film ?? null;
	}
	$effect(() => {
		if (!film) return;
		const clock = setInterval(() => (film && at < film.length - 1 ? at++ : (film = null)), FRAME);
		return () => clearInterval(clock);
	});
	$effect(() => {
		const board = film ? film[at] : day?.board;
		if (canvas && day && board) paint(canvas, day.side, (i) => Number(board[i]));
	});

	const chosen = $derived((day && mine[day.number]) || 0);
	const now = $derived(day && stands(day, chosen));
	const clock = (then: Date) => date(then, { hour: '2-digit', minute: '2-digit' });
	const named = (d: Day) => most(d).map((c) => NAMES[c - 1]).join(' · ') || '–';
	const verdict = (d: Day, colour: number) => t('Your pick: {0}.', NAMES[colour - 1]) + ' ' + t('Most squares at midnight: {0}.', named(d)) + ' ' + (stands(d, colour) === 'right' ? t('You were right.') : t('Not this time.'));
	function choose(colour: number) {
		if (!day || !isOpen(day)) return;
		lost = !pick(day.number, colour);
		mine = picks();
	}
</script>

{#if wrong}<p class="wrong" role="alert">{wrong}</p>
{:else if day}
	<div class="block day">
		<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
		<canvas width="512" height="512" bind:this={canvas} role="img" aria-label={t('The world of the day')}></canvas>
		<div>
			<h2>{date(new Date(day.number * 86_400_000), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
			<p style="margin-top:8px">{t('Generation {0} of {1}', day.generation, day.generations)}</p>
			<ul class="alive">{#each PICKS as c (c)}<li class="dot" style:--dot="var(--c{c})">{NAMES[c - 1]}: {count(day.alive[c - 1])}</li>{/each}</ul>
			{#if day.settled}<p class="quiet small">{t('Since generation {0} it only repeats itself.', day.settled)}</p>{/if}
			<div class="acts" style="margin-top:14px"><button type="button" onclick={watch}>{film ? t('Stop') : t('Watch it from midnight')}</button></div>
			<div class="acts" style="margin-top:8px">
				<button type="button" disabled={day.number <= day.first} onclick={() => show(day!.number - 1, -1)}>{t('Day before')}</button>
				<button type="button" disabled={day.number >= day.newest} onclick={() => show(day!.number + 1, 1)}>{t('Day after')}</button>
			</div>
		</div>
	</div>
	<div class="block choice">
		{#if last}<p>{date(new Date(last.number * 86_400_000), { day: 'numeric', month: 'long', timeZone: 'UTC' })}: {verdict(last, mine[last.number])}</p>{/if}
		{#if !isOver(day) || chosen}
			<fieldset class="pick three"><legend>{t('Which colour will have the most squares at midnight?')}</legend>
				{#each PICKS as c (c)}<label><input type="radio" name="day-pick" value={c} checked={chosen === c} disabled={!isOpen(day)} onchange={() => choose(c)} /><span class="dot" style:--dot="var(--c{c})">{NAMES[c - 1]}</span></label>{/each}
			</fieldset>
		{/if}
		<p role="status">
			{#if lost}{t('This computer keeps nothing, so your pick is lost.')}
			{:else if now === 'right' || now === 'wrong'}{verdict(day, chosen)}
			{:else if now === 'none'}{t('Most squares at midnight: {0}.', named(day))} {t('You did not pick that day.')}
			{:else}
				{#if now === 'late'}{t('Picking has ended for today. You can pick again in the next world.')}
				{:else}{#if chosen}{t('Your pick: {0}.', NAMES[chosen - 1])}{' '}{/if}{#if isOpen(day)}{t('You can choose until noon UTC, {0} on your clock.', clock(noon(day.number)))}{/if}{/if}
				{t('The day ends at midnight UTC, {0} on your clock.', clock(midnight(day.number)))}
			{/if}
		</p>
		<p class="quiet small">{t('Your pick stays on this computer. It costs nothing, wins nothing and is sent to nobody.')}</p>
	</div>
{/if}

<style>
	.day {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
		gap: 20px;
		align-items: center;
	}
	canvas {
		display: block;
		width: min(100%, 512px);
		aspect-ratio: 1;
		image-rendering: pixelated;
		background: var(--well);
	}
	.alive {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin: 8px 0;
		padding: 0;
		list-style: none;
	}
	.alive li {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.choice {
		display: grid;
		gap: 12px;
		margin-top: 14px;
	}
	.choice input:disabled + span {
		opacity: 0.6;
		cursor: default;
	}
	.choice input:disabled:checked + span {
		opacity: 1;
	}
</style>
