<script lang="ts">
	// Pip's books, shown as on his own page for children (playground/pip-books.html): choose one, a language, and read.
	// The four for readers of 18 and over open only on /books.html, after a sign-in (server/adult-books.js).
	import Action from '#lib/ui/Action.svelte';
	import { BOOK_LANGUAGES, pdfOf } from './pip-books.ts';
	import ai from './covers/ai.svg';
	import dreams from './covers/dreams.svg';
	import grown from './covers/grown.svg';
	import heart from './covers/heart.svg';
	import little from './covers/little.webp';
	import map from './covers/map.svg';
	import pets from './covers/pets.webp';
	import roof from './covers/roof.svg';
	import still from './covers/still.svg';
	import weather from './covers/weather.svg';

	/** `whole`: the picture is a finished cover, and needs no ground behind it. */
	type Book = { key: string; title: string; cover: string; whole?: boolean };
	const YOURS: Book[] = [
		{ key: 'roof', title: 'Pip on the Rooftop', cover: roof },
		{ key: 'grown', title: 'Pip for Grown-ups', cover: grown },
		{ key: 'heart', title: 'Pip for Kids at Heart', cover: heart },
		{ key: 'little', title: 'The Little Book of Pip', cover: little, whole: true }
	];
	const TOGETHER: Book[] = [
		{ key: 'dreams', title: 'Pip Dreams', cover: dreams },
		{ key: 'weather', title: 'Pip and the Weather Inside', cover: weather },
		{ key: 'map', title: 'Pip’s Map of Brave', cover: map },
		{ key: 'still', title: 'Still Dreaming', cover: still },
		{ key: 'ai', title: 'Pip and the Not-So-Scary AI', cover: ai },
		{ key: 'pets', title: 'Pip for Cats and Dogs', cover: pets, whole: true }
	];

	let { locale }: { locale: string } = $props();
	let adult = $state(true);
	let picked = $state('roof');
	let chosen: string | null = $state(null);
	const language = $derived(chosen ?? (locale in BOOK_LANGUAGES ? locale : 'en'));
	const shelf = $derived(adult ? YOURS : TOGETHER);
	const book = $derived(shelf.find((one) => one.key === picked) ?? shelf[0]);

	function turn(to: boolean) {
		adult = to;
		picked = (to ? YOURS : TOGETHER)[0].key;
	}
</script>

{#snippet ages(key: string)}
	{#if key === 'roof'}Ages 18 to 24{:else if key === 'grown' || key === 'little'}Grown-ups{:else if key === 'heart'}Kids at heart{:else if key === 'dreams'}Ages 3 to 5{:else if key === 'weather'}Ages 6 to 8{:else if key === 'map'}Ages 9 to 12{:else if key === 'still'}Ages 13 to 17{:else}Every age{/if}
{/snippet}

<section aria-labelledby="pip-books-title">
	<h2 id="pip-books-title">Pip’s little books</h2>
	<div class="who" role="group" aria-label="Who is reading?">
		<button type="button" aria-pressed={adult} onclick={() => turn(true)}><span aria-hidden="true">🌇</span>For you, 18+</button>
		<button type="button" aria-pressed={!adult} onclick={() => turn(false)}><span aria-hidden="true">🌙</span>To read with a child</button>
	</div>
	<ul>
		{#each shelf as one (one.key)}
			<li>
				<button type="button" aria-pressed={book.key === one.key} onclick={() => (picked = one.key)}>
					<span class={['cover', one.whole && 'whole']}><img src={one.cover} alt="" loading="lazy" />{#if adult}<i>18+</i>{/if}</span>
					<b lang="en" translate="no">{one.title}</b>
					<small>{@render ages(one.key)}</small>
				</button>
			</li>
		{/each}
	</ul>
	<div class="picked">
		<p class="about" role="status">
			{#if book.key === 'roof'}First times: a room, a job, a vote, a broken heart. With numbers to call. 50 pages.{:else if book.key === 'grown'}How to read with a child, and gentle pages for a goodbye. 50 pages.{:else if book.key === 'heart'}Old stories, new dreams and small brave steps, for everyone who has been young for a long time. Large print. 50 pages.{:else if book.key === 'little'}The whole first book. It also talks about death, so read it together. 66 pages.{:else if book.key === 'dreams'}A bridge to the moon, hops, stomps and one brave little step. Read it on a lap. 50 pages.{:else if book.key === 'weather'}The weather inside, four ways to cool down, and brave steps. 50 pages.{:else if book.key === 'map'}A map to write in: dreams, storms, a quiet lake and a ladder for fears. 50 pages.{:else if book.key === 'still'}Dreams, loud emotions, and fears that don’t get to drive. With numbers to call. 50 pages.{:else if book.key === 'ai'}A Christmas picture book: an AI is nothing to be afraid of. 19 pages.{:else}A joke book to read to your pet in a silly voice. 65 pages.{/if}
		</p>
		{#if adult}
			<Action kind="go" href="/books.html#pip-18" plain>Sign in and read</Action>
			<p class="small">These books speak openly about loss, worry and hard days. They are free, and nobody keeps a list of who reads what.</p>
		{:else}
			<div class="get">
				<label for="pip-language">Pick a language</label>
				<select id="pip-language" value={language} onchange={(event) => (chosen = event.currentTarget.value)}>
					{#each Object.entries(BOOK_LANGUAGES) as [code, called] (code)}<option value={code} lang={code.length === 2 ? code : undefined}>{called}</option>{/each}
				</select>
				<Action kind="go" href={pdfOf(book.key, language)} plain>Get PDF</Action>
			</div>
			<p class="small">Free, 1 to 3 MB. If a book doesn’t open, it is still on its way.</p>
		{/if}
	</div>
</section>

<style>
	.who { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; margin-bottom: 1.25rem; }
	.who button { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 3.25rem; padding-inline: 1.25rem; border-radius: 14px; background: var(--pl-raise); font-weight: 800; cursor: pointer; }
	.who [aria-pressed='true'] { background: var(--pl-here); color: var(--pl-deep); }
	ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; }
	li { flex: 0 1 11rem; min-width: 8rem; }
	li button { display: grid; gap: 0.2rem; align-content: start; justify-items: center; width: 100%; height: 100%; padding: 0.5rem 0.5rem 0.9rem; border-radius: 14px; text-align: center; cursor: pointer; }
	li button:hover, li [aria-pressed='true'] { background: var(--pl-raise); }
	li b { margin-top: 0.5rem; line-height: 1.2; }
	li [aria-pressed='true'] b { text-decoration: underline 3px var(--pl-here); text-underline-offset: 0.3em; }
	small { color: var(--pale); font-size: 0.9rem; font-weight: 650; }
	.cover { position: relative; width: 100%; aspect-ratio: 24 / 17; overflow: hidden; border-radius: 2px; border-bottom: 5px solid var(--deep); background: linear-gradient(90deg, #e81c26 16.6%, #ff9b21 0 33.3%, #ffe234 0 50%, #6cc31d 0 66.6%, #3f7de8 0 83.3%, #6a35b5 0) top / 100% 5% no-repeat #1f3770; }
	img { position: absolute; inset: auto 0 0; width: 100%; height: 90%; object-fit: contain; object-position: bottom; }
	.whole { background: #8fa3e2; }
	.whole img { height: 100%; }
	i { position: absolute; inset-block-start: 9%; inset-inline-end: 0; padding: 0.05rem 0.45rem; background: var(--pl-deep); color: #fff; font: 900 0.9rem Nunito, sans-serif; }
	.picked { display: grid; justify-items: center; gap: 0.9rem; margin-top: 1.25rem; text-align: center; }
	.about { font-size: 1.1rem; font-weight: 750; max-width: 44ch; }
	.get { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0.75rem; font-weight: 800; }
	select { min-height: 3rem; max-width: 100%; padding-inline: 1rem; border-radius: 12px; background: var(--pl-raise); color: inherit; font-size: 1rem; }
	@media (max-width: 45rem) { ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); } li { min-width: 0; } }
</style>
