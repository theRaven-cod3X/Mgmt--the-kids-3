<script lang="ts">
	// The next few quests worth a try.
	import { play } from '#lib/play.svelte.ts';
	import { t, units } from '#lib/tongue.ts';
	let { n = 3 }: { n?: number } = $props();
	// One of each chapter first, so there is a choice of what to do.
	const list = $derived.by(() => {
		const firsts = play.chapters.map((c) => c[0]);
		const rest = play.chapters.flatMap((c) => c.slice(1));
		return [...firsts, ...rest].slice(0, n);
	});
</script>

<ul class="next" style:--n={n}>
	{#each list as q (q.id)}<li><a class="block" href={q.at}><b>{t(q.name)}</b><span class="quiet">{t(q.how)}</span><span class="xp">{units('+' + q.xp + ' XP')}</span></a></li>{/each}
</ul>
