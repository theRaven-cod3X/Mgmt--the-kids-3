<script lang="ts" module>
	export type Kind = 'PoS' | 'PoW' | 'PoG' | 'ZK';
	const LONG: Record<Kind, string> = { PoS: 'Proof of Stake', PoW: 'Proof of Work', PoG: 'Proof of Game', ZK: 'Zero knowledge' };
</script>

<script lang="ts">
	// Which kind of proof a work is, in its own colour. The names are the same in every language.
	let { is, long = false }: { is: Kind; long?: boolean } = $props();
</script>

<span class="proof {is.toLowerCase()}" lang="en" dir="ltr">{long ? LONG[is] : is}</span>
