<script lang="ts">
	// Reports a shared world, with the same reasons and rules as the gallery (public/reports.js).
	import { REPORT_NOTE_MAX, REPORT_REASONS } from 'pip-core/reports';
	import Action from '#lib/ui/Action.svelte';
	import Dialog from './Dialog.svelte';
	import type { Report, World } from './worlds.ts';

	let { world, report, close }: { world: World; report: Report; close: () => void } = $props();
	let reason = $state('');
	let note = $state('');
	let faith = $state(false);
	let busy = $state(false);
	let failed = $state(false);
	let receipt = $state('');

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		failed = false;
		try {
			receipt = await report(world.id, reason, note.trim());
		} catch {
			failed = true;
		}
		busy = false;
	}
</script>

<Dialog title="Report this world" {close}>
	{#if receipt}
		<p role="status">Thank you. Your report {receipt} has arrived.</p>
		<p>When three different people report a world, it is flagged as sensitive and shown only after a warning. What the law forbids is removed.</p>
	{:else}
		<form onsubmit={send}>
			<fieldset>
				<legend>Why?</legend>
				{#each REPORT_REASONS as one (one)}
					<label class="pick"><input type="radio" name="reason" value={one} required bind:group={reason} />
						{one === 'illegal' ? 'It breaks the law' : one === 'hateful' ? 'It is hateful' : one === 'sexual' ? 'It is sexual' : one === 'personal-data' ? 'It shows personal data' : one === 'spam' ? 'It is spam' : 'Something else'}
					</label>
				{/each}
			</fieldset>
			<label for="note">In your own words, if you like</label>
			<textarea id="note" rows="3" maxlength={REPORT_NOTE_MAX} bind:value={note}></textarea>
			<label class="pick"><input type="checkbox" required bind:checked={faith} />I report this in good faith: as far as I know, what I say is true.</label>
			{#if failed}<p role="alert">The report could not be sent. Try again later.</p>{/if}
			<Action kind="go" type="submit">Send the report</Action>
		</form>
	{/if}
</Dialog>
