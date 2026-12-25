<script lang="ts">
	// The first start: from "what is this" to the first payment, one thing on each screen. Everything here can also be
	// done in the rooms, and nothing is done without a press.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { keep, kept, resume, steps, type Step, type Way } from '#lib/begin.ts';
	import { netJoin, netKnock } from '#lib/net.ts';
	import { change, t as say, tongue, TONGUES, type Tongue } from '#lib/tongue.ts';
	import { nice, nothing } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import NewWallet from '#lib/ui/NewWallet.svelte';
	import Pip from '#lib/ui/Pip.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Work, { run, work } from '#lib/ui/Work.svelte';
	import coin from '$art/coin.png';

	let way = $state<Way>('invited');
	let step = $state<Step>('hello');
	let sheet = $state<'' | 'new' | 'old'>('');
	/** Who pays, while a second wallet is made: a new wallet becomes the one in use. */
	let payer = '';
	let invitation = $state('');
	let nodeName = $state('My computer');
	let to = $state('');
	let busy = $state(false);
	let wrong = $state('');
	let asked = $state(false);
	let title: HTMLElement | undefined = $state();

	const all = $derived(steps(way));
	const at = $derived(all.indexOf(step));
	const look = $derived(app.look);
	const here = $derived(app.net);
	/** Somebody who runs a chain of their own can be invited to another one. */
	const inside = $derived(here?.way === 'guest');
	const rich = $derived(Boolean(look && !nothing(look.balance)));
	const done = $derived({ wallet: Boolean(app.me), chain: Boolean(look) && (way !== 'invited' || inside), coins: rich });

	function go(next: Step) {
		step = next;
		wrong = '';
		keep({ way, at: next });
		// A screen reader and the keyboard begin the new screen at its title.
		requestAnimationFrame(() => title?.focus());
	}
	const on = () => go(resume(way, all[at + 1] ?? 'end', done));
	const back = () => go(all[at - 1] ?? 'hello');
	function choose(w: Way) {
		way = w;
		go(resume(w, steps(w)[3], done));
	}
	function leave(room: string) {
		keep({ way, at: 'end' });
		void goto(room);
	}

	onMount(() => {
		const k = kept();
		if (k && k.at !== 'end') {
			way = k.way;
			step = resume(k.way, k.at, done);
		}
	});

	const attempt = (act: () => Promise<void>) => async (e?: Event) => {
		e?.preventDefault();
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
	const join = attempt(async () => {
		app.net = await netJoin(invitation);
		invitation = '';
		await app.refresh();
		if (!app.look) throw new Error(app.trouble || say('The other computer does not answer yet. Is it switched on?'));
	});
	const beginChain = attempt(async () => {
		await run(say('Beginning your chain. The first block takes about half a minute.'), say('Your chain runs.'), { do: 'prepare' }, { do: 'install', name: nodeName, address: app.me!.address, members: [] }, { do: 'start' });
		if (work.wrong) throw new Error(work.wrong);
	});
	const ask = attempt(async () => {
		await netKnock(app.me!.name, app.me!.address);
		asked = true;
	});
	const pay = attempt(async () => {
		if (await app.sign({ do: 'send', to, amount: '1' }, say('Your first payment is in the chain'))) go('end');
	});
	/** Whom a first payment can go to: another wallet here, or a validator. A wallet pays nothing to itself. */
	const friend = $derived.by(() => {
		const mine = app.purses.wallets.find((w) => w.address !== app.me?.address);
		const other = app.network?.seats.find((s) => s.name && s.account !== app.me?.address);
		return mine ? { address: mine.address, name: mine.name, mine: true } : other ? { address: other.account, name: other.name, mine: false } : null;
	});

	/** What Pip says on each screen. */
	const PIP = $derived<Record<Step, string>>({
		hello: say('Hi, I am Pip. I will walk with you until your first payment. It takes about five minutes.'),
		what: say('Three things to know. That is all.'),
		way: say('You can change your mind later. All three ways stay open.'),
		invitation: say('An invitation is a letter for you alone. It opens the door once, and then it is only paper.'),
		wallet: say('Take a pen and paper now. A photo is not a good hiding place.'),
		chain: say('Your computer will write a new page about every five seconds.'),
		coins: rich ? say('They are here! Practice coins, but they are yours.') : say('Your address is like a letter box. Everybody may know it, and only you can open it.'),
		first: say('Read what you sign, always. I do it too.'),
		end: say('Well done. You find me in the corner of every room.')
	});
</script>

<svelte:head><title>Dukát</title></svelte:head>

<div class="intro">
	<div class="top">
		<span class="brand"><img src={coin} alt="" />Dukát</span>
		<label class="speak"><span class="hush">{say('Language')}</span>
			<select value={tongue} onchange={(e) => change(e.currentTarget.value as Tongue)}>{#each TONGUES as [to, name] (to)}<option value={to}>{name}</option>{/each}</select>
		</label>
	</div>

	<main class="card" lang="en">
		<ol class="way" aria-label={say('Step {0} of {1}', at + 1, all.length)}>{#each all as s, i (s)}<li class={{ done: i < at, now: i === at }}></li>{/each}</ol>

		{#key step}
		<div class="screen">
			{#if step === 'hello'}
				<h1 tabindex="-1" bind:this={title}>{say('Welcome to Dukát')}</h1>
				<p>{say('A wallet, a small chain and a world to play in, all for practice. The coins are test coins: they are worth nothing, and nobody can buy or sell them.')}</p>
				<p class="note">{say('This app is for adults, 18 and over.')}</p>
				<div class="acts"><button class="go" onclick={on}>{say('I am 18 or over. Begin')}</button><button class="raised" onclick={() => leave('/')}>{say('I know my way around')}</button></div>

			{:else if step === 'what'}
				<h1 tabindex="-1" bind:this={title}>{say('What is what')}</h1>
				<ul class="three">
					<li><span class="tile"><Pixels icon="wallet" size={64} /></span><h2>{say('A wallet')}</h2><p>{say('It holds the key to your coins. The key never leaves this device.')}</p></li>
					<li><span class="tile"><Pixels icon="network" size={64} /></span><h2>{say('A chain')}</h2><p>{say('A notebook that several computers keep together. Nobody can tear out a page.')}</p></li>
					<li><span class="tile"><img src={coin} alt="" width="64" height="64" /></span><h2>{say('A dukát')}</h2><p>{say('A practice coin. You can send it, stake it and vote with the others.')}</p></li>
				</ul>
				<div class="acts"><button class="go" onclick={on}>{say('Go on')}</button><button class="raised" onclick={back}>{say('Back')}</button></div>

			{:else if step === 'way'}
				<h1 tabindex="-1" bind:this={title}>{say('How do you want to begin?')}</h1>
				<div class="doors3">
					<button class="door" onclick={() => choose('invited')}><Pixels icon="network" size={48} /><span><b>{say('I have an invitation')}</b><small>{say('Somebody runs a chain and asked you in. You need nothing else.')}</small></span></button>
					<button class="door" onclick={() => choose('own')} disabled={here ? !here.node : false}><Pixels icon="node" size={48} /><span><b>{say('Begin a chain of my own')}</b><small>{here && !here.node ? say('This needs a computer with Linux for now.') : say('This computer runs it. You can invite others later.')}</small></span></button>
					<button class="door" onclick={() => choose('look')}><Pixels icon="life" size={48} /><span><b>{say('Only look around')}</b><small>{say('Play the Game of Life and make worlds. It needs no wallet and no chain.')}</small></span></button>
				</div>
				<div class="acts"><button class="raised" onclick={back}>{say('Back')}</button></div>

			{:else if step === 'invitation'}
				{#if look && inside}
					<h1 tabindex="-1" bind:this={title}>{say('You are in')}</h1>
					<p class="big">{say('Block {0}', nice(String(look.height)))}</p>
					<p>{here?.to ? say('This app now reads the chain of “{0}”. The way there is private and encrypted.', here.to) : say('This app now reads the chain. The way there is private and encrypted.')}</p>
					<div class="acts"><button class="go" onclick={on}>{say('Go on')}</button></div>
				{:else}
					<h1 tabindex="-1" bind:this={title}>{say('Open your invitation')}</h1>
					<form onsubmit={join}>
						<label>{say('Paste it here')}<small>{say('It begins with dukat-invite. You got it from the person who runs the chain.')}</small>
							<textarea bind:value={invitation} required autocomplete="off" spellcheck="false" autocapitalize="none"></textarea>
						</label>
						{#if busy}<p class="note" role="status">{say('Building a private way to the other computer. This takes up to a minute.')}</p>{/if}
						{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
						<div class="acts"><button class="go" disabled={busy}>{busy ? say('One moment') : say('Open the door')}</button><button type="button" class="raised" disabled={busy} onclick={() => go('way')}>{say('Back')}</button></div>
					</form>
				{/if}

			{:else if step === 'wallet'}
				<h1 tabindex="-1" bind:this={title}>{say('Your wallet')}</h1>
				<p>{say('You will see 24 secret words. Write them on paper, in order. They are the wallet: whoever has them has the coins, and without them nobody can bring it back.')}</p>
				<ul class="rules">
					<li>{say('Paper, not a photo or a message.')}</li>
					<li>{say('Nobody will ever ask you for them. Neither will I.')}</li>
					<li>{say('Then you choose a passphrase, which locks the wallet on this device.')}</li>
				</ul>
				<div class="acts"><button class="go" onclick={() => (sheet = 'new')}>{say('Make my wallet')}</button><button class="raised" onclick={() => (sheet = 'old')}>{say('I have 24 words already')}</button></div>

			{:else if step === 'chain'}
				<h1 tabindex="-1" bind:this={title}>{say('Your own chain')}</h1>
				{#if look}
					<p class="big">{say('Block {0}', nice(String(look.height)))}</p>
					<p>{say('It runs, and it goes on when you close this window. Its first coins are in your wallet.')}</p>
					<div class="acts"><button class="go" onclick={on}>{say('Go on')}</button></div>
				{:else}
					<p>{say('This computer makes the first block and gives your wallet its first coins. Nothing outside this computer can reach the chain until you let somebody in.')}</p>
					<form onsubmit={beginChain}>
						<label>{say('What should this computer be called?')}<small>{say('Everybody on the chain sees this name. Plain letters, digits and spaces.')}</small><input bind:value={nodeName} required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*" autocomplete="off" /></label>
						{#if work.now}<Work />{/if}
						{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
						<div class="acts"><button class="go" disabled={busy}>{busy ? say('One moment') : say('Begin the chain')}</button><button type="button" class="raised" disabled={busy} onclick={() => leave('/node')}>{say('Show me all the choices')}</button></div>
					</form>
				{/if}

			{:else if step === 'coins'}
				<h1 tabindex="-1" bind:this={title}>{rich ? say('Your first dukáty') : say('Now your first dukáty')}</h1>
				{#if rich}
					<p class="sum">{nice(look?.balance)} <small>DUKT</small></p>
					<div class="acts"><button class="go" onclick={on}>{say('Go on')}</button></div>
				{:else}
					<p>{here?.to ? say('“{0}” can send you some. One press tells them your address.', here.to) : say('Somebody who has test coins can send you some, to this address.')}</p>
					{#if app.me}<div class="address block"><code>{app.me.address}</code><Copy text={app.me.address} label={say('Copy address')} /></div>{/if}
					{#if asked}<p class="note" role="status">{say('They know. This screen changes by itself when the coins arrive.')}</p>{/if}
					{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
					<div class="acts">{#if here?.way === 'guest'}<button class="go" disabled={busy || asked} onclick={ask}>{asked ? say('Asked') : say('Ask for my first coins')}</button>{/if}<button class="raised" onclick={() => leave('/')}>{say('I will come back for them')}</button></div>
				{/if}

			{:else if step === 'first'}
				<h1 tabindex="-1" bind:this={title}>{say('Send your first dukát')}</h1>
				<p>{say('Send 1 DUKT to somebody. Before you sign, you see what it does and what it costs. A payment cannot be called back.')}</p>
				<form onsubmit={pay}>
					<label>{say('To')}<small>{say('An address that starts with dukat1')}</small><input bind:value={to} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
					<p class="small quiet">{say('You know no address yet?')} {#if friend}<button type="button" class="link" onclick={() => (to = friend.address)}>{friend.mine ? say('Take “{0}”, another wallet of yours', friend.name) : say('Send it to “{0}”, who keeps the chain', friend.name)}</button>{:else}<button type="button" class="link" onclick={() => { payer = app.me?.name ?? ''; sheet = 'new'; }}>{say('Make a second wallet, and send it there')}</button>{/if}</p>
					{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
					<div class="acts"><button class="go" disabled={busy}>{say('Show me what I sign')}</button><button type="button" class="raised" onclick={() => go('end')}>{say('Later')}</button></div>
				</form>

			{:else}
				<h1 tabindex="-1" bind:this={title}>{way === 'look' ? say('Have a look around') : say('You are ready')}</h1>
				<div class="doors3">
					{#if way === 'look'}
						<button class="door" onclick={() => leave('/life')}><Pixels icon="life" size={48} /><span><b>{say('Game of Life')}</b><small>{say('Draw a pattern and see how it lives.')}</small></span></button>
						<button class="door" onclick={() => leave('/land')}><Pixels icon="land" size={48} /><span><b>{say('World maker')}</b><small>{say('Grow a land or a whole planet from a word.')}</small></span></button>
						<button class="door" onclick={() => go('way')}><Pixels icon="wallet" size={48} /><span><b>{say('Make a wallet after all')}</b><small>{say('Whenever you like.')}</small></span></button>
					{:else}
						<button class="door" onclick={() => leave('/')}><Pixels icon="wallet" size={48} /><span><b>{say('My wallet')}</b><small>{say('See your coins, send and receive.')}</small></span></button>
						<button class="door" onclick={() => leave('/quests')}><Pixels icon="quests" size={48} /><span><b>{say('What to try next')}</b><small>{say('Small quests, from your first stake to your first world.')}</small></span></button>
						{#if here?.node}<button class="door" onclick={() => leave('/node')}><Pixels icon="node" size={48} /><span><b>{way === 'own' ? say('My validator') : say('Help to run the chain')}</b><small>{way === 'own' ? say('See how your computer keeps the chain.') : say('Your computer can become a node of its own.')}</small></span></button>{/if}
					{/if}
				</div>
			{/if}
		</div>
		{/key}
	</main>

	<div class="ground">
		<div class="pip"><Pip size={104} /></div>
		<p class="bubble" aria-live="polite">{PIP[step]}</p>
	</div>
</div>

{#if sheet}<NewWallet how={sheet} onclose={() => { sheet = ''; if (app.me && step === 'wallet') on(); if (payer) app.choose(payer); payer = ''; }} />{/if}

<style>
	.intro{position:relative;min-height:100%;display:grid;grid-template-rows:auto 1fr auto;background:var(--sky);overflow:hidden auto;height:100%}
	.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 24px 0}
	.speak{width:min(220px,46vw)}
	.card{align-self:center;justify-self:center;width:min(860px,100% - 32px);margin:18px 0 30px;padding:26px 34px 34px;background:var(--ground);clip-path:var(--steps);--step:5px}
	.way{list-style:none;padding:0;display:flex;gap:6px;margin-bottom:26px}
	.way li{flex:1;height:10px;background:var(--well)}.way .done{background:var(--go-edge)}.way .now{background:var(--here)}
	.screen{display:grid;gap:18px;animation:in .22s ease-out}
	.screen form{display:grid;gap:16px}
	h1{font-size:clamp(2rem,5vw,2.9rem)}h1:focus{outline:none}
	.screen>p:not(.sum,.big){max-width:64ch;font-size:1.1rem}
	.big{font-size:2.6rem;line-height:1.1}
	.acts{margin-top:6px}.acts button{min-height:52px;padding-inline:24px;font-size:1.08rem}
	.three{list-style:none;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
	.three li{display:grid;gap:8px;align-content:start}.three h2{font-size:1.5rem}
	.tile{display:grid;place-items:center;height:128px;background:var(--raise);color:var(--hue);clip-path:var(--steps)}
	.tile img{image-rendering:pixelated}
	.doors3{display:grid;gap:10px}
	.door{justify-content:flex-start;gap:22px;min-height:92px;padding:14px 24px 18px;background:var(--raise);text-align:start;font-size:1.2rem}
	.door:hover:not(:disabled){background:color-mix(in srgb,var(--raise) 80%,var(--hue))}
	.door :global(svg){flex:none;color:var(--hue)}
	.door b,.door small{display:block}.door small{margin-top:3px;font-size:1rem;font-weight:550;color:var(--quiet)}
	.rules{padding-inline-start:1.2em;display:grid;gap:6px;font-size:1.05rem}.rules ::marker{color:var(--hue)}
	.link{min-height:32px;padding:2px 6px 4px;background:none;color:var(--hue);text-decoration:underline;clip-path:none;white-space:normal;text-align:start}
	.ground{position:relative;display:flex;align-items:flex-end;gap:14px;min-height:150px;padding:0 clamp(16px,6vw,90px) 18px;overflow:hidden}
	.ground::before{content:"";position:absolute;inset:auto 0 0;height:calc(64*var(--sq));image-rendering:pixelated;background:var(--land) 50% 100%/calc(288*var(--sq)) calc(64*var(--sq)) repeat-x}
	.pip{position:relative;flex:none;animation:hover 3.2s ease-in-out infinite}
	.bubble{position:relative;max-width:46ch;margin-bottom:34px;padding:12px 18px 14px;background:#FFFFFF;color:#24130A;font-weight:750;clip-path:var(--steps)}
	@keyframes in{from{opacity:0;translate:14px 0}}
	@keyframes hover{50%{translate:0 -7px}}
	@media(prefers-reduced-motion:reduce){.screen,.pip{animation:none}}
	@media(max-width:640px){
		.top{padding:calc(12px + env(safe-area-inset-top)) 16px 0}.card{padding:20px 18px 24px;margin:12px 0 18px}
		.three{grid-template-columns:minmax(0,1fr);gap:14px}.three li{grid-template-columns:76px minmax(0,1fr);column-gap:14px;row-gap:2px}.three .tile{grid-row:1/3;height:76px}.tile :global(:is(svg,img)){width:44px;height:auto}
		.door{gap:14px;padding:12px 16px 15px}.door :global(svg){width:36px;height:auto}
		.acts button{flex:1 1 100%}
		.ground{min-height:112px;padding-bottom:10px;gap:10px}.pip :global(svg){width:64px;height:64px}.bubble{margin-bottom:14px;padding:9px 14px 11px;font-size:.95rem}
	}
</style>
