<script lang="ts" module>
	export type Part = { name: string; size: number; says: string; ink: string };
</script>

<script lang="ts">
	// How one sum is shared: a bar in pieces, and under it who gets which.
	let { parts }: { parts: Part[] } = $props();
	const some = $derived(parts.filter((p) => p.size > 0));
</script>

<div class="parts" aria-hidden="true">{#each some as p (p.name)}<i style:flex={p.size} style:background={p.ink}></i>{/each}</div>
<dl class="lines">{#each parts as p (p.name)}<div><dt><i style:background={p.ink}></i>{p.name}</dt><dd>{p.says}</dd></div>{/each}</dl>
