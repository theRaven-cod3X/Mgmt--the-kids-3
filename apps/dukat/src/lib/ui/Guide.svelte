<script lang="ts">
	// Pip in the corner. He speaks once about a thing, waits for a while between two, and can be sent away.
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.ts';
	import { lines, type Line } from '#lib/guide.ts';
	import { play } from '#lib/play.svelte.ts';
	import { LEVELS } from '#lib/quests.ts';
	import { seasonOf } from '#lib/season.ts';
	import { t } from '#lib/tongue.ts';
	import Pip from './Pip.svelte';

	let { toVote, toAnswer, toOpen }: { toVote: number; toAnswer: number; toOpen: number } = $props();
	const today = seasonOf(new Date()).id;
	const all = $derived(
		lines({
			room: page.url.pathname,
			wallet: Boolean(app.me),
			chain: Boolean(app.node?.chain),
			running: Boolean(app.node?.running),
			waits: Boolean(app.node?.next?.waits),
			answers: Boolean(app.node?.answers),
			signs: play.facts.signs,
			late: app.late,
			jailed: Boolean(app.here?.jailed),
			noBackup: play.backups?.length === 0 && !app.node?.shared,
			lowDisk: Boolean(app.node?.chain) && (app.node?.freeGb ?? 99) < 5,
			toVote,
			toAnswer,
			toOpen,
			worlds: play.facts.worlds,
			fossils: play.kept.dug.n,
			kinds: play.facts.kinds,
			level: LEVELS[play.level].name,
			birthday: today === 'birthday',
			christmas: today === 'christmas',
			next: play.open[0]
		})
	);
	const said = new Set<string>();
	let now = $state<Line | null>(null);
	let away: ReturnType<typeof setTimeout>;
	const quiet = $derived(Boolean(app.signing || play.cheers.length || play.away));

	function say(line: Line | undefined, stay: number) {
		clearTimeout(away);
		now = line ?? null;
		if (!line) return;
		said.add(line.id);
		if (stay) away = setTimeout(() => (now = null), stay);
	}
	const fresh = $derived(all.filter((l) => !said.has(l.id)));
	// By himself he speaks when a room opens, and when something needs a hand.
	const care = $derived(all.find((l) => l.care)?.id);
	const room = $derived(page.url.pathname);
	$effect(() => {
		void [care, room];
		if (!play.kept.guide || quiet) return;
		const t = setTimeout(() => say(all.find((l) => !said.has(l.id)), 14000), 1600);
		return () => clearTimeout(t);
	});
	/** Asked by a press, he goes on to the next thing, and begins again after the last. */
	function ask() {
		if (!fresh.length) said.clear();
		say(all.find((l) => !said.has(l.id) && l.id !== now?.id) ?? all[0], 0);
	}
</script>

{#if play.kept.guide && !quiet}
	<div class="guide">
		{#if now}
			<div class={['says', now.care && 'care']}>
				<p role="status">{now.text}</p>
				<div class="acts">{#if now.at}<a href={now.at} onclick={() => (now = null)}>{now.go}</a>{/if}<button onclick={() => (now = null)}>{t('Thanks')}</button><button onclick={() => { now = null; play.set('guide', false); }}>{t('Be quiet')}</button></div>
			</div>
		{/if}
		<button class="pip" onclick={ask} aria-label={t('Ask Pip')} title={t('Ask Pip')}><Pip size={52} worried={Boolean(care)} /></button>
	</div>
{/if}
