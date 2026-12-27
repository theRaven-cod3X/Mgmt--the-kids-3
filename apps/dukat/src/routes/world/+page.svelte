<script lang="ts">
	// Lanterntide (docs/REALM.md): the big world and the city. They run in this window (ui/Game.svelte), or in the browser with Keplr.
	import { whyNot, worldDrawn, worldHere, worldOpen, type GameRoom } from '#lib/api.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import { until } from '#lib/words.ts';
	import blocks from '#lib/blocks.webp';
	import Game from '#lib/ui/Game.svelte';
	import NoLand from '#lib/ui/NoLand.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Rich from '#lib/ui/Rich.svelte';

	/** The names of the ages come from the chain's rules (tools/dukat-chain/realm/land.go). */
	const AGES: Record<string, string> = { Highlands: t('Highlands'), Mainland: t('Mainland'), Wetlands: t('Wetlands'), Islands: t('Islands'), Atolls: t('Atolls'), 'Last peaks': t('Last peaks') };
	/** What Beep says about today, by the event's number (tools/dukat-chain/realm/event.go). The page of the world has the same lines. */
	const BEEPS = [t('I am thinking. Nothing happens today. Don’t get used to it.'), t('My guards played cards all night. Today they notice you late.'), t('I gave my guards coffee. Today they notice you early.'), t('A storm threw down my best trees. Take two pieces of wood along.')];
	let opening = $state(false);
	let said = $state('');
	let wrong = $state('');
	const waits = $derived(play.game?.realm?.waits);
	const realm = $derived(waits ? undefined : play.game?.realm);
	$effect(() => void play.readGame());

	let drawn = $state(false);
	worldDrawn().then((is) => (drawn = is), () => {});

	/** What runs in this window now. */
	let game = $state<{ room: GameRoom; at: string } | null>(null);

	async function open(room: GameRoom, browser = false) {
		opening = true;
		said = wrong = '';
		try {
			if (browser) {
				await worldOpen(room);
				game = null;
				said = t('It is open in your browser.');
			} else game = { room, at: await worldHere(room) };
		} catch (e) {
			wrong = whyNot(e);
		} finally {
			opening = false;
		}
	}
</script>

{#if game}
	<Game at={game.at} onclose={() => (game = null)} onbrowser={() => game && open(game.room, true)} />
{:else}
<div class="head"><h1>{t('Lanterntide')}</h1><p>{t('One game of small blocks and Slavic tales: a big world with a rising sea, and a city of your own.')}</p></div>

<section class="block">
	<img class="view" src={blocks} alt="" width="1200" height="520" />
	<div class="acts" style="margin:14px 0">
		{#if realm}<button class="go" disabled={opening} onclick={() => open('all')}>{opening ? t('Opening…') : t('Walk into the world')}</button>{/if}
		<button class={realm ? '' : 'go'} disabled={opening} onclick={() => open('city')}>{t('Enter Kocúrkovo, your city')}</button>
		{#if realm}<button disabled={opening} onclick={() => open('harbour')}>{t('Go to the harbour')}</button>{/if}
	</div>
	<div aria-live="polite">
		{#if wrong}<p class="wrong">{wrong}</p>{:else if said}<p><b>{said}</b></p>{/if}
	</div>
	{#if realm}
		<p>{app.me ? t('It runs here in the window, and your wallet “{0}” plays. The app asks you before it signs anything.', app.me.name) : t('You can also try a walk as a guest, without a wallet. What a guest finds is not kept.')}</p>
		<h2 style="margin-top:20px"><Pixels icon="temple" /> {AGES[realm.age] ?? realm.age}</h2>
		<p class="quiet">{realm.nextAge ? t('This age of the world lasts {0} more. Then the sea is higher.', until(realm.nextAge, 0)) : t('This is the last age. The sea rises no further.')} <a href="/world/ages" style="color:var(--hue);font-weight:800">{t('The rising sea')}</a></p>
		{#if realm.beep !== undefined && BEEPS[realm.beep]}<p><b>{t('Beep')}:</b> {BEEPS[realm.beep]}</p>{/if}
	{/if}
</section>

<section class="block">
	<Banner is="stroll" /><h2><Pixels icon="city" /> {t('Kocúrkovo')}</h2>
	<p>{t('Press “Walk” to put your figure on the street. Later you can sail to three more lands and build a city on each.')}</p>
	<p>{t('Your dog comes along. Be mayor, ferryman, puzzle master, cat catcher or judge, and change whenever you like.')}</p>
	<p class="quiet">{t('This app keeps your city on this computer. You need no wallet for it, and the chain knows nothing of it. A city that you began in your browser stays there.')}</p>
</section>

{#if realm}
	<section class="block">
		<h2>{t('Before you walk')}</h2>
		<ul class="plain">
			<li><Rich text={t('**Your wallet plays.** Lands and animals go to the wallet that you chose in this app. In your browser, they go to the one in Keplr.')} /></li>
			<li><Rich text={t('**Keep this app open.** A trip that you have not handed in is lost when the app closes.')} /></li>
			<li><Rich text={t('**Then rule.** After your first trip the map room opens on the same page. There you collect the harvest of your lands and build on them.')} /></li>
			<li><Rich text={t('**Sail to other planets.** Everyone can walk on the first one. To walk on a planet that somebody else opened, build a ship and steer it there from the harbour.')} /></li>
			<li><Rich text={t('**Walking is free.** Each new land or animal costs a small fee in test coins. Nothing you find is worth money.')} /></li>
		</ul>
	</section>
	<section class="block">
		<h2>{t('With Keplr, in your browser')}</h2>
		<p class="quiet">{t('The game is on this computer only. If the wrong browser opens, type this address into the one that has Keplr:')} <code dir="ltr">127.0.0.1:8119/realm.html</code></p>
		<div class="acts" style="margin-top:14px"><button disabled={opening} onclick={() => open('all', true)}>{t('Open it in the browser')}</button></div>
	</section>
	{#if drawn}
		<section class="block">
			<h2>{t('Older drawing, made with Godot')}</h2>
			<p class="quiet">{t('Both are the same world and the same trip. Harvests, buildings, defence and gifts are in “{0}”, and that page also works with a screen reader.', t('Walk into the world'))}</p>
			<div class="acts" style="margin-top:14px"><button disabled={opening} onclick={() => open('drawn', true)}>{t('Play it drawn with Godot')}</button></div>
		</section>
	{/if}
{:else if waits}<NoLand {waits} />
{:else if app.look && play.game}
	<div class="block">
		<h2>{t('Your chain has no big world')}</h2>
		<p class="quiet">{t('It began before the big world was made. Only a new chain can have one, and a new chain starts all balances, stakes and worlds anew. Everything else here goes on as before.')}</p>
	</div>
{:else if app.look}<p class="quiet" role="status">{t('Reading…')}</p>{/if}
{/if}

<style>
	.view {
		display: block;
		width: 100%;
		height: auto;
	}
</style>
