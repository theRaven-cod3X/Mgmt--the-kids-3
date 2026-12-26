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
	dialog { margin: auto; width: min(34rem, calc(100% - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; padding: 1.5rem; border: 2px solid #2f5a84; background: #12385c; color: #f4f1ff; font: 1.0625rem/1.5 Nunito, system-ui, sans-serif; color-scheme: dark; }
	dialog::backdrop { background: #050f1ddd; }
	h2 { font: 600 1.6rem / 1.15 Fredoka, Nunito, sans-serif; margin-bottom: 1rem; }
	.leave { min-height: 2.75rem; margin-top: 0.75rem; font-weight: 700; text-decoration: underline; cursor: pointer; }
	dialog :global(:is(button, input, textarea, a):focus-visible) { outline: 3px solid #ffe08a; outline-offset: 2px; }
	dialog :global(form) { display: grid; gap: 1rem; justify-items: start; }
	dialog :global(:is(textarea, input:not([type='radio'], [type='checkbox']))) { width: 100%; min-height: 2.75rem; padding: 0.5rem 0.75rem; border: 2px solid #2f5a84; border-radius: 0.6rem; background: #0a1f38; color: inherit; font-size: 1rem; }
	dialog :global(label.pick) { display: flex; gap: 0.75rem; align-items: center; min-height: 2.75rem; cursor: pointer; }
	dialog :global(label.pick input) { flex: none; width: 1.25rem; height: 1.25rem; }
	dialog :global([role='alert']) { color: #ffe08a; font-weight: 700; }
</style>
