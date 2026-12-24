<script lang="ts">
	// A sentence whose **important part** is bold, so a translation can put it where it belongs.
	let { text }: { text: string } = $props();
</script>

{#each text.split('**') as part, i (i)}{#if i % 2}<b>{part}</b>{:else}{part}{/if}{/each}
