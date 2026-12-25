<script lang="ts" module>
	// What the node is being told to do. One thing at a time, whichever screen asked for it.
	import { nodeDo, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import type { Task } from '#lib/types.ts';

	export const work = $state({ now: '', wrong: '', done: '' });

	/** Does these one after another, says what it is at, and gives what the last one said, or null when one failed. */
	export async function run(says: string, done: string, ...tasks: (Task | (() => Promise<void>))[]): Promise<string | null> {
		work.now = says;
		work.wrong = work.done = '';
		let out = '';
		try {
			for (const task of tasks) {
				if (typeof task === 'function') await task();
				else out = await nodeDo(task);
			}
			work.done = done;
			return out;
		} catch (e) {
			work.wrong = whyNot(e);
			return null;
		} finally {
			work.now = '';
			await app.refresh();
		}
	}
</script>

<div aria-live="polite" style="display:grid;gap:12px">
	{#if work.now}<p class="note">{work.now}</p>
	{:else if work.wrong}<p class="wrong block">{work.wrong}</p>
	{:else if work.done}<p class="block"><b>{work.done}</b></p>{/if}
</div>
