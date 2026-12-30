<script lang="ts">
	// A small window over the community page. Escape and the close button leave it, and focus goes back to where it was.
	import type { Snippet } from 'svelte';

	let { title, close, children }: { title: string; close: () => void; children: Snippet } = $props();
	let box: HTMLDialogElement | undefined = $state();
	$effect(() => box?.showModal());
</script>

<dialog bind:this={box} aria-labelledby="dialog-title" onclose={close}>
	<h2 id="dialog-title">{title}</h2>
	{@render children()}
	<button type="button" class="leave" onclick={() => box?.close()}>Close</button>
</dialog>

<style>
	dialog { margin: auto; width: min(34rem, calc(100% - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; padding: 1.5rem; border: 1px solid #4f6997; border-radius: 14px; background: #20365e; color: #fff8ef; font: 1.0625rem/1.5 Nunito, system-ui, sans-serif; color-scheme: dark; }
	dialog::backdrop { background: #050a1cdd; }
	h2 { font-size: 1.75rem; font-weight: 850; line-height: 1.15; margin-bottom: 1rem; }
	.leave { min-height: 2.75rem; margin-top: 0.75rem; font-weight: 700; text-decoration: underline; cursor: pointer; }
	dialog :global(:is(button, input, textarea, a):focus-visible) { outline: 3px solid #ffd888; outline-offset: 2px; }
	dialog :global(form) { display: grid; gap: 1rem; justify-items: start; }
	dialog :global(:is(textarea, select, input:not([type='radio'], [type='checkbox']))) { width: 100%; min-height: 2.75rem; padding: 0.5rem 0.75rem; border: 2px solid #4f6997; border-radius: 0.6rem; background: #0a1531; color: inherit; font-size: 1rem; }
	/* The app's buttons in the colours of this place. */
	dialog :global(.bg-wait) { background: #0a1531; color: inherit; }
	dialog :global(.bg-go) { border: 0; background: #82eac3; color: #14173a; box-shadow: inset 0 -3px 0 #03452744; }
	dialog :global(label.pick) { display: flex; gap: 0.75rem; align-items: center; min-height: 2.75rem; cursor: pointer; }
	dialog :global(label.pick input) { flex: none; width: 1.25rem; height: 1.25rem; }
	dialog :global([role='alert']) { color: #ffd888; font-weight: 700; }
</style>
