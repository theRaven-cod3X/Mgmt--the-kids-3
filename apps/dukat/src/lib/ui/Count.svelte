<script lang="ts">
	// A few numbers as bars, side by side.
	let { rows, of }: { rows: { name: string; n: number; look: 'yes' | 'no' | 'abstain' }[]; of: number } = $props();
</script>

<div class="count">
	{#each rows as r (r.name)}
		<span>{r.name}</span><i class={r.look} style:--w="{of ? (100 * r.n) / of : 0}%"></i><b>{r.n}</b>
	{/each}
</div>
