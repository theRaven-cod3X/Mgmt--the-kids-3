<script lang="ts">
	// Names a player's own world. The server marks a rude name as 18+ even when its maker does not.
	import Action from '#lib/ui/Action.svelte';
	import Dialog from './Dialog.svelte';
	import type { Members, World } from './worlds.ts';

	let { world, members, close }: { world: World; members: Members; close: () => void } = $props();
	// svelte-ignore state_referenced_locally
	let name = $state(world.named ? (world.ownName ?? world.name ?? '') : '');
	// svelte-ignore state_referenced_locally
	let adult = $state(!!world.adultName);
	let busy = $state(false);
	let failed = $state(false);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		failed = false;
		try {
			await members.rename(world.id, name.trim(), adult);
			return close();
		} catch {
			failed = true;
		}
		busy = false;
	}
</script>

<Dialog title="Name your world" {close}>
	<form onsubmit={save}>
		<label for="world-name">Its name</label>
		<!-- svelte-ignore a11y_autofocus -->
		<input id="world-name" maxlength="24" autocomplete="off" autofocus dir="auto" bind:value={name} />
		<p>2 to 24 letters or digits. Leave it empty for a made-up name.</p>
		<label class="pick"><input type="checkbox" bind:checked={adult} />This name is for adults (18+)</label>
		<p>Whoever has not switched on “Show sensitive” sees a made-up name instead.</p>
		{#if failed}<p role="alert">This name could not be saved. Use letters, digits, spaces and hyphens.</p>{/if}
		<Action kind="go" type="submit">Save the name</Action>
	</form>
</Dialog>
