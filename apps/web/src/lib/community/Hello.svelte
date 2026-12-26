<script lang="ts">
	// Pip introduces himself to the crypto community, a sentence or two at a time.
	import Pip from './Pip.svelte';

	let { close }: { close: () => void } = $props();
	const LAST = 3;
	let at = $state(0);
</script>

<section class="hello" aria-label="Pip introduces himself">
	<div class="pip"><Pip /></div>
	<p role="status">
		{#if at === 0}Hello, I’m Pip. I flew here from Mars, my home, and I am new on Earth.{:else if at === 1}Here we make worlds. You draw, I draw with you, and Beep draws against us.{:else if at === 2}A world can also grow on the chain. There the validators play every game again before it counts.{:else}The coins here are for testing only. Never tell anybody your secret words, not even me.{/if}
	</p>
	<div class="ways">
		{#if at < LAST}<button type="button" class="on" onclick={() => (at += 1)}>Next</button>{/if}
		{#if at === LAST}<a class="on" href="#play" onclick={close}>Play</a>{/if}
		<button type="button" onclick={close}>{at < LAST ? 'Skip' : 'Close'}</button>
	</div>
</section>

<style>
	.hello { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.75rem 1.1rem; align-items: center; padding-block: 0.75rem; }
	.pip { width: 3.1rem; }
	p { position: relative; padding: 0.8rem 1.1rem; border-radius: 12px; background: #f6f3ff; color: #14173a; font-weight: 750; line-height: 1.35; max-width: none; }
	p::before { content: ''; position: absolute; inset-inline-start: -0.5rem; top: calc(50% - 0.5rem); width: 1rem; height: 1rem; background: inherit; transform: rotate(45deg); }
	.ways { display: flex; gap: 0.5rem; }
	.ways > * { display: inline-flex; align-items: center; text-decoration: none; }
	:is(button, a) { min-height: 2.75rem; padding: 0.4rem 1.1rem; border-radius: 12px; background: var(--pl-raise); font-weight: 800; cursor: pointer; }
	.ways > .on { background: var(--pl-go); color: var(--pl-deep); }
	@media (max-width: 45rem) {
		.hello { grid-template-columns: auto minmax(0, 1fr); }
		.pip { width: 2.6rem; }
		.ways { grid-column: 2; }
	}
</style>
