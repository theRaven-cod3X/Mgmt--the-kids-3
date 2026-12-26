<script lang="ts">
	// Somebody without a wallet makes one here, or brings one back.
	import { t } from '#lib/tongue.ts';
	import Scene from './Scene.svelte';
	import Banner from './Banner.svelte';
	import NewWallet from './NewWallet.svelte';
	let open = $state<'' | 'new' | 'old'>('');
</script>

<div class="land"><Scene name="sky" high={50} over /><h1>{t('Welcome')}</h1></div>
<div class="head"><p>{t('Here you make a wallet, stake, vote, play against Pip and run a validator of the dukát practice chain. All coins are test coins.')} <b>{t('This app is for adults.')}</b></p></div>
<div class="cols">
	<div class="block"><Banner is="paper" /><h2>{t('A new wallet')}</h2><p class="quiet" style="margin:8px 0 16px">{t('You write 24 secret words on paper. They are the wallet.')}</p><button class="go" onclick={() => (open = 'new')}>{t('Make a wallet')}</button></div>
	<div class="block"><Banner is="keys" /><h2>{t('One you have')}</h2><p class="quiet" style="margin:8px 0 16px">{t('Its 24 words bring it back on this computer.')}</p><button onclick={() => (open = 'old')}>{t('Bring it back')}</button></div>
</div>
{#if open}<NewWallet how={open} onclose={() => (open = '')} />{/if}
