<script lang="ts">
	// Maya's and Tayo's books. Each has a code of its own, and Pip's books are open to everybody.
	import Action from '#lib/ui/Action.svelte';
	import { languageName, type Locale } from '#lib/i18n/languages.ts';
	import Dialog from './Dialog.svelte';
	import type { Book, Opened, Shelf } from './books.ts';

	let { shelf }: { shelf: Shelf } = $props();

	const MAYA: Book[] = [
		{ key: 'maya', title: 'Crypto and Covenant', pages: 259, colour: '#b0413e', cells: ['.........', '..#...#..', '.###.###.', '.#######.', '.#######.', '..#####..', '...###...', '....#....', '.........'] },
		{ key: 'maya-2', title: 'Technical Companion', pages: 252, colour: '#2f7f86', cells: ['.........', '..###....', '.#...#...', '.#...###.', '.#...#.#.', '..###..#.', '.......#.', '.........', '.........'] }
	];
	const TAYO: Book[] = [
		{ key: 'tayo', title: 'Book III Handbook', pages: 0, colour: '#c98a1b', cells: ['.........', '.........', '.###.###.', '.#..#..#.', '.#..#..#.', '.#..#..#.', '.###.###.', '....#....', '.........'] }
	];

	let book: Book | null = $state(null);
	let code = $state('');
	let adult = $state(false);
	let opened: Opened | null = $state(null);
	let language = $state('en');
	let busy = $state(false);
	let failed = $state(false);

	function take(one: Book) {
		book = one;
		opened = null;
		failed = adult = busy = false;
		language = 'en';
	}
	function close() {
		book = null;
		code = '';
	}
	async function open(event: SubmitEvent) {
		event.preventDefault();
		const asked = book;
		if (!asked || busy) return;
		busy = true;
		const said = await shelf.open(asked.key, code.trim());
		if (book !== asked) return;
		opened = said;
		busy = false;
	}
	async function read(event: SubmitEvent) {
		event.preventDefault();
		const asked = book;
		if (!asked || busy) return;
		busy = true;
		failed = false;
		try {
			const address = URL.createObjectURL(await shelf.read(asked.key, code.trim(), language));
			const link = document.createElement('a');
			link.href = address;
			link.download = `${asked.key}${language === 'en' ? '' : '-' + language}.pdf`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(address), 60_000);
		} catch {
			failed = true;
		}
		busy = false;
	}
</script>

{#snippet cover(one: Book)}
	<button type="button" class="book" style:--cover={one.colour} onclick={() => take(one)}>
		<span class="front">
			<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
				{#each one.cells as row, y (y)}{#each row as sign, x (x)}{#if sign === '#'}<rect {x} {y} width="0.92" height="0.92" />{/if}{/each}{/each}
			</svg>
			<span class="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg></span>
		</span>
		<b>{one.title}</b>
		<span class="small">Opens with its own code</span>
	</button>
{/snippet}

<section aria-labelledby="books-title">
	<h2 id="books-title">The bookshelf</h2>
	<p>The project’s idea and its cryptography, told by two voices. Each book has a code of its own, which its author gives you.</p>
	<div class="shelves">
		<div class="maya">
			<h3>Maya, the reason</h3>
			<div class="books">{#each MAYA as one (one.key)}{@render cover(one)}{/each}</div>
		</div>
		<div>
			<h3>Tayo, the vision</h3>
			<div class="books">{#each TAYO as one (one.key)}{@render cover(one)}{/each}</div>
		</div>
		<div>
			<h3>Pip’s own books</h3>
			<p>Stories about feelings, fears and robots, in many languages. No code needed.</p>
			<Action href="https://malign.me/pip-books.html" plain>Open Pip’s books</Action>
		</div>
	</div>
</section>

{#if book}
	<Dialog title={book.title} {close}>
		{#if opened && typeof opened === 'object'}
			<form onsubmit={read}>
				<p role="status">The book is open.</p>
				{#if opened.languages.length > 1}
					<label for="book-language">Language</label>
					<select id="book-language" bind:value={language}>
						{#each opened.languages as one (one)}<option value={one} lang={one}>{languageName(one as Locale)}</option>{/each}
					</select>
				{/if}
				{#if failed}<p role="alert">The book could not be loaded. Try again in a minute.</p>{/if}
				<Action kind="go" type="submit">Get the book (PDF)</Action>
			</form>
		{:else}
			<form onsubmit={open}>
				{#if book.pages}<p>{book.pages} pages, for readers of 18 and over.</p>{:else}<p>For readers of 18 and over.</p>{/if}
				<label for="book-code">The code of this book</label>
				<input id="book-code" type="password" maxlength="40" required autocomplete="off" autocapitalize="none" spellcheck="false" dir="ltr" bind:value={code} />
				<label class="pick"><input type="checkbox" required bind:checked={adult} /><span>I am 18 or older</span></label>
				{#if opened}
					<p role="alert">
						{#if opened === 'wrong'}This code does not open this book.{:else if opened === 'missing'}This book is not here to read yet.{:else if opened === 'wait'}Too many tries. Wait a minute.{:else}The server does not answer. Try again in a minute.{/if}
					</p>
				{/if}
				<Action kind="go" type="submit">Open the book</Action>
			</form>
		{/if}
	</Dialog>
{/if}

<style>
	.shelves { display: grid; grid-template-columns: 2fr 1fr 1.2fr; gap: 2rem; margin-top: 1.75rem; }
	.shelves > div { display: grid; gap: 1rem; align-content: start; justify-items: start; }
	.shelves h3 { color: var(--pl-here); }
	.books { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 13rem)); gap: 1.25rem; width: 100%; align-items: start; }
	.book { display: grid; gap: 0.35rem; text-align: start; cursor: pointer; }
	.book b { font-size: 1.1rem; line-height: 1.2; }
	.front { position: relative; display: grid; place-items: center; aspect-ratio: 3 / 4; margin-bottom: 0.35rem; border-radius: 3px 10px 10px 3px; background: linear-gradient(90deg, #0004 0 6%, #fff3 6% 7.5%, transparent 7.5%), var(--cover); border-bottom: 6px solid #f6f3ff; }
	.front > svg { width: 66%; fill: #fff3d6; }
	.lock { position: absolute; inset-block-end: 0.6rem; inset-inline-end: 0.6rem; display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 8px; background: #14173a; }
	.lock svg { width: 1.35rem; fill: none; stroke: #ffd888; stroke-width: 2; stroke-linejoin: round; }
	.book:hover .front { translate: 0 -4px; }
	@media (prefers-reduced-motion: no-preference) { .front { transition: translate 0.15s; } }
	@media (max-width: 60rem) { .shelves { grid-template-columns: 1fr 1fr; } .maya { grid-column: 1 / -1; } }
	@media (max-width: 45rem) { .shelves { grid-template-columns: minmax(0, 1fr); } .books { grid-template-columns: repeat(2, minmax(0, 11rem)); gap: 1rem; } }
</style>
