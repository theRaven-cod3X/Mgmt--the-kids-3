<script lang="ts">
	import { goto } from '$app/navigation';
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Happened } from '#lib/types.ts';
	import { play } from '#lib/play.svelte.ts';
	import { day, groupOf, nice, nothing, rode } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NewPass from '#lib/ui/NewPass.svelte';
	import NewWallet from '#lib/ui/NewWallet.svelte';
	import Next from '#lib/ui/Next.svelte';
	import Rich from '#lib/ui/Rich.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';
	import { heard, t, typed } from '#lib/tongue.ts';

	let open = $state<'' | 'new' | 'old' | 'send' | 'receive' | 'stake' | 'forget' | 'lock'>('');
	const close = () => (open = '');
	let to = $state('');
	let amount = $state('');
	let passphrase = $state('');
	let next = $state('');
	let again = $state('');
	let past = $state<Happened[]>([]);
	let pastWrong = $state('');

	const look = $derived(app.look);
	const rewards = $derived(look?.validators.filter((v) => v.mine && !nothing(v.rewards)) ?? []);
	const right = $derived(
		!look ? '' : look.founder ? t('Founder, with one vote') : look.votes ? t('Member, with one vote') : look.member ? t('New member. The vote does not count yet') : t('Not a member, so no vote')
	);

	// The history changes when the money does.
	const key = $derived(look ? [app.me?.address, look.balance, look.staked].join() : '');
	$effect(() => {
		if (!key || !app.me) return;
		const who = app.me.address;
		wallet<{ items: Happened[] }>('history', { address: who }).then(
			({ items }) => {
				if (who === app.me?.address) [past, pastWrong] = [items, ''];
			},
			(e) => (pastWrong = whyNot(e))
		);
	});

	// What the worlds of this wallet have earned changes with the blocks.
	const block = $derived(look?.height);
	$effect(() => {
		if (block) void play.readGame();
	});
	const earned = $derived(play.game?.worlds.filter((w) => w.carries && !nothing(w.carries.earned)) ?? []);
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

{#if !app.me}
	<div class="land"><h1>{t('Welcome')}</h1></div>
	<div class="head"><p>{t('Here you make a wallet, stake, vote, play against Pip and run a validator of the dukát practice chain. All coins are test coins.')} <b>{t('This app is for adults.')}</b></p></div>
	<div class="cols">
		<div class="block"><h2>{t('A new wallet')}</h2><p class="quiet" style="margin:8px 0 16px">{t('You write 24 secret words on paper. They are the wallet.')}</p><button class="go" onclick={() => (open = 'new')}>{t('Make a wallet')}</button></div>
		<div class="block"><h2>{t('One you have')}</h2><p class="quiet" style="margin:8px 0 16px">{t('Its 24 words bring it back on this computer.')}</p><button onclick={() => (open = 'old')}>{t('Bring it back')}</button></div>
	</div>
{:else}
	<div class="land"><h1>{app.me.name}</h1></div>
	{#if look}
		<div class="purse">
			<div class="block">
				<p class="quiet">{t('You have')}</p>
				<p class="sum">{nice(look.balance)} <small>DUKT</small></p>
				<div class="keep"><span>{t('Staked')} <b>{nice(look.staked)}</b></span><span>{right}</span></div>
				<div class="address"><code>{app.me.address}</code><Copy text={app.me.address} label={t('Copy address')} /></div>
			</div>
			<div class="doors">
				<button class="raised" onclick={() => (open = 'send')} disabled={nothing(look.balance)}>{t('Send')}</button>
				<button class="raised" onclick={() => (open = 'receive')}>{t('Receive')}</button>
				<button class="raised" onclick={() => (open = 'stake')} disabled={nothing(look.balance)}>{t('Stake')}</button>
			</div>
		</div>
		{#if nothing(look.balance)}<p class="note" style="margin-top:14px">{t('This wallet is empty. Somebody with test coins has to send you some, to the address above.')}</p>{/if}
		<div class="block row main-game" style="margin-top:14px"><div><h2>{t('The main game')}</h2><p class="quiet">{t('You draw, you say whether life goes on, and Pip answers in the next block. The world is then yours, and other computers can make it grow.')}</p></div><button class="go" onclick={() => goto('/worlds')}>{t('Play Pip')}</button></div>
		{#if app.purses.oldLock}
			<div class="block row" style="margin-top:14px"><div><h2>{t('A new lock for your wallets')}</h2><p class="quiet">{t('This version has a stronger lock for the wallets on this computer. You choose a new passphrase for it.')}</p></div>
				<button class="go" onclick={() => (open = 'lock')}>{t('Change the passphrase')}</button></div>
		{/if}
		{#if rewards.length || earned.length || look.leaving?.length}
			<ul class="list" style="margin-top:14px">
				{#each rewards as v (v.operator)}
					<li class="block row"><div><p><Rich text={t('**{0} DUKT** in rewards wait at {1}.', nice(v.rewards), v.name)} /></p></div><button class="go" onclick={() => app.sign({ do: 'collect', validator: v.operator }, t('Collected'))}>{t('Collect')}</button></li>
				{/each}
				{#each earned as w (w.id)}
					<li class="block row"><div><p><Rich text={t('**{0} DUKT** earned by world {1}, for {2|payment|payments} it carried.', nice(w.carries?.earned), w.id.slice(0, 6), w.carries?.carried ?? 0)} /></p></div><button class="go" onclick={() => app.sign({ do: 'collect_world', world: w.id }, t('Collected'))}>{t('Collect')}</button></li>
				{/each}
				{#each look.leaving ?? [] as l, i (i)}<li class="quiet">{t('{0} DUKT come back to you on {1}.', nice(l.amount), day(l.until))}</li>{/each}
			</ul>
		{/if}
		{#if play.open.length}<section><div class="between"><h2>{t('Try next')}</h2><a class="more" href="/quests">{t('All quests')}</a></div><Next n={3} /></section>{/if}
		<section>
			<h2>{t('What happened')}</h2>
			{#if pastWrong}<p class="wrong" role="alert">{pastWrong}</p>
			{:else if !past.length}<p class="quiet">{t('Nothing yet.')}</p>
			{:else}
				<div>{#each past as x (x.hash)}
					<div class="happened"><div>{#each x.does as d, i (i)}<p>{heard(d)}</p>{/each}{#each x.rides ?? [] as r, i (i)}<p class="quiet small">{rode(r)}.</p>{/each}{#if x.failed}<p class="wrong">{t('The chain refused it.')}</p>{/if}</div><span class="quiet small">{t('Block {0}', x.height)}</span></div>
				{/each}</div>
			{/if}
		</section>
	{:else}
		<div class="address block"><code>{app.me.address}</code><Copy text={app.me.address} label={t('Copy address')} /></div>
		<div style="margin-top:14px"><NoChain /></div>
	{/if}

	<section>
		<h2>{t('Your wallets')}</h2>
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
			{#if !app.purses.oldLock}<button class="raised" onclick={() => (open = 'lock')}>{t('Change the passphrase')}</button>{/if}
			<button class="raised" onclick={() => (open = 'forget')}>{t('Forget “{0}”', app.me.name)}</button>
		</div>
		<p class="quiet small" style="margin-top:12px">{t('They are the same wallets as in the terminal (dukat-wallet), encrypted on this computer with your passphrase.')}</p>
	</section>
{/if}

{#if open === 'new' || open === 'old'}<NewWallet how={open} onclose={close} />{/if}
{#if open === 'stake'}<StakeForm how="stake" onclose={close} />{/if}
{#if open === 'send'}
	<Form title={t('Send')} go={t('Go on')} act={send} onclose={close}>
		<!-- svelte-ignore a11y_autofocus -->
		<label>{t('To')}<small>{t('An address that starts with dukat1 or cosmos1')}</small><input bind:value={to} required autofocus autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
		{#if known.length}<label>{t('Or somebody this app knows')}<select value={known.some((k) => k.address === to) ? to : ''} onchange={(e) => (to = e.currentTarget.value)}><option value="">{t('Choose')}</option>{#each known as k (k.address)}<option value={k.address}>{k.name}</option>{/each}</select></label>{/if}
		<label>{t('How many DUKT')}<small>{t('You have {0}', nice(look?.balance))}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
		{#if group}<p class="quiet small" role="status">{t('It travels in a world of at least {0} × {0} squares. {1} DUKT of the fee you see next are for that.', group.side, nice(group.fee))}</p>{/if}
	</Form>
{/if}
{#if open === 'receive' && app.me}
	<Form title={t('Receive')} go={t('Done')} act={async () => {}} onclose={close}>
		<p class="quiet">{t('Give this address to whoever sends you test coins. It is no secret.')}</p>
		<div class="address"><code>{app.me.address}</code><Copy text={app.me.address} /></div>
		<p class="quiet small">{t('The same wallet, as programs show it that know only Cosmos addresses:')}</p>
		<div class="address" style="margin-top:0"><code>{app.me.cosmos}</code><Copy text={app.me.cosmos} /></div>
	</Form>
{/if}
{#if open === 'lock'}
	<Form title={t('Change the passphrase')} go={t('Change it')} act={renew} onclose={leave}>
		<label>{t('The passphrase now')}<input type="password" bind:value={passphrase} required autocomplete="off" /></label>
		<NewPass bind:value={next} bind:again label={t('The new passphrase')} />
		<p class="quiet small">{t('The old key files are deleted once every wallet opens with the new lock. The addresses and the 24 words stay the same. Older versions of this app and of dukat-wallet cannot open them any more, and a copy that you made earlier keeps its old lock.')}</p>
	</Form>
{/if}
{#if open === 'forget' && app.me}
	<Form title={t('Forget “{0}” here?', app.me.name)} go={t('Forget it')} danger act={forget} onclose={close}>
		<p>{t('Its key is deleted from this computer. Only its 24 words bring it back. Without them the coins are gone, and so is a validator that belongs to it.')}</p>
		<label>{t('Passphrase')}<input type="password" bind:value={passphrase} required autocomplete="off" /></label>
	</Form>
{/if}
