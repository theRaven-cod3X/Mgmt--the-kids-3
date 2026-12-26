<script lang="ts">
	// Tells about quests that were done. It never takes the keyboard away, and it waits while something is being signed or the film for a return runs.
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { LEVELS } from '#lib/quests.ts';
	import { SPECIES } from '#lib/fossils.ts';
	import Creature from './Creature.svelte';
	import Pixels from './Pixels.svelte';
	import Rich from './Rich.svelte';
	import Shape from './Shape.svelte';
	import { t, units } from '#lib/tongue.ts';

	const now = $derived(app.signing || play.away ? null : (play.cheers[0] ?? null));
	const id = $derived(now?.id);
	/** The game has its buttons in the usual corner. */
	const aside = $derived(page.url.pathname === '/worlds');
	const fossil = $derived(SPECIES.find((s) => s.id === now?.fossil));
	const at = $derived(now?.chapters ? '/node?view=cockpit' : fossil ? '/museum' : '/quests');
	/** With others waiting, each one is shorter. */
	const stay = $derived(play.cheers.length > 1 ? 2600 : now?.level === undefined ? 5500 : 8500);
	const away = () => void play.cheers.shift();
	let held = $state(false);
	$effect(() => {
		if (id === undefined || held) return;
		const t = setTimeout(away, stay);
		return () => clearTimeout(t);
	});

	/** Squares that fly out of the corner, once. */
	function burst(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d');
		if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		canvas.width = innerWidth;
		canvas.height = innerHeight;
		const style = getComputedStyle(document.documentElement);
		const inks = ['--c1', '--c2', '--c3', '--c4', '--c5', '--hue'].map((c) => style.getPropertyValue(c));
		const big = now?.level !== undefined;
		const bits = Array.from({ length: big ? 150 : 50 }, (_, i) => ({
			x: innerWidth - 60 - Math.random() * 260,
			y: innerHeight - 60,
			vx: (Math.random() - (big ? 0.75 : 0.6)) * (big ? 15 : 9),
			vy: -6 - Math.random() * (big ? 17 : 9),
			s: 6 + Math.floor(Math.random() * 3) * 3,
			ink: inks[i % inks.length]
		}));
		let frame = 0;
		let was = performance.now();
		const go = (t: number) => {
			const dt = Math.min(3, (t - was) / 16.7);
			was = t;
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			let some = false;
			for (const b of bits) {
				b.vy += 0.42 * dt;
				b.x += b.vx * dt;
				b.y += b.vy * dt;
				if (b.y > canvas.height) continue;
				some = true;
				ctx.fillStyle = b.ink;
				ctx.fillRect(Math.round(b.x / 3) * 3, Math.round(b.y / 3) * 3, b.s, b.s);
			}
			if (some) frame = requestAnimationFrame(go);
		};
		frame = requestAnimationFrame(go);
		return () => cancelAnimationFrame(frame);
	}
</script>

{#if now}
	{#key now.id}
		{#if play.kept.party}<canvas class={['burst', aside && 'aside']} {@attach burst} aria-hidden="true"></canvas>{/if}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class={['cheer', now.level !== undefined && 'big', aside && 'aside']} onpointerenter={() => (held = true)} onpointerleave={() => (held = false)}>
			<div class="face">{#if now.level !== undefined}<Creature level={LEVELS[now.level]} size={72} />{:else if fossil}<Shape rows={fossil.rows} size={46} />{:else if now.chapters}<Pixels icon="tower" size={36} />{:else}<Pixels icon="star" size={34} />{/if}</div>
			<div role="status">
				{#if now.level !== undefined}<h3>{t('You are a {0} now', t(LEVELS[now.level].name))}</h3><p>{t('Level {0}', now.level + 1)}. {t(LEVELS[now.level].says)}</p>{/if}
				{#if now.chapters}<h3>{t(now.chapters[now.chapters.length - 1].name)}</h3><p>{now.chapters.length > 1 ? t('The keeper’s log begins with {0|page|pages}, for what you did before.', now.chapters.length) : t('A new page in the keeper’s log.')}</p>{/if}
				{#if fossil}<h3>{t(fossil.name)}</h3><p>{t('A new kind of fossil, from a block you made.')}{fossil.one >= 20 ? ' ' + t('Only one block in {0} has one.', fossil.one) : ''}</p>{/if}
				{#if now.stars}<p><b>{now.stars.name}</b>: {t('{0|new star|new stars}', now.stars.n)}</p>{/if}
				{#if now.quests.length > 3}<p><Rich text={t('**{0|quest|quests} done already**, for what you did before.', now.quests.length)} /></p>
				{:else}{#each now.quests as q (q.id)}<p>{t('Quest done:')} <b>{t(q.name)}</b></p>{/each}{/if}
				{#if now.xp}<p class="xp">{units('+' + now.xp + ' XP')}</p>{/if}
			</div>
			<div class="acts"><a href={at} onclick={away}>{t('See it')}</a><button onclick={away}>{t('Close')}</button></div>
		</div>
	{/key}
{/if}
