<script lang="ts">
	// A native modal. It is there only while it is open, so every form begins empty.
	import type { Snippet } from 'svelte';
	import type { SceneName } from '#lib/scenes.ts';
	import Banner from './Banner.svelte';

	type Props = { title: string; /** The picture above the title. */ is?: SceneName; onclose: () => void; stay?: boolean; children: Snippet };
	let { title, is, onclose, stay = false, children }: Props = $props();
	const id = $props.id();

	function open(dialog: HTMLDialogElement) {
		dialog.showModal();
	}
</script>

<dialog
	{@attach open}
	aria-labelledby={id}
	oncancel={(e) => {
		e.preventDefault();
		if (!stay) onclose();
	}}
	onclose={() => onclose()}
>
	<div class="sheet">
		{#if is}<div class="pic">{#key is}<Banner {is} />{/key}</div>{/if}
		<h1 {id} class="title">{title}</h1>
		{@render children()}
	</div>
</dialog>

<style>
	/* The fields come first where there is little height. */
	@media (max-height: 600px) {
		.pic {
			display: none;
		}
	}
</style>
