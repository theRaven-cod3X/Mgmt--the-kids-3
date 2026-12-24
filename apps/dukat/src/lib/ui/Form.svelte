<script lang="ts">
	// A form in a dialog: its fields, what went wrong, and the two buttons.
	import type { Snippet } from 'svelte';
	import { whyNot } from '#lib/api.ts';
	import Dialog from './Dialog.svelte';

	type Props = {
		title: string;
		go: string;
		wait?: string;
		danger?: boolean;
		disabled?: boolean;
		onclose: () => void;
		/** Closes the dialog when it ends well. */
		act: () => Promise<unknown>;
		children?: Snippet;
	};
	let { title, go, wait = 'One moment', danger = false, disabled = false, onclose, act, children }: Props = $props();
	let wrong = $state('');
	let busy = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		wrong = '';
		busy = true;
		try {
			await act();
			onclose();
		} catch (x) {
			wrong = whyNot(x);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog {title} {onclose} stay={busy}>
	<form onsubmit={submit}>
		{@render children?.()}
		{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
		<div class="acts two">
			<button type="button" class={danger ? '' : 'cancel'} disabled={busy} onclick={onclose}>{danger ? 'Leave it as it is' : 'Cancel'}</button>
			<button class={danger ? 'cancel' : 'go'} disabled={busy || disabled}>{busy ? wait : go}</button>
		</div>
	</form>
</Dialog>
