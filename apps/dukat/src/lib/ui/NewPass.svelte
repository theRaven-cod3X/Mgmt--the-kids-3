<script lang="ts">
	// A new passphrase, typed twice, or four words that chance picks. The words are shown, because they go on paper.
	import { wallet } from '#lib/api.ts';
	import { t } from '#lib/tongue.ts';

	let { value = $bindable(), again = $bindable(), label }: { value: string; again: string; label: string } = $props();
	let words = $state('');
	const given = $derived(words !== '' && value === words);
	async function pick() {
		words = value = (await wallet<{ passphrase: string }>('four_words')).passphrase;
		again = '';
	}
</script>

<label>{label}{#if !given}<small>{t('It locks all wallets on this computer. At least 12 characters. It cannot replace the 24 words.')}</small>{/if}
	<input type={given ? 'text' : 'password'} bind:value required autocomplete="off" spellcheck="false" autocapitalize="none" />
</label>
<p><button type="button" class="raised" onclick={pick}>{t('Give me four words')}</button></p>
{#if given}<p class="note" role="status">{t('Write these four words down. They are your passphrase, and not the 24 words of a wallet.')}</p>{/if}
<label>{t('The same passphrase again')}<input type="password" bind:value={again} required autocomplete="off" /></label>
