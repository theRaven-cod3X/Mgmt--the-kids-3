<script lang="ts">
	import Banner from '#lib/ui/Banner.svelte';
	import Scene from '#lib/ui/Scene.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { day, groupOf, nice, nothing, rode } from '#lib/words.ts';
	import { play } from '#lib/play.svelte.ts';
	import Collect from '#lib/ui/Collect.svelte';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import History from '#lib/ui/History.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import gros from '#lib/gros.png';
	import { purse, t, typed } from '#lib/tongue.ts';

	let open = $state<'' | 'send' | 'receive' | 'stake'>('');
	const close = () => (open = '');
	let to = $state('');
	let amount = $state('');

	const look = $derived(app.look);
	const right = $derived(
		!look ? '' : look.founder ? t('Founder, with one vote') : look.votes ? t('Member, with one vote') : look.member ? t('New member. The vote does not count yet') : t('Not a member, so no vote')
	);

	const mail = $derived(play.game?.mail);
	const group = $derived(mail && Number(typed(amount).replace(',', '.')) > 0 ? groupOf(mail, Number(typed(amount).replace(',', '.'))) : null);

	/** One's own other wallets, and the validators by the names they gave themselves. */
	const known = $derived([
		...app.purses.wallets.filter((w) => w.address !== app.me?.address).map((w) => ({ address: w.address, name: t('{0}, your own', w.name) })),
		...(app.network?.seats ?? []).filter((s) => s.name && s.account !== app.me?.address && !app.purses.wallets.some((w) => w.address === s.account)).map((s) => ({ address: s.account, name: t('{0}, a validator', s.name) + ` (…${s.account.slice(-6)})` }))
	]);

	async function send() {
		close();
		await app.sign({ do: 'send', to, amount }, t('Sent'), (l) => l.rides?.map((r) => rode(r) + '.').join(' '));
		to = amount = '';
	}
</script>

{#if !app.me}<Welcome />{:else}
	<div class="land"><Scene name="sky" high={50} over /><h1>{app.me.name}</h1></div>
	{#if look}
		<div class="purse">
			<div class="block">
				<p class="quiet">{t('You have')}</p>
				<p class="sum">{purse(look.balance)[0]} <small>{purse(look.balance)[1]}</small></p>
				<div class="keep"><span>{t('Staked')} <b>{nice(look.staked)}</b></span><span>{right}</span></div>
				<div class="address"><code>{app.me.address}</code><Copy text={app.me.address} label={t('Copy address')} /></div>
				<p class="quiet small gros"><img src={gros} alt="" width="32" height="32" />{t('1 DUKT is 100 groš. It is one coin with two names, and small amounts are shown in groš.')}</p>
			</div>
			<div class="doors">
				<button class="raised" onclick={() => (open = 'send')} disabled={nothing(look.balance)}>{t('Send')}</button>
				<button class="raised" onclick={() => (open = 'receive')}>{t('Receive')}</button>
				<button class="raised" onclick={() => (open = 'stake')} disabled={nothing(look.balance)}>{t('Stake')}</button>
			</div>
		</div>
		{#if nothing(look.balance)}<p class="note" style="margin-top:14px">{t('This wallet is empty. Somebody with test coins has to send you some, to the address above.')}</p>{/if}
		{#if app.purses.oldLock}
			<div class="block row" style="margin-top:14px"><div><h2>{t('A new lock for your wallets')}</h2><p class="quiet">{t('This version has a stronger lock for the wallets on this computer. You choose a new passphrase for it.')}</p></div>
				<a class="button go" href="/wallet/keys">{t('Change the passphrase')}</a></div>
		{/if}
		<ul class="list" style="margin-top:14px">
			<Collect />
			{#each look.leaving ?? [] as l, i (i)}<li class="quiet">{t('{0} DUKT come back to you on {1}.', nice(l.amount), day(l.until))}</li>{/each}
		</ul>
		<section>
			<Banner is="book" /><div class="between"><h2>{t('What happened')}</h2><a class="more" href="/wallet/history">{t('See all')}</a></div>
			<History n={4} />
		</section>
	{:else}
		<div class="address block"><code>{app.me.address}</code><Copy text={app.me.address} label={t('Copy address')} /></div>
		<div style="margin-top:14px"><NoChain /></div>
	{/if}
{/if}

{#if open === 'stake'}<StakeForm how="stake" onclose={close} />{/if}
{#if open === 'send'}
	<Form is="pay" title={t('Send')} go={t('Go on')} act={send} onclose={close}>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('To')}<small>{t('An address that starts with dukat1 or cosmos1')}</small><input bind:value={to} required autofocus autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
		{#if known.length}<label>{t('Or somebody this app knows')}<select value={known.some((k) => k.address === to) ? to : ''} onchange={(e) => (to = e.currentTarget.value)}><option value="">{t('Choose')}</option>{#each known as k (k.address)}<option value={k.address}>{k.name}</option>{/each}</select></label>{/if}
		<label>{t('How many DUKT')}<small>{t('You have {0}', nice(look?.balance))}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
		{#if group}<p class="quiet small" role="status">{t('It travels in a world of at least {0} × {0} squares. {1} DUKT of the fee you see next are for that.', group.side, nice(group.fee))}</p>{/if}
	</Form>
{/if}
{#if open === 'receive' && app.me}
	<Form is="pay" title={t('Receive')} go={t('Done')} act={async () => {}} onclose={close}>
		<p class="quiet">{t('Give this address to whoever sends you test coins. It is no secret.')}</p>
		<div class="address"><code>{app.me.address}</code><Copy text={app.me.address} /></div>
		<p class="quiet small">{t('The same wallet, as programs show it that know only Cosmos addresses:')}</p>
		<div class="address" style="margin-top:0"><code>{app.me.cosmos}</code><Copy text={app.me.cosmos} /></div>
	</Form>
{/if}

<style>
	.gros {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 12px;
	}
	.gros img {
		flex: none;
	}
</style>
