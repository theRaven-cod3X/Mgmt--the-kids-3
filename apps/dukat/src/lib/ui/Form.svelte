<script lang="ts">
	// A form in a dialog: its fields, what went wrong, and the two buttons.
	import type { Snippet } from 'svelte';
	import { whyNot } from '#lib/api.ts';
	import type { SceneName } from '#lib/scenes.ts';
	import Dialog from './Dialog.svelte';
	import { t } from '#lib/tongue.ts';

	type Props = {
		title: string;
		/** The picture above the title. */
		is?: SceneName;
		go: string;
		wait?: string;
		danger?: boolean;
		disabled?: boolean;
		onclose: () => void;
		/** Closes the dialog when it ends well. */
		act: () => Promise<unknown>;
		children?: Snippet;
	};
	let { title, is, go, wait = t('One moment'), danger = false, disabled = false, onclose, act, children }: Props = $props();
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

<Dialog {title} {is} {onclose} stay={busy}>
	<form onsubmit={submit} oninput={() => (wrong = '')}>
		{@render children?.()}
		{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
		<div class="acts two">
			<button type="button" class={danger ? '' : 'cancel'} disabled={busy} onclick={onclose}>{danger ? t('Leave it as it is') : t('Cancel')}</button>
			<button class={danger ? 'cancel' : 'go'} disabled={busy || disabled}>{busy ? wait : go}</button>
		</div>
	</form>
</Dialog>
