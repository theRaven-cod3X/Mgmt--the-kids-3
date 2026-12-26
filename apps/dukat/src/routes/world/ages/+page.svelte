<script lang="ts">
	// The six ages of the big world (tools/dukat-chain/realm/land.go) and what stands on a land (build.go).
	import { app } from '#lib/app.svelte.ts';
	import NoLand from '#lib/ui/NoLand.svelte';
	import { play } from '#lib/play.svelte.ts';
	import Scene from '#lib/ui/Scene.svelte';
	import { t } from '#lib/tongue.ts';
	import { until } from '#lib/words.ts';

	const NAMES = ['Highlands', 'Mainland', 'Wetlands', 'Islands', 'Atolls', 'Last peaks'];
	const AGES = $derived([t('Highlands'), t('Mainland'), t('Wetlands'), t('Islands'), t('Atolls'), t('Last peaks')]);
	const BUILDINGS = $derived([
		[t('Farm'), t('The land gives a quarter more.')],
		[t('Workshop'), t('Trips from here begin with 4 wood and 2 stone more.')],
		[t('Wall'), t('The camp stays awake about a month longer when the sea comes.')],
		[t('Watchtower'), t('On trips from here enemies notice you one square later.')],
		[t('Shrine'), t('Trips from here begin with one more heart.')]
	]);
	const waits = $derived(play.game?.realm?.waits);
	const realm = $derived(waits ? undefined : play.game?.realm);
	$effect(() => void play.readGame());
	const now = $derived(realm ? NAMES.indexOf(realm.age) : -1);
	let chosen = $state<number | null>(null);
	const at = $derived(chosen ?? Math.max(0, now));
</script>

<div class="head"><h1>{t('The rising sea')}</h1><p>{t('The ground of a world never changes, but the sea rises. So one map goes through six ages.')}</p></div>
<div class="set">
	<div class="block">
		<Scene name="ages" high={64} {at} />
		<fieldset class="pick three" style="margin-top:14px"><legend class="hush">{t('Choose an age')}</legend>
			{#each AGES as name, i (name)}<label><input type="radio" name="age" checked={at === i} onchange={() => (chosen = i)} /><span>{i + 1}. {name}{i === now ? ' · ' + t('Now') : ''}</span></label>{/each}</fieldset>
		{#if realm}<p class="quiet" style="margin-top:14px">{realm.nextAge ? t('This age of the world lasts {0} more. Then the sea is higher.', until(realm.nextAge, 0)) : t('This is the last age. The sea rises no further.')}</p>
		{:else if waits}<NoLand {waits} />
		{:else if app.look && play.game}<p class="quiet" style="margin-top:14px">{t('Your chain has no big world')}</p>{/if}
	</div>
	<div class="block"><h2>{t('What you can build on a land')}</h2>
		<dl class="facts wide" style="margin-top:14px">{#each BUILDINGS as [name, gives] (name)}<div><dt>{name}</dt><dd>{gives}</dd></div>{/each}</dl>
		<div class="acts" style="margin-top:18px"><a class="button go" href="/world">{t('Lanterntide')}</a></div></div>
</div>
