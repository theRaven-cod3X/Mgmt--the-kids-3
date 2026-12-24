<script lang="ts">
	// Every transaction goes through here: unlock, read what it does and costs, sign, wait for the block.
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { count } from '#lib/words.ts';
	import coin from '$art/coin.png';
	import Dialog from './Dialog.svelte';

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
		title={s.stage === 'landed' ? s.title : s.stage === 'failed' ? 'Not done' : s.stage === 'locked' ? 'Unlock your wallets' : s.stage === 'sending' ? 'On its way' : s.stage === 'writing' ? 'One moment' : 'Sign this?'}
		stay={s.stage === 'sending'}
		onclose={() => app.endSigning()}
	>
		{#if s.stage === 'locked'}
			<form onsubmit={unlock}>
				<label>Passphrase<small>The one that locks the wallets on this computer. They stay open until 10 minutes pass without a signature.</small>
					<!-- svelte-ignore a11y_autofocus -->
					<input type="password" bind:value={passphrase} required autofocus autocomplete="off" />
				</label>
				{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
				<div class="acts two"><button type="button" class="cancel" onclick={() => app.endSigning()}>Cancel</button><button class="go">Unlock</button></div>
			</form>
		{:else if s.stage === 'writing'}
			<p class="quiet" role="status">Working out what it costs…</p>
		{:else if s.stage === 'review' && s.draft}
			{#each s.draft.does as does, i (i)}<p class="does">{does}</p>{/each}
			{#if s.draft.warning}<p class="wrong" role="alert">{s.draft.warning}.</p>{/if}
			<dl class="facts">
				<div><dt>From</dt><dd>{app.me?.name}<br /><span class="quiet small">{s.draft.from}</span></dd></div>
				<div><dt>Fee, at most</dt><dd>{s.draft.fee}{#if s.draft.free}<br /><span class="quiet small">The treasury pays it for you, because democracy is free here.</span>{/if}</dd></div>
				<div><dt>Chain</dt><dd>{s.draft.chainId}, test coins</dd></div>
			</dl>
			<div class="acts two"><button type="button" class="cancel" onclick={() => app.endSigning()}>Do not sign</button><button class="go" onclick={() => app.send()}>Sign and send</button></div>
		{:else if s.stage === 'sending'}
			<div class="told waiting"><img src={coin} alt="" /><p class="quiet" role="status">The next block takes about five seconds.</p></div>
		{:else}
			<div class="told">
				{#if s.stage === 'landed'}
					<img src={coin} alt="" />
					{#if s.words}<p>{s.words}</p>{/if}
					<p class="quiet">It is in block {count(s.landed?.height ?? 0)}. The network’s fee was at most {s.landed?.fee}{s.draft?.free ? ', and the treasury paid it' : ''}.</p>
				{:else}
					<p role="alert">{s.words}</p>
				{/if}
			</div>
			<!-- svelte-ignore a11y_autofocus -->
			<div class="acts one"><button class="go" autofocus onclick={() => app.endSigning()}>Done</button></div>
		{/if}
	</Dialog>
{/if}
