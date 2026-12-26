<script lang="ts">
	// Lanterntide, the big game on the chain that worlds from the generator lead to (docs/REALM.md calls it The Block Worlds).
	import Action from '#lib/ui/Action.svelte';
	import town from './lanterntide-town.webp';
	import city from './lanterntide-city.webp';
</script>

<section aria-labelledby="realm-title">
	<h2 id="realm-title">Lanterntide</h2>
	<div class="first">
		<img src={town} width="720" height="450" alt="A town of wooden houses around a temple, with a market, a grain field and people in the streets" />
		<div>
			<p class="lead">An old empire lies under the sea, and the sea is still rising. Walk with your dog through a world of Slavic tales, win animals over, free a land and build your own city before the water comes.</p>
			<p>The world you make here is where it begins. On the chain a finished world can go on growing until it is a planet, and others can sail to it.</p>
			<Action kind="go" href="#play">Make a world</Action>
		</div>
	</div>
	<ol>
		<li><b>Make a world</b> Draw with Pip against Beep on six boards. Your lanterns decide which land rises from the sea.</li>
		<li><b>Let it grow</b> From 256 squares wide it can double on the chain up to 16,384. That is a planet.</li>
		<li><b>Walk into it</b> Explore the lands, meet the animals and take a place of your own.</li>
		<li><b>Build your city</b> Grain, timber and stone, a market, an academy, and neighbours who quarrel.</li>
	</ol>
	<div class="first turned">
		<img src={city} width="640" height="336" loading="lazy" alt="A small new settlement: a market square with two stalls, three houses, trees and a figure with a dog" />
		<div>
			<h3>Where you can play it</h3>
			<p>Lanterntide runs in the Dukát app on the practice chain, for adults and with test coins only. It is still being tested, so the app is not public yet. The world generator on this page is open to you today.</p>
		</div>
	</div>
</section>

<style>
	.first { display: grid; grid-template-columns: 1.25fr 1fr; gap: 1.5rem 2rem; align-items: center; }
	.first > div { display: grid; gap: 1rem; justify-items: start; }
	.lead { font-size: 1.2rem; font-weight: 700; }
	img { width: 100%; height: auto; border-radius: 12px; }
	ol { counter-reset: way; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: 0.75rem; margin-block: 1.75rem; }
	li { counter-increment: way; padding: 1rem; border-radius: 12px; background: var(--pl-raise); }
	li b { display: block; margin-bottom: 0.35rem; font-size: 1.1rem; }
	li b::before { content: counter(way) '. '; color: var(--pl-here); }
	.turned img { order: 1; }
	@media (max-width: 52rem) { .first { grid-template-columns: minmax(0, 1fr); } .turned img { order: 0; } }
</style>
