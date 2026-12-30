<script lang="ts">
	// The story of the page: Lanterntide, the game world on the chain (docs/REALM.md calls it The Block Worlds), who Pip
	// is (server/pip-persona.js holds his story), what the chain does, and the way to his books.
	import Action from '#lib/ui/Action.svelte';
	import Pip from './Pip.svelte';
	import dreams from './covers/dreams.svg';
	import grown from './covers/grown.svg';
	import heart from './covers/heart.svg';
	import roof from './covers/roof.svg';
	import town from './lanterntide-town.webp';
	import city from './lanterntide-city.webp';
</script>

<section class="pair" aria-labelledby="world-title">
	<img class="scene" src={town} width="720" height="450" alt="A town of wooden houses around a temple, with a market, wooden gods and people in the streets" />
	<div>
		<h2 id="world-title">An old empire lies under the sea</h2>
		<p class="lead">The sea is rising again. You light lanterns, and land comes up out of the water. Then you walk into your own world with your dog, win animals over and build a city before the tide returns.</p>
		<p>Its towns, gods and monsters come from Slavic tales. The first land is called Slovjacko.</p>
		<Action kind="go" href="#play">Make a world</Action>
	</div>
</section>

<section class="pair turned" aria-labelledby="pip-title">
	<div class="who" aria-hidden="true"><Pip /></div>
	<div>
		<h2 id="pip-title">This is Pip</h2>
		<p class="lead">Pip is a little ghost from Mars. On his way he passed twelve stations, one for each animal of the zodiac. Now he has landed on Earth, where everything is new to him.</p>
		<p>He has a big heart and big moods. He loves the Game of Life, because a few simple rules make whole worlds. In every game he draws beside you, never against you.</p>
		<p>Beep takes the other side. He is quick, he likes trouble, and he wants the lanterns for himself.</p>
		<p class="small">Pip and Beep are made-up characters, played by a computer.</p>
	</div>
</section>

<section aria-labelledby="way-title">
	<h2 id="way-title">From eight squares to a planet</h2>
	<ol>
		<li><b>Make a world</b> Draw with Pip against Beep on six boards. Your lanterns decide which land rises from the sea.</li>
		<li><b>Let it grow</b> After the sixth board it goes on doubling, up to 16,384 squares wide. That is a planet.</li>
		<li><b>Walk into it</b> Explore the lands, meet the animals and take a place of your own.</li>
		<li><b>Build your city</b> Grain, timber and stone, a market, an academy, and neighbours who quarrel.</li>
	</ol>
</section>

<section class="pair" aria-labelledby="chain-title">
	<img class="scene" src={city} width="640" height="336" loading="lazy" alt="A small new settlement: a market square with two stalls, three houses, trees and a figure with a dog" />
	<div>
		<h2 id="chain-title">Why it runs on a chain</h2>
		<p>Nobody has to believe that you played fair. The validators play your game again by the same rules, and only then is the world yours, as an NFT in your own wallet.</p>
		<p>It is a practice chain with test coins, for adults. Lanterntide itself runs in the Dukát app, which is still being tested and not public yet. The world generator on this page is open to you today.</p>
		<Action href="#chain">Look at the chain</Action>
	</div>
</section>

<section aria-labelledby="read-title">
	<h2 id="read-title">Pip writes books too</h2>
	<div class="shelf">
		<a href="#books" aria-label="Pip’s little books">
			{#each [roof, grown, heart, dreams] as cover (cover)}<span><img src={cover} alt="" loading="lazy" /></span>{/each}
		</a>
		<div>
			<p>They are about dreams, storms inside, and small brave steps, for grown-ups and for children. Beside them stand Maya’s and Tayo’s books, which tell the idea and the cryptography of the dukát.</p>
			<Action href="#books">Open the bookshelf</Action>
		</div>
	</div>
</section>

<style>
	section { margin-block: 0 3.25rem; }
	.pair { display: grid; grid-template-columns: 1.2fr 1fr; gap: 1.5rem 2.5rem; align-items: center; }
	.pair > div:not(.who) { display: grid; gap: 0.9rem; justify-items: start; }
	.pair h2 { margin-bottom: 0; }
	.turned { grid-template-columns: 15rem 1fr; }
	.who { width: 9rem; justify-self: center; }
	.lead { font-size: 1.2rem; font-weight: 700; }
	.scene { width: 100%; height: auto; border-radius: 14px; }
	ol { counter-reset: way; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: 0.75rem; }
	li { counter-increment: way; padding: 1rem; border-radius: 12px; background: var(--pl-raise); }
	li b { display: block; margin-bottom: 0.35rem; font-size: 1.1rem; }
	li b::before { content: counter(way) '. '; color: var(--pl-here); }
	.shelf { display: grid; grid-template-columns: 1.2fr 1fr; gap: 1.5rem 2.5rem; align-items: center; }
	.shelf > div { display: grid; gap: 0.9rem; justify-items: start; }
	.shelf a { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.6rem; }
	.shelf span { display: grid; align-items: end; aspect-ratio: 1; overflow: hidden; border-radius: 2px; border-bottom: 5px solid var(--deep); background: linear-gradient(90deg, #e81c26 16.6%, #ff9b21 0 33.3%, #ffe234 0 50%, #6cc31d 0 66.6%, #3f7de8 0 83.3%, #6a35b5 0) top / 100% 5% no-repeat #1f3770; }
	.shelf img { width: 100%; height: 90%; object-fit: contain; object-position: bottom; }
	@media (max-width: 52rem) { :is(.pair, .shelf) { grid-template-columns: minmax(0, 1fr); } .who { width: 6rem; } }
</style>
