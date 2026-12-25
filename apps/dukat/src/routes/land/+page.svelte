<script lang="ts">
	import { page } from '$app/state';
	import { landMake, landSave, planetSave, whyNot } from '#lib/api.ts';
	import { bytes } from '#lib/board.ts';
	import { draw, farApart, INKS, shares, TILES } from '#lib/land.ts';
	import { continents, PLANET, planetView } from '#lib/planet-map.js';
	import { play } from '#lib/play.svelte.ts';
	import type { Land, Recipe } from '#lib/types.ts';
	import { t } from '#lib/tongue.ts';
	import { square } from '#lib/words.ts';

	const WORDS = ['Amber', 'Beaver', 'Comet', 'Dune', 'Ember', 'Fern', 'Glider', 'Harbour', 'Island', 'Juniper', 'Kite', 'Lantern', 'Meadow', 'North', 'Otter', 'Pulsar', 'Quartz', 'River', 'Star', 'Tulip', 'Valley', 'Willow'];
	const lot = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]} ${WORDS[Math.floor(Math.random() * WORDS.length)]} ${1 + Math.floor(Math.random() * 999)}`;
	const KEEP = 'dukat-land';
	const kept = (): Partial<Recipe> => {
		try {
			return JSON.parse(localStorage.getItem(KEEP) ?? '{}');
		} catch {
			return {};
		}
	};
	const before = kept();
	const recipe = $state<Recipe>({ seed: page.url.searchParams.get('seed') || before.seed || lot(), side: before.side ?? 128, kind: before.kind ?? 'islands' });

	/** A planet has continents in place of a shape. */
	let many = $state(true);
	const isPlanet = $derived(recipe.side === PLANET);
	let shown = $state.raw<import('#lib/planet-map.js').Shown | null>(null);
	let globe = $state<HTMLElement>();
	let planet = $state('');

	let land = $state.raw<Land | null>(null);
	let living = $state(true);
	let said = $state('');
	let wrong = $state('');
	let canvas = $state<HTMLCanvasElement>();
	let latest = 0;

	async function make() {
		const mine = ++latest;
		said = wrong = '';
		if (isPlanet) {
			planet = recipe.seed.trim();
			localStorage.setItem(KEEP, JSON.stringify(recipe));
			return;
		}
		try {
			const made = await landMake($state.snapshot(recipe));
			if (mine !== latest) return;
			land = made;
			if (/^[0-9a-f]{64}$/.test(made.seed) && !play.kept.done.homeland) play.did('homeland');
			localStorage.setItem(KEEP, JSON.stringify(recipe));
		} catch (e) {
			if (mine === latest) wrong = whyNot(e);
		}
	}
	// The size and the shape show at once. A seed waits until it is written.
	$effect(() => {
		void [recipe.side, recipe.kind];
		void make();
	});
	$effect(() => {
		if (land && canvas) draw(canvas, land, living);
	});
	$effect(() => {
		if (!isPlanet || !globe || !planet) return;
		const map = planetView({
			t: (text) => t(text),
			seed: planet,
			calm: true,
			label: t('The planet “{0}”', planet),
			button: (sign, press) => {
				const key = document.createElement('button');
				key.type = 'button';
				key.textContent = sign;
				key.addEventListener('click', press);
				return key;
			},
			onShow: (now) => {
				shown = now;
				said = wrong = '';
			}
		});
		globe.replaceChildren(map.el);
		return () => {
			map.stop();
			shown = null;
		};
	});
	function another() {
		recipe.seed = isPlanet ? farApart(lot, many) : lot();
		void make();
	}
	async function save() {
		if (isPlanet ? !shown : !land) return;
		said = wrong = '';
		try {
			if (isPlanet && shown) said = t('Saved as {0}', await planetSave({ ...shown, tiles: [...shown.tiles], heights: [...shown.heights] }));
			else if (land) said = t('Saved as {0}', await landSave({ seed: land.seed, side: land.side, kind: land.kind }));
			play.did('land');
		} catch (e) {
			wrong = whyNot(e);
		}
	}
	const parts = $derived(isPlanet ? (shown ? shares(shown.tiles) : []) : land ? shares(bytes(land.tiles)) : []);
</script>

<div class="head"><h1>{t('World maker')}</h1>
	<p>{t('Here the Game of Life makes the land: where there was much life, mountains rise. The biggest size is a whole planet, where oceans part the continents. The same seed gives the same land on every computer. Nothing here goes to the chain.')}</p>
</div>

<div class="life">
	{#if isPlanet}
		<div><div class="globe" bind:this={globe}></div>
			{#if shown}<p class="generation" role="status" style="margin-top:8px"><bdi>{shown.seed}</bdi> · {square(PLANET)} · {t('{0|continent|continents}', continents(shown.seed).length)}<br /><small>{shown.step === 1 ? t('Each point is one square.') : t('Each point stands for {0} squares.', square(shown.step))} {t('The corner is at {0} · {1}.', shown.x, shown.y)}</small></p>{/if}
		</div>
	{:else}
		<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
		<div><canvas bind:this={canvas} width="128" height="128" role="img" aria-label={land ? t('The land “{0}”', land.seed) : t('The land')}></canvas>
			{#if land}<p class="generation" role="status" style="margin-top:8px"><bdi>{land.seed}</bdi> · {square(land.side)} · {t('{0|piece of land|pieces of land}', land.islands)}</p>{/if}
		</div>
	{/if}
	<div class="tools">
		<form onsubmit={(e) => { e.preventDefault(); void make(); }} style="display:grid;gap:12px">
			<label>{t('Seed')}<small>{t('Any words or numbers')}</small><input bind:value={recipe.seed} required maxlength="100" autocomplete="off" spellcheck="false" /></label>
			<div class="acts"><button class="go">{t('Make it')}</button><button type="button" onclick={another}>{t('Another one')}</button></div>
		</form>
		{#if isPlanet}
			<fieldset class="pick"><legend>{t('Another one has')}</legend>
				{#each [[false, t('Few continents')], [true, t('Many')]] as [is, says] (says)}<label><input type="radio" name="many" value={is} bind:group={many} /><span>{says}</span></label>{/each}
			</fieldset>
		{:else}
			<fieldset class="pick three"><legend>{t('Shape')}</legend>
				{#each [['islands', t('Islands')], ['mainland', t('Mainland')], ['highlands', t('Highlands')]] as [is, says] (is)}<label><input type="radio" name="kind" value={is} bind:group={recipe.kind} /><span>{says}</span></label>{/each}
			</fieldset>
		{/if}
		<label>{t('Size')}<select bind:value={recipe.side}>{#each [64, 128, 256] as s (s)}<option value={s}>{square(s)}</option>{/each}<option value={PLANET}>{t('{0}, a planet', square(PLANET))}</option></select></label>
		{#if !isPlanet}<label class="tick"><input type="checkbox" bind:checked={living} /><span>{t('Show who lives there')}<small style="display:block">{t('What is still alive after 200 generations, in pink')}</small></span></label>{:else}<p class="quiet small">{t('Press the map to look closer, down to single squares. The seed “Pip” gives the big world of a new chain.')}</p>{/if}
		{#if parts.length}<ul class="ground">{#each TILES as name, i (name)}{#if parts[i]}<li><i style:background={INKS[i]}></i>{t(name)}<b>{parts[i]}%</b></li>{/if}{/each}</ul>{/if}
		<div class="acts"><button disabled={isPlanet ? !shown : !land} onclick={save}>{isPlanet ? t('Save this map for Godot') : t('Save for Godot')}</button></div>
		{#if said}<p class="quiet small" role="status" style="overflow-wrap:anywhere">{said}</p>{/if}
		{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
	</div>
</div>
