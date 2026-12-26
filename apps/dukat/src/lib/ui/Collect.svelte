<script lang="ts">
	// Coins that wait to be collected: the rewards of a stake, and what the wallet's worlds have earned.
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import { nice, nothing } from '#lib/words.ts';
	import Rich from './Rich.svelte';

	const rewards = $derived(app.look?.validators.filter((v) => v.mine && !nothing(v.rewards)) ?? []);
	const earned = $derived(play.game?.worlds.filter((w) => w.owner === app.me?.address && w.carries && !nothing(w.carries.earned)) ?? []);
	// What the worlds of this wallet have earned changes with the blocks.
	const block = $derived(app.look?.height);
	$effect(() => {
		if (block) void play.readGame();
	});
</script>

{#each rewards as v (v.operator)}
	<li class="block row"><div><p><Rich text={t('**{0} DUKT** in rewards wait at {1}.', nice(v.rewards), v.name)} /></p></div><button class="go" onclick={() => app.sign({ do: 'collect', validator: v.operator }, t('Collected'))}>{t('Collect')}</button></li>
{/each}
{#each earned as w (w.id)}
	<li class="block row"><div><p><Rich text={t('**{0} DUKT** earned by world {1}, for {2|payment|payments} it carried.', nice(w.carries?.earned), w.id.slice(0, 6), w.carries?.carried ?? 0)} /></p></div><button class="go" onclick={() => app.sign({ do: 'collect_world', world: w.id }, t('Collected'))}>{t('Collect')}</button></li>
{/each}
