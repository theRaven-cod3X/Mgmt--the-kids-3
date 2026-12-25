<script lang="ts">
	// The game in this window: the pages of `dukat-wallet page` in a frame of their own, which reaches nothing of the app.
	// It may ask for two things (page/in-app.js): which wallet plays, and a signature. dukat-wallet reads what is to be
	// signed and takes only what belongs to the game, and the person says yes or no in the app's own dialog.
	import { app } from '#lib/app.svelte.ts';
	import { t } from '#lib/tongue.ts';

	const { at, onclose, onbrowser }: { at: string; onclose: () => void; onbrowser: () => void } = $props();
	const from = $derived(new URL(at).origin);
	let whole: HTMLElement | undefined = $state();
	let frame: HTMLIFrameElement | undefined = $state();
	const tell = (what: object) => frame?.contentWindow?.postMessage(what, from);

	// What the game saves, such as the city. The frame's own store is forgotten when the app closes.
	const KEEP = 'dukat-game';
	let kept: Record<string, string> = {};
	try {
		kept = JSON.parse(localStorage.getItem(KEEP) ?? '{}');
	} catch {
		// then it begins anew
	}
	const before = JSON.stringify(kept);
	function keep(key: string, value: string | null) {
		if (value === null) delete kept[key];
		else kept[key] = value;
		try {
			localStorage.setItem(KEEP, JSON.stringify(kept));
		} catch {
			// it is full: the game goes on, and what was saved last stays
		}
	}
	/** The page saves before it goes. If it does not answer, it goes all the same. */
	let goes: (() => void) | null = null;
	function leave(then: () => void) {
		goes = () => {
			goes = null;
			then();
		};
		tell({ dukat: 'leave' });
		setTimeout(() => goes?.(), 500);
	}

	type Asked = { dukat: number; do: string; address?: string; body?: string; key?: string; value?: string | null };
	async function answer({ do: what, address, body }: Asked): Promise<object> {
		if (what === 'account') return { out: app.me && { address: app.me.address, name: app.me.name } };
		if (what !== 'sign' || typeof body !== 'string') return { error: 'The app does not know this question.' };
		if (address !== app.me?.address) return { error: 'The app now shows another wallet. Look at the page again, then repeat this.', name: 'OtherAccount' };
		if (app.signing) return { error: 'The app is still busy with another signature.' };
		const landed = await app.sign({ do: 'played', body }, t('Done'));
		return landed ? { out: { ...landed, free: false } } : { error: 'This was not done.' };
	}
	async function hear({ source, origin, data }: MessageEvent) {
		if (!frame || source !== frame.contentWindow || origin !== from || typeof data?.dukat !== 'number') return;
		if (data.do === 'keep') return typeof data.key === 'string' && (data.value === null || typeof data.value === 'string') ? keep(data.key, data.value) : undefined;
		if (data.do === 'left') return goes?.();
		tell({ dukat: data.dukat, ...(await answer(data)) });
		frame?.focus();
	}

	$effect(() => {
		app.playing = true;
		return () => (app.playing = false);
	});
	// Another wallet was chosen.
	const who = $derived(app.me?.address);
	$effect(() => {
		if (who) tell({ dukat: 'account' });
	});
</script>

<svelte:window onmessage={hear} />

<section class="game" bind:this={whole} aria-label={t('The Block Worlds')}>
	<div class="acts">
		<button onclick={() => leave(onclose)}>{t('Leave the game')}</button>
		<button onclick={() => (document.fullscreenElement ? document.exitFullscreen() : whole?.requestFullscreen())}>{t('Whole screen')}</button>
		<button onclick={() => leave(onbrowser)}>{t('Open it in the browser')}</button>
	</div>
	<iframe bind:this={frame} name={before} src={at} title={t('The Block Worlds')} sandbox="allow-scripts allow-same-origin allow-forms allow-downloads" allow="fullscreen" onload={() => frame?.focus()}></iframe>
</section>

<style>
	.game {
		position: absolute;
		inset: 0;
		max-width: none;
		margin: 0;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		background: var(--well);
	}
	.acts {
		padding: 6px 10px;
	}
	iframe {
		width: 100%;
		height: 100%;
		border: 0;
	}
</style>
