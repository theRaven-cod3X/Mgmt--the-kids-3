<script lang="ts">
	// The keeper's log: the chapters that are open, and what opens the next one.
	import { play } from '#lib/play.svelte.ts';
	import { STORY } from '#lib/story.ts';
	import { day } from '#lib/words.ts';

	const open = $derived(STORY.filter((c) => c.id in play.kept.story));
	const next = $derived(STORY.find((c) => !(c.id in play.kept.story)));
	/** The newest one is open to begin with. */
	const newest = $derived(open.toSorted((a, b) => play.kept.story[b.id] - play.kept.story[a.id] || STORY.indexOf(b) - STORY.indexOf(a))[0]?.id);
</script>

<section>
	<div class="between"><h2>The keeper’s log</h2><b class="quiet">{open.length} of {STORY.length} chapters</b></div>
	<div class="list story">
		{#each open as c (c.id)}
			<details class="block" open={c.id === newest} name="story">
				<summary><h3>{c.name}</h3><span class="quiet small">{day(play.kept.story[c.id] / 1000)}</span></summary>
				<p class="tale">{c.tells}</p>
				<p class="quiet">{c.means}</p>
			</details>
		{/each}
		{#if next}<div class="block shut"><h3>The next page is blank</h3><p class="quiet">{next.until}</p></div>{/if}
	</div>
</section>
