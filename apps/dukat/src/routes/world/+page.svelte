<script lang="ts">
	// The door to the big world (docs/REALM.md). The game is a page for the browser that has Keplr, so nothing of it is here.
	import { whyNot, worldDrawn, worldOpen } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import { square, until } from '#lib/words.ts';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Rich from '#lib/ui/Rich.svelte';

	/** The names of the ages come from the chain's rules (tools/dukat-chain/realm/land.go). */
	const AGES: Record<string, string> = { Highlands: t('Highlands'), Mainland: t('Mainland'), Wetlands: t('Wetlands'), Islands: t('Islands'), Atolls: t('Atolls'), 'Last peaks': t('Last peaks') };
	let opening = $state(false);
	let said = $state('');
	let wrong = $state('');
	const realm = $derived(play.game?.realm);
	$effect(() => void play.readGame());

	let drawn = $state(false);
	worldDrawn().then((is) => (drawn = is), () => {});

	async function open(room: 'all' | 'drawn' | 'harbour') {
		opening = true;
		said = wrong = '';
		try {
			await worldOpen(room);
			said = t('It is open in your browser.');
		} catch (e) {
			wrong = whyNot(e);
		} finally {
			opening = false;
		}
	}
</script>

<div class="head"><h1>{t('Big world')}</h1><p>{t('Planets of {0} squares, for everybody on this chain. Walk in from a temple, win animals over, free a land and go home before the sea takes it.', square(16384))}</p></div>

{#if !app.look}<NoChain />
{:else if realm}
	<section class="block">
		<h2><Pixels icon="temple" /> {AGES[realm.age] ?? realm.age}</h2>
		<p class="quiet">{realm.nextAge ? t('This age of the world lasts {0} more. Then the sea is higher.', until(realm.nextAge, 0)) : t('This is the last age. The sea rises no further.')}</p>
		<div class="acts" style="margin:14px 0">
			{#if drawn}<button class="go" disabled={opening} onclick={() => open('drawn')}>{opening ? t('Opening…') : t('Play it drawn with Godot')}</button>{/if}
			<button class={drawn ? 'raised' : 'go'} disabled={opening} onclick={() => open('all')}>{drawn ? t('Open all rooms') : opening ? t('Opening…') : t('Play in the browser')}</button>
			<button disabled={opening} onclick={() => open('harbour')}>{t('Go to the harbour')}</button>
		</div>
		{#if drawn}<p class="quiet">{t('Both are the same world and the same trip. Harvests, buildings, defence and gifts are in “{0}”, and that page also works with a screen reader.', t('Open all rooms'))}</p>{/if}
		<div aria-live="polite">
			{#if wrong}<p class="wrong">{wrong}</p>{:else if said}<p><b>{said}</b></p>{/if}
		</div>
		<p class="quiet">{t('The game is on this computer only. If the wrong browser opens, type this address into the one that has Keplr:')} <code dir="ltr">127.0.0.1:8119/{drawn ? 'shell/' : 'realm.html'}</code></p>
	</section>
	<section class="block">
		<h2>{t('Before you walk')}</h2>
		<ul class="plain">
			<li><Rich text={t('**Keplr plays.** Lands and animals go to the wallet that you connect there, which may be another one than in this app.')} /></li>
			<li><Rich text={t('**Keep this app open.** A trip that you have not handed in is lost when the app closes.')} /></li>
			<li><Rich text={t('**Then rule.** After your first trip the map room opens on the same page. There you collect the harvest of your lands and build on them.')} /></li>
			<li><Rich text={t('**Sail to other planets.** Everyone can walk on the first one. To walk on a planet that somebody else opened, build a ship and steer it there from the harbour.')} /></li>
			<li><Rich text={t('**Walking is free.** Each new land or animal costs a small fee in test coins. Nothing you find is worth money.')} /></li>
		</ul>
	</section>
{:else if play.game}
	<div class="block">
		<h2>{t('Your chain has no big world')}</h2>
		<p class="quiet">{t('It began before the big world was made. Only a new chain can have one, and a new chain starts all balances, stakes and worlds anew. Everything else here goes on as before.')}</p>
	</div>
{:else}<p class="quiet" role="status">{t('Reading…')}</p>{/if}
