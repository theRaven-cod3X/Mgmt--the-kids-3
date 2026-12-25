<script lang="ts">
	// The one planet that all validators grow (docs/PLANET.md, once the chain brings it). An older chain has none, and this room says so.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { bytes } from '#lib/board.ts';
	import { nice, t } from '#lib/tongue.ts';
	import type { Planet } from '#lib/types.ts';
	import { count, square, until } from '#lib/words.ts';
	import NoChain from '#lib/ui/NoChain.svelte';

	const SIDE = 512;
	/** A block, and with it a generation, takes about so many seconds. */
	const PACE = 5;
	let planet = $state.raw<Planet | null>(null);
	let wrong = $state('');
	let canvas: HTMLCanvasElement | undefined = $state();
	const height = $derived(app.look?.height);
	const race = $derived(planet?.race);

	// Once a block, and one question after the other.
	let asking = false;
	$effect(() => {
		if (!height || asking || document.hidden) return;
		asking = true;
		wallet<Planet>('planet')
			.then((got) => ([planet, wrong] = [got, '']), (e) => (wrong = whyNot(e)))
			.finally(() => (asking = false));
	});
	const at = $derived(planet?.number ? planet.generation : null);
	$effect(() => {
		if (at === null || !canvas) return;
		const on = canvas;
		wallet<{ points: string }>('planet_picture').then((got) => got.points && draw(on, bytes(got.points)), () => {}); // the words below say the rest
	});
	/** The more lives in a place, the stronger its colour. The picture shows life and no land: what the finished planet looks like is not settled. */
	function draw(on: HTMLCanvasElement, points: Uint8Array) {
		const ctx = on.getContext('2d');
		if (!ctx) return;
		const colour = parseInt(getComputedStyle(on).getPropertyValue('--c3').trim().slice(1), 16);
		const image = ctx.createImageData(SIDE, SIDE);
		// Young boards live thinly, so the fullest place gives the measure.
		const most = points.reduce((a, b) => Math.max(a, b), 1);
		points.forEach((p, i) => image.data.set([colour >> 16, (colour >> 8) & 255, colour & 255, p && 40 + (215 * p) / most], i * 4));
		ctx.putImageData(image, 0, 0);
	}
</script>

<div class="head"><h1>{t('Planet')}</h1><p>{t('One world that all validators grow together, one generation in each block. Nobody owns it.')}</p></div>

{#if !app.look}<NoChain />
{:else if wrong}<p class="wrong" role="alert">{wrong}</p>
{:else if planet && !planet.number}
	<div class="block"><h2>{t('Your chain has no planet yet')}</h2><p class="quiet" style="margin-top:8px">{t('A later version of the chain can bring it, if the members vote for it. Until then there is nothing to do in this room.')}</p></div>
{:else if planet}
	<div class="block">
		<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
		<canvas width={SIDE} height={SIDE} bind:this={canvas} role="img" aria-label={t('The brighter a place is, the more lives there.')}></canvas>
		<p class="quiet small" style="margin:8px 0 16px">{t('The brighter a place is, the more lives there.')}</p>
		<h2>{t('Generation {0} of {1}', planet.generation, planet.readyAt)}</h2>
		<div class="bar" style="margin:12px 0" aria-hidden="true"><i class="fill" style:--w="{Math.min(100, (100 * planet.generation) / (planet.readyAt || 1))}%"></i></div>
		<p>{t('It has {0} squares now.', square(planet.side))} {planet.left ? t('Time until it is ready: about {0}.', until(planet.left * PACE, 0)) : t('It is ready and changes no more.')}</p>
	</div>
	{#if planet.left}
		<div class="block" style="margin-top:14px"><h2>{race ? t('The race for new ground') : t('Nobody looks for new ground now')}</h2>
			{#if race}<p style="margin-top:8px">{race.won ? t('A validator has found the drawing.') : t('The validators’ computers look for a drawing that still develops in generation {0}.', race.target)} {t('At generation {0} the planet grows to {1} squares.', race.until, square(race.side))}</p>{/if}
		</div>
	{/if}
	<section>
		<h2>{t('Who found which ground')}</h2>
		<ul class="list" style="margin-top:12px">
			{#each planet.grounds as g (g.side)}
				<li class="row"><div><p><b>{square(g.side)}</b> · {g.name || t('Nobody found one in time, so the chain drew it')}</p>
					{#if g.name}<p class="quiet small">{g.paid ? t('{0} DUKT from the contributor pool', nice(g.paid)) : t('The contributor pool was empty, so it paid nothing.')}</p>{/if}</div></li>
			{:else}<li class="quiet">{t('Nothing so far')}</li>{/each}
		</ul>
	</section>
	<section>
		<h2>{t('Whose worlds grow here')}</h2>
		<p class="quiet">{t('Worlds won against Pip are planted once they have settled. Their owners keep them as they are.')}</p>
		<ul class="list" style="margin-top:12px">
			{#each planet.planted as w (w.world)}
				<li class="row"><p><b>{t('World {0}', w.world.slice(0, 6))}</b> · {square(w.side)}{#if w.owner === app.me?.address} · {t('yours')}{/if}</p></li>
			{:else}<li class="quiet">{t('Nothing so far')}</li>{/each}
		</ul>
	</section>
{/if}

<style>
	canvas {
		display: block;
		width: min(100%, 512px);
		aspect-ratio: 1;
		image-rendering: pixelated;
		background: var(--well);
	}
</style>
