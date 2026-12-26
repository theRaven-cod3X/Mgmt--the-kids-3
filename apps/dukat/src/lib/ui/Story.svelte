<script lang="ts">
	// The keeper's log: the chapters that are open, and what opens the next one.
	import Banner from './Banner.svelte';
	import { play } from '#lib/play.svelte.ts';
	import { STORY } from '#lib/story.ts';
	import { day } from '#lib/words.ts';
	import { t } from '#lib/tongue.ts';

	const open = $derived(STORY.filter((c) => c.id in play.kept.story));
	const next = $derived(STORY.find((c) => !(c.id in play.kept.story)));
	/** The newest one is open to begin with. */
	const newest = $derived(open.toSorted((a, b) => play.kept.story[b.id] - play.kept.story[a.id] || STORY.indexOf(b) - STORY.indexOf(a))[0]?.id);
</script>

<section>
	<Banner is="book" /><div class="between"><h2>{t('The keeper’s log')}</h2><b class="quiet">{t('{0} of {1} chapters', open.length, STORY.length)}</b></div>
	<div class="list story">
		{#each open as c (c.id)}
			<details class="block" open={c.id === newest} name="story">
				<summary><h3>{t(c.name)}</h3><span class="quiet small">{day(play.kept.story[c.id] / 1000)}</span></summary>
				<p class="tale">{t(c.tells)}</p>
				<p class="quiet">{t(c.means)}</p>
			</details>
		{/each}
		{#if next}<div class="block shut"><h3>{t('The next page is blank')}</h3><p class="quiet">{t(next.until)}</p></div>{/if}
	</div>
</section>
