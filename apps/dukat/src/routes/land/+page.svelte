<script lang="ts">
	import { page } from '$app/state';
	import { landMake, landSave, whyNot } from '#lib/api.ts';
	import { draw, INKS, shares } from '#lib/land.ts';
	import { play } from '#lib/play.svelte.ts';
	import type { Land, Recipe } from '#lib/types.ts';
	import { plural, square } from '#lib/words.ts';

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

	let land = $state.raw<Land | null>(null);
	let living = $state(true);
	let said = $state('');
	let wrong = $state('');
	let canvas = $state<HTMLCanvasElement>();
	let latest = 0;

	async function make() {
		const mine = ++latest;
		said = wrong = '';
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
	async function save() {
		if (!land) return;
		said = wrong = '';
		try {
			said = 'Saved as ' + (await landSave({ seed: land.seed, side: land.side, kind: land.kind }));
			play.did('land');
		} catch (e) {
			wrong = whyNot(e);
		}
	}
	const parts = $derived(land ? shares(land) : []);
</script>

<div class="head"><h1>World maker</h1>
	<p>Here the Game of Life makes the land: where there was much life, mountains rise. The same seed gives the same land on every computer. Nothing here goes to the chain.</p>
</div>

<div class="life">
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<div><canvas bind:this={canvas} width="128" height="128" role="img" aria-label={land ? `The land “${land.seed}”, with ${plural(land.islands, 'island', 'islands')}` : 'The land'}></canvas>
		{#if land}<p class="generation" role="status" style="margin-top:8px">“{land.seed}” · {square(land.side)} · {plural(land.islands, 'piece of land', 'pieces of land')}</p>{/if}
	</div>
	<div class="tools">
		<form onsubmit={(e) => { e.preventDefault(); void make(); }} style="display:grid;gap:12px">
			<label>Seed<small>Any words or numbers</small><input bind:value={recipe.seed} required maxlength="100" autocomplete="off" spellcheck="false" /></label>
			<div class="acts"><button class="go">Make it</button><button type="button" onclick={() => { recipe.seed = lot(); void make(); }}>Another one</button></div>
		</form>
		<fieldset class="pick three"><legend>Shape</legend>
			{#each [['islands', 'Islands'], ['mainland', 'Mainland'], ['highlands', 'Highlands']] as [is, says] (is)}<label><input type="radio" name="kind" value={is} bind:group={recipe.kind} /><span>{says}</span></label>{/each}
		</fieldset>
		<label>Size<select bind:value={recipe.side}>{#each [64, 128, 256] as s (s)}<option value={s}>{square(s)}</option>{/each}</select></label>
		<label class="tick"><input type="checkbox" bind:checked={living} /><span>Show who lives there<small style="display:block">What is still alive after 200 generations, in pink</small></span></label>
		{#if land}<ul class="ground">{#each land.tile_names as name, i (name)}{#if parts[i]}<li><i style:background={INKS[i]}></i>{name[0].toUpperCase() + name.slice(1)}<b>{parts[i]}%</b></li>{/if}{/each}</ul>{/if}
		<div class="acts"><button disabled={!land} onclick={save}>Save for Godot</button></div>
		{#if said}<p class="quiet small" role="status" style="overflow-wrap:anywhere">{said}</p>{/if}
		{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
	</div>
</div>
