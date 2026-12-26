<script lang="ts">
	// The twelve spirit animals and the gift of each in the city (tools/dukat-chain/cmd/dukat-wallet/page/guests.js).
	// The choice itself is made in the game, where the birth date is asked once and never kept.
	import { ANIMALS } from '#lib/animals.ts';
	import Scene from '#lib/ui/Scene.svelte';
	import { t } from '#lib/tongue.ts';

	const TOLD = $derived([
		[t('Rat'), t('Stores hold a tenth more.')],
		[t('Ox'), t('Fields give a tenth more.')],
		[t('Tiger'), t('Wolves stay away.')],
		[t('Rabbit'), t('Workers on foot are a tenth faster.')],
		[t('Dragon'), t('There is no dry wind.')],
		[t('Snake'), t('Tired companies rest half as long.')],
		[t('Horse'), t('Carts are a tenth faster.')],
		[t('Goat'), t('A feast lasts a day longer.')],
		[t('Monkey'), t('One more swap a day.')],
		[t('Rooster'), t('Builders are a tenth faster.')],
		[t('Dog'), t('There is half as much mischief.')],
		[t('Pig'), t('A feast costs a fifth less.')]
	]);
	let on = $state(-1);
</script>

<div class="head"><h1>{t('Spirit animals')}</h1><p>{t('Choose one of the twelve animals of the Chinese zodiac, and its gift counts in your city in every year. All are meant to be equally strong.')}</p></div>
<Scene name="parade" high={40} />
<ul class="herd">
	{#each ANIMALS as a, i (a)}
		<li class="block" onpointerenter={() => (on = i)} onpointerleave={() => (on = -1)}><Scene name={a} high={34} walks={on === i} /><h2>{TOLD[i][0]}</h2><p class="quiet">{TOLD[i][1]}</p></li>
	{/each}
</ul>
<div class="block row" style="margin-top:14px"><div><p>{t('You choose in Kocúrkovo, under your figure. The game asks for your birth date only to find your animal, and forgets it at once.')}</p></div><a class="button go" href="/world">{t('The Block Worlds')}</a></div>

<style>
	.herd {
		list-style: none;
		margin: 14px auto 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
		gap: 14px;
	}
	.herd li {
		padding: 14px 16px 18px;
	}
	h2 {
		margin-top: 10px;
		font-size: 1.35rem;
	}
</style>
