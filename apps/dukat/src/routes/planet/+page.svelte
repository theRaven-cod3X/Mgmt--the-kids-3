<script lang="ts">
	// The planets that all validators grow, one after the other (docs/PLANET.md). An older chain has none, and this room says so.
	// The second view is the world of the day.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { bytes } from '#lib/board.ts';
	import { coins, nice, t } from '#lib/tongue.ts';
	import type { Planet } from '#lib/types.ts';
	import { count, day, square, until } from '#lib/words.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Today from '#lib/ui/Today.svelte';
	import Views from '#lib/ui/Views.svelte';

	const view = $derived(page.url.searchParams.get('view') === 'day' ? 'day' : 'planet');
	const SIDE = 512;
	/** A block, and with it a generation, takes about so many seconds. */
	const PACE = 5;
	let planet = $state.raw<Planet | null>(null);
	/** 0 is the one that grows. The others are finished. */
	let chosen = $state(0);
	let newest = $state(0);
	let wrong = $state('');
	let canvas: HTMLCanvasElement | undefined = $state();
	let frame: HTMLDivElement | undefined = $state();
	const height = $derived(app.look?.height);
	const race = $derived(planet?.race);

	/** The player's own worlds here, and which of them the picture points at now. */
	const mine = $derived(planet && app.me ? planet.planted.filter((w) => w.owner === app.me?.address) : []);
	let shown = $state('');
	const here = $derived(mine.find((w) => w.world === shown));
	function showMine() {
		shown = mine[(mine.findIndex((w) => w.world === shown) + 1) % mine.length].world;
		frame?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
	}

	// Once a block, and one question after the other.
	let asking = false;
	$effect(() => {
		if (!height || asking || document.hidden || view === 'day') return;
		asking = true;
		const number = chosen;
		wallet<Planet>('planet', { address: app.me?.address, number })
			.then((got) => {
				if (number !== chosen) return;
				[planet, wrong] = [got, ''];
				if (!number) newest = got.number;
			}, (e) => (wrong = whyNot(e)))
			.finally(() => (asking = false));
	});
	const at = $derived(planet?.number ? `${planet.number} ${planet.generation}` : null);
	$effect(() => {
		if (at === null || !canvas) return;
		const [on, number] = [canvas, chosen];
		wallet<{ points: string }>('planet_picture', { number }).then((got) => got.points && number === chosen && draw(on, bytes(got.points)), () => {}); // the words below say the rest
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

<div class="head"><h1>{t('Planet')}</h1><p>{view === 'day' ? t('The chain draws a new one each day, the same for everybody. It lives one generation a minute until midnight UTC. It costs nothing and belongs to nobody.') : t('One world that all validators grow together, one generation in each block. Nobody owns it.')}</p></div>
<div style="margin-bottom:16px"><Views label={t('View')} all={[{ is: 'planet', name: t('Planet') }, { is: 'day', name: t('The world of the day') }]} now={view} pick={(v) => void goto('/planet?view=' + v, { replace: true, reset: false })} /></div>

{#if !app.look}<NoChain />
{:else if view === 'day'}<Today />
{:else if wrong}<p class="wrong" role="alert">{wrong}</p>
{:else if planet && !planet.number}
	<div class="block"><h2>{t('Your chain has no planet yet')}</h2><p class="quiet" style="margin-top:8px">{t('A later version of the chain can bring it, if the members vote for it. Until then there is nothing to do in this room.')}</p></div>
{:else if planet}
	{#if newest > 1}
		<label style="display:block;margin-bottom:14px">{t('Planet')}
			<select bind:value={chosen}>
				<option value={0}>{t('Planet {0}, growing now', newest)}</option>
				{#each { length: newest - 1 }, i}<option value={newest - 1 - i}>{t('Planet {0}', newest - 1 - i)}</option>{/each}
			</select></label>
	{/if}
	<div class="block">
		{#if mine.length}
			<div class="acts"><button class="go" onclick={showMine}>{here && mine.length > 1 ? t('Show me the next one') : t('Show me my world')}</button></div>
			<p role="status" style="margin:12px 0 16px">{here ? t('World {0} was planted here at generation {1}. Since then it lives and changes with its neighbours.', here.world.slice(0, 6), here.generation) : ''}</p>
		{:else if app.me}<p class="quiet" style="margin-bottom:16px">{race ? t('None of your worlds lies here yet. New ones are planted when the planet grows.') : t('None of your worlds lies on this planet.')}</p>{/if}
		<div class="pointed" bind:this={frame}>
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas width={SIDE} height={SIDE} bind:this={canvas} role="img" aria-label={t('The brighter a place is, the more lives there.')}></canvas>
			{#if here}{#key here.world}<i class="here" aria-hidden="true" style:left="{(100 * (here.x + here.side / 2)) / planet.side}%" style:top="{(100 * (here.y + here.side / 2)) / planet.side}%" style:--side="{(100 * here.side) / planet.side}%"></i>{/key}{/if}
		</div>
		<p class="quiet small" style="margin:8px 0 16px">{t('The brighter a place is, the more lives there.')}</p>
		<h2>{t('Generation {0} of {1}', planet.generation, planet.readyAt)}</h2>
		<div class="bar" style="margin:12px 0" aria-hidden="true"><i class="fill" style:--w="{Math.min(100, (100 * planet.generation) / (planet.readyAt || 1))}%"></i></div>
		<p>{t('It has {0} squares now.', square(planet.side))} {planet.left ? t('Time until it is ready: about {0}.', until(planet.left * PACE, 0)) : t('It is ready and changes no more.')}</p>
		<p class="quiet small" style="margin-top:8px">{planet.left ? t('The next planet begins by itself as soon as this one is ready.') : t('Within a few minutes its land becomes a part of The Block Worlds. Everyone can walk on the first planet, and a ship goes to the later ones.')}</p>
	</div>
	{#if planet.left}
		<div class="block" style="margin-top:14px">{#if race}<Banner is="race" />{/if}<h2>{race ? t('The race for new ground') : t('Nobody looks for new ground now')}</h2>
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
		<Banner is="falsely" /><h2>{t('False drawings')}</h2>
		<p class="quiet">{t('Every validator checks the drawings of the others. The first false one is a warning. Each later one costs 5% of the stake of the validator that sent it.')}</p>
		<ul class="list" style="margin-top:12px">
			{#each planet.faults as f, i (i)}
				<li class="row"><div><p><b>{f.name}</b>{#if f.mine}{' · '}{t('yours')}{/if} · {t('{0} false, the last one on planet {1}', f.count, f.planet)}</p>
					{#if f.burned}<p class="quiet small">{t('It has lost {0}.', coins(f.burned))}</p>{/if}
					{#if f.topUpBy}<p class="wrong small">{t('Its own stake has to be back at 1,000 DUKT by {0}. Otherwise it may have to rest.', day(f.topUpBy))}</p>{/if}</div></li>
			{:else}<li class="quiet">{t('Nothing so far')}</li>{/each}
		</ul>
	</section>
	<section>
		<Banner is="planted" /><h2>{t('Whose worlds grow here')}</h2>
		<p class="quiet">{t('Worlds won against Pip are planted once they have settled. Their owners keep them as they are.')}</p>
		<ul class="list" style="margin-top:12px">
			{#each planet.planted as w (w.world)}
				<li class="row"><p><b>{t('World {0}', w.world.slice(0, 6))}</b> · {square(w.side)}{#if w.owner === app.me?.address}{' · '}{t('yours')}{/if}</p></li>
			{:else}<li class="quiet">{t('Nothing so far')}</li>{/each}
		</ul>
	</section>
{/if}

<style>
	.pointed {
		position: relative;
		width: min(100%, 512px);
	}
	/* The world itself can be smaller than a point of the picture, so a wide frame stands around it. */
	.here {
		position: absolute;
		width: max(var(--side), 28px);
		aspect-ratio: 1;
		translate: -50% -50%;
		border: 4px solid var(--word);
		outline: 3px solid var(--ink);
		animation: here 0.6s steps(4) 3;
	}
	@keyframes here {
		from {
			scale: 2.4;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.here {
			animation: none;
		}
	}
	canvas {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		image-rendering: pixelated;
		background: var(--well);
	}
</style>
