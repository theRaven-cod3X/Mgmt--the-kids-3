<script lang="ts" generics="T extends string">
	// Switches between the ways to look at one room. The arrow keys switch too.
	type Props = { all: { is: T; name: string }[]; now: T; label: string; pick: (view: T) => void };
	let { all, now, label, pick }: Props = $props();
</script>

<fieldset class="views" aria-label={label}>
	{#each all as v (v.is)}<label><input type="radio" name={label} value={v.is} checked={now === v.is} onchange={() => pick(v.is)} /><span>{v.name}</span></label>{/each}
</fieldset>
