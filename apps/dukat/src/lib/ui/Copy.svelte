<script lang="ts">
	import { t } from '#lib/tongue.ts';
	let { text, label = t('Copy') }: { text: string; label?: string } = $props();
	let done = $state(false);
	let wrong = $state(false);
	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			done = true;
		} catch {
			wrong = true;
		}
		setTimeout(() => (done = wrong = false), 1600);
	}
</script>

<button type="button" onclick={copy}><span aria-live="polite">{done ? t('Copied') : wrong ? t('Select it and press Ctrl+C') : label}</span></button>
