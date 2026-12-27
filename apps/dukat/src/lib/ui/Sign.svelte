<script lang="ts">
	// Every transaction goes through here: unlock, read what it does and costs, sign, wait for the block.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import coin from '$art/coin.png';
	import Dialog from './Dialog.svelte';
	import { coins, exact, heard, t } from '#lib/tongue.ts';

	const s = $derived(app.signing);
	let passphrase = $state('');
	let wrong = $state('');

	async function unlock(e: SubmitEvent) {
		e.preventDefault();
		wrong = '';
		try {
			await wallet('unlock', { passphrase });
			await app.write();
		} catch (x) {
			wrong = whyNot(x);
		} finally {
			passphrase = '';
		}
	}
</script>

{#if s}
	<Dialog
		is={s.stage === 'landed' ? 'stands' : s.stage === 'failed' ? 'nope' : s.stage === 'locked' ? 'unlock' : s.stage === 'sending' ? 'letter' : s.stage === 'writing' ? 'time' : 'paper'}
		title={s.stage === 'landed' ? s.title : s.stage === 'failed' ? t('Not done') : s.stage === 'locked' ? t('Unlock your wallets') : s.stage === 'sending' ? t('On its way') : s.stage === 'writing' ? t('One moment') : s.draft?.nameless ? t('Open my ballot') : t('Sign this?')}
		stay={s.stage === 'sending'}
		onclose={() => app.endSigning()}
	>
		{#if s.stage === 'locked'}
			<form onsubmit={unlock}>
				<label>{t('Passphrase')}<small>{t('The one that locks the wallets on this computer. They stay open until 10 minutes pass without a signature.')}</small>
					<!-- svelte-ignore a11y_autofocus -->
					<input type="password" bind:value={passphrase} required autofocus autocomplete="off" />
				</label>
				{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
				<div class="acts two"><button type="button" class="cancel" onclick={() => app.endSigning()}>{t('Cancel')}</button><button class="go">{t('Unlock')}</button></div>
			</form>
		{:else if s.stage === 'writing'}
			<p class="quiet" role="status">{t('Working out what it costs…')}</p>
		{:else if s.stage === 'review' && s.draft}
			{#each s.draft.does as does, i (i)}<p class="does">{heard(does)}</p>{/each}
			{#if s.draft.warning}<p class="wrong" role="alert">{heard(s.draft.warning + '.')}</p>{/if}
			<dl class="facts">
				{#if !s.draft.nameless}<div><dt>{t('From')}</dt><dd>{app.me?.name}<br /><span class="quiet small">{s.draft.from}</span></dd></div>{/if}
				<div><dt>{t('Fee, at most')}</dt><dd>{coins(s.draft.fee)}{#if coins(s.draft.fee) !== exact(s.draft.fee)}<br /><span class="quiet small">{exact(s.draft.fee)}</span>{/if}{#if s.draft.free}<br /><span class="quiet small">{t('The treasury pays it for you, because democracy is free here.')}</span>{/if}</dd></div>
				<div><dt>{t('Chain')}</dt><dd>{t('{0}, test coins', s.draft.chainId)}</dd></div>
			</dl>
			<div class="acts two"><button type="button" class="cancel" onclick={() => app.endSigning()}>{s.draft.nameless ? t('Cancel') : t('Do not sign')}</button><button class="go" onclick={() => app.send()}>{s.draft.nameless ? t('Send') : t('Sign and send')}</button></div>
		{:else if s.stage === 'sending'}
			<div class="told waiting"><img src={coin} alt="" /><p class="quiet" role="status">{t('The next block takes about two seconds.')}</p></div>
		{:else}
			<div class="told">
				{#if s.stage === 'landed'}
					<img src={coin} alt="" />
					{#if s.words}<p>{s.words}</p>{/if}
					<p class="quiet">{t(s.draft?.free ? 'It is in block {0}. The network’s fee was at most {1}, and the treasury paid it.' : 'It is in block {0}. The network’s fee was at most {1}.', s.landed?.height ?? 0, coins(s.landed?.fee))}</p>
				{:else}
					<p role="alert">{s.words}</p>
				{/if}
			</div>
			<!-- svelte-ignore a11y_autofocus -->
			<div class="acts one"><button class="go" autofocus onclick={() => app.endSigning()}>{t('Done')}</button></div>
		{/if}
	</Dialog>
{/if}
