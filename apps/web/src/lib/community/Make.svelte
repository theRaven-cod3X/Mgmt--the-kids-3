<script lang="ts">
	// The world generator: the one lantern game that every age plays (public/shared-world.js), here for the crypto
	// community. It lives in this page only. A finished world is sent when its player shares it, and never before.
	import '../../../../../public/board-tools.css';
	import '../../../../../public/shared-world.css';
	import { onMount } from 'svelte';
	import type { Members } from './worlds.ts';

	type Speak = (text: string, values?: Record<string, unknown>) => string;
	type Props = {
		members?: Members;
		name: string | null;
		enter: () => void;
		/** Brings the game's own words in the language of the page. Without it the game speaks English. */
		words?: () => Promise<Speak>;
	};
	let { members, name, enter, words }: Props = $props();
	let place: HTMLElement;
	let finished: object | null = $state.raw(null);
	let said: 'no' | 'busy' | 'yes' | 'never' | 'failed' = $state('no');

	onMount(() => {
		let stop = () => {};
		let gone = false;
		void Promise.all([import('../../../../../public/shared-world.js'), import('../../../../../public/world-seed.js'), words?.()]).then(([game, seed, t]) => {
			if (gone) return;
			const shared = game.sharedWorld({
				view: 'adults',
				...(t ? { t } : {}),
				calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
				onState: (state) => {
					if (state.wide) return; // past the sixth board the world that can be shared stays the same
					const text = seed.gameAsText(state);
					if (!text !== !finished) said = 'no';
					finished = text;
				}
			});
			stop = shared.stop;
			place.append(shared.el);
		});
		return () => {
			gone = true;
			stop();
		};
	});

	async function share() {
		if (name === null) return enter();
		if (!members || !finished) return;
		said = 'busy';
		try {
			said = (await members.share(finished)) ? 'yes' : 'never';
		} catch {
			said = 'failed';
		}
	}
</script>

<div bind:this={place} class="make"></div>
{#if finished && members}
	<div class="share">
		<p role="status">
			{#if said === 'yes'}Your world is shared. You find it under Worlds.{:else if said === 'busy'}Sending…{:else if said === 'never'}This world cannot be shared.{:else if said === 'failed'}That did not work. Try again in a minute.{:else}Your world is finished. Others will see its land, its stars and its name, never who made it.{/if}
		</p>
		{#if said !== 'yes' && said !== 'never'}<button type="button" class="btn go" disabled={said === 'busy'} onclick={share}>Share this world</button>{/if}
	</div>
{/if}

<style>
	.make { min-height: calc(100dvh - var(--vn-top) - var(--vn-hud) - 58px); }
	.share { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; align-items: center; justify-content: center; padding: 1rem; }
	.make :global([hidden]) { display: none !important; }
	/* The game's own buttons, as Pip's workshop draws them. */
	:global(:where(.make, .share) .btn) { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 3rem; padding: 0.6rem 1rem; border: 0; border-radius: 12px; background: var(--pl-raise); color: var(--pl-word); font: 800 1rem / 1.15 Nunito, system-ui, sans-serif; cursor: pointer; }
	:global(:where(.make, .share) .btn:hover) { background: #2b4676; }
	:global(:where(.make, .share) .btn:is(.go, .primary)) { min-height: 3.5rem; padding: 0.6rem 1.4rem 0.85rem; background: var(--pl-go); color: var(--pl-deep); box-shadow: inset 0 -3px 0 #03452744; font-weight: 850; font-size: 1.08rem; }
	:global(:where(.make, .share) .btn:disabled) { opacity: 0.55; cursor: default; }
	:global(:where(.make) .btn[aria-pressed='true']) { background: var(--pl-here); color: var(--pl-deep); }
	:global(:where(.make) :is(h2, h3)) { font-weight: 850; line-height: 1.15; }
	:global(:where(.make) h2) { font-size: 1.75rem; }
</style>
