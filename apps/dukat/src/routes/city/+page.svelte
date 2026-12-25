<script lang="ts">
	// The door to the city (docs/REALM.md, "A city to try"). It is a page for the browser, like the big world.
	import { whyNot, worldOpen } from '#lib/api.ts';
	import { t } from '#lib/tongue.ts';
	import city from '#lib/city.webp';

	let opening = $state(false);
	let said = $state('');
	let wrong = $state('');

	async function open() {
		opening = true;
		said = wrong = '';
		try {
			await worldOpen('city');
			said = t('The city is open in your browser.');
		} catch (e) {
			wrong = whyNot(e);
		} finally {
			opening = false;
		}
	}
</script>

<div class="head"><h1>{t('Kocúrkovo')}</h1><p>{t('Build a town of painted houses in old Slovjacko, and walk its streets yourself.')}</p></div>

<section class="block">
	<img class="view" src={city} alt="" width="1200" height="520" />
	<div class="acts" style="margin:14px 0"><button class="go" disabled={opening} onclick={open}>{opening ? t('Opening…') : t('Open your city')}</button></div>
	<div aria-live="polite">
		{#if wrong}<p class="wrong">{wrong}</p>{:else if said}<p><b>{said}</b></p>{/if}
	</div>
	<p>{t('Press “Walk” to put your figure on the street. Later you can sail to three more lands and build a city on each.')}</p>
	<p>{t('Your dog comes along. Be mayor, ferryman, puzzle master, cat catcher or judge, and change whenever you like.')}</p>
	<p class="quiet">{t('It opens in your browser, and that browser saves it by itself. You need no wallet for it, and the chain knows nothing of it.')}</p>
</section>

<style>
	.view {
		display: block;
		width: 100%;
		height: auto;
	}
</style>
