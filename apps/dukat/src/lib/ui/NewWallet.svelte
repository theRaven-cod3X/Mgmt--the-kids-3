<script lang="ts">
	// Makes a wallet, or brings one back from its 24 words. The words stay on this sheet: nothing here writes them to a
	// file, a log or the clipboard, and they are gone when it closes.
	import { onDestroy } from 'svelte';
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import coin from '$art/coin.png';
	import Dialog from './Dialog.svelte';
	import NewPass from './NewPass.svelte';
	import { t } from '#lib/tongue.ts';

	let { how, onclose }: { how: 'new' | 'old'; onclose: () => void } = $props();

	let step = $state<'name' | 'words' | 'test' | 'done'>('name');
	let name = $state(app.purses.wallets.length ? '' : 'my-first');
	let secret = $state<{ words: string[]; ask: number[] }>({ words: [], ask: [] });
	let answers = $state(['', '', '']);
	let phrase = $state('');
	let passphrase = $state('');
	let again = $state('');
	let wrong = $state('');
	let busy = $state(false);
	/** As long as in desktop.go (idle). */
	const FORGOTTEN = 10 * 60_000;
	let shown = 0;
	const first = $derived(!app.purses.hasPassphrase);

	function wipe() {
		secret = { words: [], ask: [] };
		answers = ['', '', ''];
		phrase = passphrase = again = '';
		void wallet('drop').catch(() => {});
	}
	onDestroy(wipe);
	// dukat-wallet forgets words that nobody read back for ten minutes. Then they leave the screen too.
	$effect(() => {
		if (step !== 'words' && step !== 'test') return;
		const late = setTimeout(() => onclose(), FORGOTTEN - (Date.now() - shown));
		return () => clearTimeout(late);
	});

	const attempt = (act: () => Promise<void>) => async (e: SubmitEvent) => {
		e.preventDefault();
		wrong = '';
		busy = true;
		try {
			await act();
		} catch (x) {
			wrong = whyNot(x);
		} finally {
			busy = false;
		}
	};
	const samePassphrase = () => {
		if (first && passphrase !== again) throw new Error(t('The two passphrases are not the same.'));
	};
	async function made() {
		wipe();
		await app.readPurses();
		app.choose(name);
		step = 'done';
	}
	const begin = attempt(async () => {
		secret = await wallet('words', { name });
		shown = Date.now();
		step = 'words';
	});
	const keep = attempt(async () => {
		samePassphrase();
		await wallet('keep', { answers: $state.snapshot(answers), passphrase });
		await made();
	});
	const restore = attempt(async () => {
		samePassphrase();
		await wallet('restore', { name, words: phrase, passphrase });
		await made();
	});
</script>

{#snippet lock()}
	{#if first}<NewPass bind:value={passphrase} bind:again label={t('Choose a passphrase')} />{:else}
		<label>{t('Passphrase')}<small>{t('The one that locks the other wallets on this computer.')}</small>
			<input type="password" bind:value={passphrase} required autocomplete="off" />
		</label>
	{/if}
{/snippet}
{#snippet called()}
	<label>{t('What should this wallet be called?')}<small>{t('Only you see this name. Up to 32 small letters, digits and dashes.')}</small>
		<input bind:value={name} required maxlength="32" pattern="[a-z0-9][a-z0-9\-]*" autocomplete="off" spellcheck="false" />
	</label>
{/snippet}
{#snippet ending(go: string)}
	{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
	<div class="acts two"><button type="button" class="cancel" onclick={onclose}>{t('Cancel')}</button><button class="go" disabled={busy}>{go}</button></div>
{/snippet}

<Dialog is={step === 'done' ? 'kept' : how === 'old' ? 'unlock' : step === 'words' ? 'paper' : step === 'test' ? 'check' : 'hello'} title={step === 'done' ? t('Your wallet is ready') : how === 'old' ? t('Bring a wallet back') : step === 'words' ? t('Write down these 24 words') : step === 'test' ? t('Look at your paper') : t('A new wallet')} {onclose} stay={step === 'words' || step === 'test'}>
	{#if step === 'done'}
		<div class="told"><img src={coin} alt="" /><p>{app.me?.address}</p><p class="quiet">{t('Keep the paper with the 24 words somewhere safe. It is the only way back if this computer breaks.')}</p></div>
		<!-- svelte-ignore a11y_autofocus -->
		<div class="acts"><button class="go" autofocus onclick={onclose}>{t('Done')}</button></div>
	{:else if how === 'old'}
		<form onsubmit={restore} oninput={() => (wrong = '')}>
			{@render called()}
			<label>{t('Its 24 words')}<small>{t('In order, with a space between them. Type them only here, never into a website or a chat.')}</small>
				<textarea bind:value={phrase} required autocomplete="off" spellcheck="false" autocapitalize="none"></textarea>
			</label>
			{@render lock()}
			{@render ending(t('Bring it back'))}
		</form>
	{:else if step === 'name'}
		<form onsubmit={begin}>
			{@render called()}
			<p class="quiet">{t('Next you see 24 secret words. Have paper and a pen ready, and make sure that nobody can see the screen.')}</p>
			{@render ending(t('Show the words'))}
		</form>
	{:else if step === 'words'}
		<p>{t('Whoever has these words has the wallet. Write them on paper, in this order. No photo, no file, no message.')}</p>
		<ol class="words">{#each secret.words as word, i (i)}<li>{word}</li>{/each}</ol>
		<div class="acts two"><button type="button" class="cancel" onclick={onclose}>{t('Cancel')}</button><button class="go" onclick={() => (step = 'test')}>{t('They are on my paper')}</button></div>
	{:else}
		<form onsubmit={keep} oninput={() => (wrong = '')}>
			<div class="three-in">
				{#each secret.ask as place, i (place)}
					<label>{t('Word {0}', place + 1)}<input bind:value={answers[i]} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
				{/each}
			</div>
			<p><button type="button" class="raised" onclick={() => (step = 'words')}>{t('Show the words again')}</button></p>
			{@render lock()}
			{@render ending(t('Keep this wallet'))}
		</form>
	{/if}
</Dialog>
