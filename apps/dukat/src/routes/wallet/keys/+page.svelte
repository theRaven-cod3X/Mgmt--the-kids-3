<script lang="ts">
	import { wallet } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import Form from '#lib/ui/Form.svelte';
	import NewPass from '#lib/ui/NewPass.svelte';
	import NewWallet from '#lib/ui/NewWallet.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { t } from '#lib/tongue.ts';

	let open = $state<'' | 'new' | 'old' | 'forget' | 'lock'>('');
	const close = () => (open = '');
	let passphrase = $state('');
	let next = $state('');
	let again = $state('');

	async function forget() {
		try {
			await wallet('forget', { name: app.me?.name, passphrase });
		} finally {
			passphrase = '';
		}
		await app.readPurses();
		if (app.me) app.choose(app.me.name);
	}
	async function renew() {
		if (next !== again) throw new Error(t('The two passphrases are not the same.'));
		try {
			await wallet('renew_lock', { passphrase, next });
		} finally {
			await app.readPurses();
		}
		passphrase = next = again = '';
	}
	const leave = () => {
		passphrase = next = again = '';
		close();
	};
	async function lock() {
		await wallet('lock');
		await app.readPurses();
	}
</script>

{#if !app.me}<Welcome />{:else}
	<div class="head"><h1>{t('Your wallets')}</h1><p>{t('They are the same wallets as in the terminal (dukat-wallet), encrypted on this computer with your passphrase.')}</p></div>
	<ul class="list">
		{#each app.purses.wallets as w (w.name)}
			<li class="block row">
				<div><h3>{w.name}</h3><p class="quiet small">{w.address}</p></div>
				{#if w.name === app.me.name}<b>{t('In use')}</b>{:else}<button onclick={() => app.choose(w.name)}>{t('Use this one')}</button>{/if}
			</li>
		{/each}
	</ul>
	<div class="acts" style="margin-top:14px">
		<button class="raised" onclick={() => (open = 'new')}>{t('Make another')}</button>
		<button class="raised" onclick={() => (open = 'old')}>{t('Bring one back')}</button>
		<button class="raised" onclick={lock} disabled={!app.purses.open}>{app.purses.open ? t('Lock now') : t('Locked')}</button>
		<button class="raised" onclick={() => (open = 'lock')}>{t('Change the passphrase')}</button>
		<button class="raised" onclick={() => (open = 'forget')}>{t('Forget “{0}”', app.me.name)}</button>
	</div>
{/if}

{#if open === 'new' || open === 'old'}<NewWallet how={open} onclose={close} />{/if}
{#if open === 'lock'}
	<Form is="unlock" title={t('Change the passphrase')} go={t('Change it')} act={renew} onclose={leave}>
		<label>{t('The passphrase now')}<input type="password" bind:value={passphrase} required autocomplete="off" /></label>
		<NewPass bind:value={next} bind:again label={t('The new passphrase')} />
		<p class="quiet small">{t('The old key files are deleted once every wallet opens with the new lock. The addresses and the 24 words stay the same. Older versions of this app and of dukat-wallet cannot open them any more, and a copy that you made earlier keeps its old lock.')}</p>
	</Form>
{/if}
{#if open === 'forget' && app.me}
	<Form is="dark" title={t('Forget “{0}” here?', app.me.name)} go={t('Forget it')} danger act={forget} onclose={close}>
		<p>{t('Its key is deleted from this computer. Only its 24 words bring it back. Without them the coins are gone, and so is a validator that belongs to it.')}</p>
		<label>{t('Passphrase')}<input type="password" bind:value={passphrase} required autocomplete="off" /></label>
	</Form>
{/if}
