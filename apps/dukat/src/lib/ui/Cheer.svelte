<script lang="ts">
	// Tells about quests that were done. It never takes the keyboard away, and it waits while something is being signed.
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { LEVELS } from '#lib/quests.ts';
	import { plural } from '#lib/words.ts';
	import Creature from './Creature.svelte';
	import Pixels from './Pixels.svelte';

	const now = $derived(app.signing ? null : (play.cheers[0] ?? null));
	const id = $derived(now?.id);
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
		{#if play.kept.party}<canvas class="burst" {@attach burst} aria-hidden="true"></canvas>{/if}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class={['cheer', now.level !== undefined && 'big']} onpointerenter={() => (held = true)} onpointerleave={() => (held = false)}>
			<div class="face">{#if now.level !== undefined}<Creature level={LEVELS[now.level]} size={72} />{:else}<Pixels icon="star" size={34} />{/if}</div>
			<div role="status">
				{#if now.level !== undefined}<h3>You are a {LEVELS[now.level].name} now</h3><p>Level {now.level + 1}. {LEVELS[now.level].says}</p>{/if}
				{#if now.stars}<p><b>{now.stars.name}</b>: {plural(now.stars.n, 'new star', 'new stars')}</p>{/if}
				{#if now.quests.length > 3}<p><b>{plural(now.quests.length, 'quest', 'quests')} done already</b>, for what you did before.</p>
				{:else}{#each now.quests as q (q.id)}<p>Quest done: <b>{q.name}</b></p>{/each}{/if}
				<p class="xp">+{now.xp} XP</p>
			</div>
			<div class="acts"><a href="/quests" onclick={away}>See it</a><button onclick={away}>Close</button></div>
		</div>
	{/key}
{/if}
