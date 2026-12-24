<script lang="ts">
	import { wallet, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Happened } from '#lib/types.ts';
	import { play } from '#lib/play.svelte.ts';
	import { count, day, groupOf, nice, nothing, plural, rode } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NewWallet from '#lib/ui/NewWallet.svelte';
	import Next from '#lib/ui/Next.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import StakeForm from '#lib/ui/StakeForm.svelte';

	let open = $state<'' | 'new' | 'old' | 'send' | 'receive' | 'stake' | 'forget'>('');
	const close = () => (open = '');
	let to = $state('');
	let amount = $state('');
	let passphrase = $state('');
	let past = $state<Happened[]>([]);
	let pastWrong = $state('');

	const look = $derived(app.look);
	const rewards = $derived(look?.validators.filter((v) => v.mine && !nothing(v.rewards)) ?? []);
	const right = $derived(
		!look ? '' : look.founder ? 'Founder, with one vote' : look.votes ? 'Member, with one vote' : look.member ? 'New member. The vote does not count yet' : 'Not a member, so no vote'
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
	const group = $derived(mail && Number(amount.replace(',', '.')) > 0 ? groupOf(mail, Number(amount.replace(',', '.'))) : null);

	/** One's own other wallets, and the validators by the names they gave themselves. */
	const known = $derived([
		...app.purses.wallets.filter((w) => w.address !== app.me?.address).map((w) => ({ address: w.address, name: `${w.name}, your own` })),
		...(app.network?.seats ?? []).filter((s) => s.name && s.account !== app.me?.address && !app.purses.wallets.some((w) => w.address === s.account)).map((s) => ({ address: s.account, name: `${s.name}, a validator (…${s.account.slice(-6)})` }))
	]);

	async function send() {
		close();
		await app.sign({ do: 'send', to, amount }, 'Sent', (l) => l.rides?.map((r) => rode(r) + '.').join(' '));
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
	async function lock() {
		await wallet('lock');
		await app.readPurses();
	}
</script>

{#if !app.me}
	<div class="land"><h1>Welcome</h1></div>
	<div class="head"><p>Here you make a wallet, stake, vote, play against Pip and run a validator of the dukát practice chain. All coins are test coins.</p></div>
	<div class="cols">
		<div class="block"><h2>A new wallet</h2><p class="quiet" style="margin:8px 0 16px">You write 24 secret words on paper. They are the wallet.</p><button class="go" onclick={() => (open = 'new')}>Make a wallet</button></div>
		<div class="block"><h2>One you have</h2><p class="quiet" style="margin:8px 0 16px">Its 24 words bring it back on this computer.</p><button onclick={() => (open = 'old')}>Bring it back</button></div>
	</div>
{:else}
	<div class="land"><h1>{app.me.name}</h1></div>
	{#if look}
		<div class="purse">
			<div class="block">
				<p class="quiet">You have</p>
				<p class="sum">{nice(look.balance)} <small>DUKT</small></p>
				<div class="keep"><span>Staked <b>{nice(look.staked)}</b></span><span>{right}</span></div>
				<div class="address"><code>{app.me.address}</code><Copy text={app.me.address} label="Copy address" /></div>
			</div>
			<div class="doors">
				<button class="raised" onclick={() => (open = 'send')} disabled={nothing(look.balance)}>Send</button>
				<button class="raised" onclick={() => (open = 'receive')}>Receive</button>
				<button class="raised" onclick={() => (open = 'stake')} disabled={nothing(look.balance)}>Stake</button>
			</div>
		</div>
		{#if nothing(look.balance)}<p class="note" style="margin-top:14px">This wallet is empty. Somebody with test coins has to send you some, to the address above.</p>{/if}
		{#if rewards.length || earned.length || look.leaving?.length}
			<ul class="list" style="margin-top:14px">
				{#each rewards as v (v.operator)}
					<li class="block row"><div><p><b>{nice(v.rewards)} DUKT</b> in rewards wait at {v.name}.</p></div><button class="go" onclick={() => app.sign({ do: 'collect', validator: v.operator }, 'Collected')}>Collect</button></li>
				{/each}
				{#each earned as w (w.id)}
					<li class="block row"><div><p><b>{nice(w.carries?.earned)} DUKT</b> earned by world {w.id.slice(0, 6)}, for {plural(w.carries?.carried ?? 0, 'payment', 'payments')} it carried.</p></div><button class="go" onclick={() => app.sign({ do: 'collect_world', world: w.id }, 'Collected')}>Collect</button></li>
				{/each}
				{#each look.leaving ?? [] as l, i (i)}<li class="quiet">{nice(l.amount)} DUKT come back to you on {day(l.until)}.</li>{/each}
			</ul>
		{/if}
		{#if play.open.length}<section><div class="between"><h2>Try next</h2><a class="more" href="/quests">All quests</a></div><Next n={3} /></section>{/if}
		<section>
			<h2>What happened</h2>
			{#if pastWrong}<p class="wrong" role="alert">{pastWrong}</p>
			{:else if !past.length}<p class="quiet">Nothing yet.</p>
			{:else}
				<div>{#each past as x (x.hash)}
					<div class="happened"><div>{#each x.does as d, i (i)}<p>{d}</p>{/each}{#each x.rides ?? [] as r, i (i)}<p class="quiet small">{rode(r)}.</p>{/each}{#if x.failed}<p class="wrong">The chain refused it.</p>{/if}</div><span class="quiet small">Block {count(x.height)}</span></div>
				{/each}</div>
			{/if}
		</section>
	{:else}
		<div class="address block"><code>{app.me.address}</code><Copy text={app.me.address} label="Copy address" /></div>
		<div style="margin-top:14px"><NoChain /></div>
	{/if}

	<section>
		<h2>Your wallets</h2>
		<ul class="list">
			{#each app.purses.wallets as w (w.name)}
				<li class="block row">
					<div><h3>{w.name}</h3><p class="quiet small">{w.address}</p></div>
					{#if w.name === app.me.name}<b>In use</b>{:else}<button onclick={() => app.choose(w.name)}>Use this one</button>{/if}
				</li>
			{/each}
		</ul>
		<div class="acts" style="margin-top:14px">
			<button class="raised" onclick={() => (open = 'new')}>Make another</button>
			<button class="raised" onclick={() => (open = 'old')}>Bring one back</button>
			<button class="raised" onclick={lock} disabled={!app.purses.open}>{app.purses.open ? 'Lock now' : 'Locked'}</button>
			<button class="raised" onclick={() => (open = 'forget')}>Forget “{app.me.name}”</button>
		</div>
		<p class="quiet small" style="margin-top:12px">They are the same wallets as in the terminal (dukat-wallet), encrypted on this computer with your passphrase.</p>
	</section>
{/if}

{#if open === 'new' || open === 'old'}<NewWallet how={open} onclose={close} />{/if}
{#if open === 'stake'}<StakeForm how="stake" onclose={close} />{/if}
{#if open === 'send'}
	<Form title="Send" go="Go on" act={send} onclose={close}>
		<!-- svelte-ignore a11y_autofocus -->
		<label>To<small>An address that starts with dukat1 or cosmos1</small><input bind:value={to} required autofocus autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
		{#if known.length}<label>Or somebody this app knows<select value={known.some((k) => k.address === to) ? to : ''} onchange={(e) => (to = e.currentTarget.value)}><option value="">Choose</option>{#each known as k (k.address)}<option value={k.address}>{k.name}</option>{/each}</select></label>{/if}
		<label>How many DUKT<small>You have {nice(look?.balance)}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
		{#if group}<p class="quiet small" role="status">It travels in a world of at least {group.side} × {group.side} squares. {nice(group.fee)} DUKT of the fee you see next are for that.</p>{/if}
	</Form>
{/if}
{#if open === 'receive' && app.me}
	<Form title="Receive" go="Done" act={async () => {}} onclose={close}>
		<p class="quiet">Give this address to whoever sends you test coins. It is no secret.</p>
		<div class="address"><code>{app.me.address}</code><Copy text={app.me.address} /></div>
		<p class="quiet small">The same wallet, as programs show it that know only Cosmos addresses:</p>
		<div class="address" style="margin-top:0"><code>{app.me.cosmos}</code><Copy text={app.me.cosmos} /></div>
	</Form>
{/if}
{#if open === 'forget' && app.me}
	<Form title="Forget “{app.me.name}” here?" go="Forget it" danger act={forget} onclose={close}>
		<p>Its key is deleted from this computer. Only its 24 words bring it back. Without them the coins are gone, and so is a validator that belongs to it.</p>
		<label>Passphrase<input type="password" bind:value={passphrase} required autocomplete="off" /></label>
	</Form>
{/if}
