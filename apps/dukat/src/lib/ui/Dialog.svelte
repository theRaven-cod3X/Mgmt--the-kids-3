<script lang="ts">
	// A native modal. It is there only while it is open, so every form begins empty.
	import type { Snippet } from 'svelte';

	type Props = { title: string; onclose: () => void; stay?: boolean; children: Snippet };
	let { title, onclose, stay = false, children }: Props = $props();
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
		<h1 {id} class="title">{title}</h1>
		{@render children()}
	</div>
</dialog>
