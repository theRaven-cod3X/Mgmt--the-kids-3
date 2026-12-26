<script lang="ts">
	// Opens a player of this device with its PIN, so that nobody else at the same screen likes or takes back in its name.
	import Action from '#lib/ui/Action.svelte';
	import Dialog from './Dialog.svelte';
	import type { Members } from './worlds.ts';

	let { members, player, close }: { members: Members; player: string; close: () => void } = $props();
	const players = $derived(members.players());
	let which: number | null = $state(null);
	let pin = $state('');
	let busy = $state(false);
	let answer: 'wrong' | 'failed' | number | null = $state(null);

	async function enter(event: SubmitEvent) {
		event.preventDefault();
		if (busy || which === null) return;
		busy = true;
		answer = null;
		try {
			const said = await members.open(which, pin);
			if (said === 'open') return close();
			answer = said;
		} catch {
			answer = 'failed';
		}
		pin = '';
		busy = false;
	}
</script>

<Dialog title="Open your player" {close}>
	{#if !players.length}
		<p>Liking and sharing need a game account. Sign in to the game first, then come back.</p>
		<p><a href={player} rel="external">Sign in to the game</a></p>
	{:else if which === null}
		<p>Who are you?</p>
		<div class="who">
			{#each players as p, i (i)}<Action onclick={() => (which = i)}>{p.name || 'Player'}</Action>{/each}
		</div>
	{:else}
		<form onsubmit={enter}>
			<label for="pin">PIN of {players[which]?.name || 'Player'}</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input id="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" required autofocus bind:value={pin} />
			{#if answer !== null}
				<p role="alert">{answer === 'wrong' ? 'That is not the PIN.' : answer === 'failed' ? 'Your account could not be opened. Try again.' : `Too many wrong tries. Try again in ${answer} seconds.`}</p>
			{/if}
			<Action kind="go" type="submit">Open</Action>
		</form>
	{/if}
</Dialog>

<style>
	.who { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.75rem; }
	a { text-decoration: underline; }
</style>
