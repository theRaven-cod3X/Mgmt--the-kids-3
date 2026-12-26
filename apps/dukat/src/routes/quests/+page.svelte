<script lang="ts">
	import { play } from '#lib/play.svelte.ts';
	import { CHAPTERS, isDone, LEVELS, offered, QUESTS, STAR_XP } from '#lib/quests.ts';
	import { count } from '#lib/words.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import Creature from '#lib/ui/Creature.svelte';
	import Next from '#lib/ui/Next.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Views from '#lib/ui/Views.svelte';
	import { t, units } from '#lib/tongue.ts';

	const f = $derived(play.facts);
	const done = $derived(QUESTS.filter((q) => q.id in play.kept.done).length);
	const level = $derived(LEVELS[play.level]);
	const share = $derived(play.next ? (100 * (play.xp - level.from)) / (play.next.from - level.from) : 100);

	/** One chapter at a time. It begins with the first that has something to do. */
	let chosen = $state(CHAPTERS.find((c) => c.quests.some((q) => !(q.id in play.kept.done)))?.name ?? CHAPTERS[0].name);
	const c = $derived(CHAPTERS.find((c) => c.name === chosen) ?? CHAPTERS[0]);
</script>

<div class="head"><h1>{t('Quests')}</h1><p>{t('You get XP for things you really did in this app or on the chain. XP is not a coin: it is worth nothing, and it stays on this computer.')}</p></div>

<div class="block player">
	<div class="tank"><Creature {level} size={132} /></div>
	<div>
		<p class="quiet">{t('Level {0}', play.level + 1)}</p>
		<h2>{t(level.name)}</h2>
		<p class="quiet">{t(level.says)}</p>
		<div class="bar" style="margin-top:14px" role="progressbar" aria-label={t('To the next level')} aria-valuenow={Math.round(share)} aria-valuemin="0" aria-valuemax="100"><i style:--w="{share}%"></i></div>
		<p class="between"><b>{units(count(play.xp) + ' XP')}</b><span class="quiet">{play.next ? t('{0} more to {1}', play.next.from - play.xp, t(play.next.name)) : t('This is the last level')}</span></p>
		<p class="quiet small">{t('{0} of {1} quests · {2} of {3} puzzle stars, {4} XP each', done, QUESTS.length, play.stars, f.allStars, STAR_XP)}</p>
	</div>
</div>

{#if play.open.length}<section><h2>{t('Try next')}</h2><Next n={3} /></section>{/if}

<section>
	<div style="margin-bottom:18px"><Views label={t('Quests')} all={CHAPTERS.map((c) => ({ is: c.name, name: t(c.name) }))} now={c.name} pick={(name) => (chosen = name)} /></div>
	{const got = $derived(c.quests.filter((q) => q.id in play.kept.done).length)}
	<div>
		<div class="between"><h2>{t(c.name)}</h2><b class="quiet">{t('{0} of {1}', got, c.quests.length)}</b></div>
		<p class="quiet">{t(c.says)}</p>
		<ul class="quests">
			{#each c.quests as q (q.id)}
				{const is = $derived(q.id in play.kept.done)}
				{const [now, all] = $derived(q.far(f))}
				<li class={['block', is && 'done']}>
					<span class="medal" aria-hidden="true"><Pixels icon="star" size={24} /></span>
					<div><h3>{t(q.name)}</h3><p class="quiet">{t(q.how)}</p>{#if !is && !offered(q, f)}<p class="quiet small">{t('Your chain began before worlds could do this.')}</p>{/if}
						{#if !is && all > 1 && !isDone(q, f)}<div class="bar thin"><i style:--w="{(100 * Math.min(now, all)) / all}%"></i></div><p class="quiet small">{t('{0} of {1}', Math.min(now, all), all)}</p>{/if}
					</div>
					{#if is}<span class="xp">{t('Done')}<span class="hush">, </span><small>{units(q.xp + ' XP')}</small></span>{:else if offered(q, f)}<a class="xp" href={q.at} aria-label={t('Go to {0}', t(q.name))}>{t('Go')}<small>{units(q.xp + ' XP')}</small></a>{:else}<span class="xp"><small>{units(q.xp + ' XP')}</small></span>{/if}
				</li>
			{/each}
		</ul>
	</div>
</section>

<section>
	<Banner is="grows" /><h2>{t('The creatures')}</h2>
	<p class="quiet">{t('Each level is a creature of the Game of Life. They live by its rule, also here.')}</p>
	<ol class="creatures">
		{#each LEVELS as l, i (l.name)}
			<li class={{ met: i <= play.level, now: i === play.level }}>
				<div class="tank"><Creature level={l} size={64} still={i > play.level} /></div>
				<b>{i <= play.level ? t(l.name) : '?'}</b><span class="quiet small">{units(l.from + ' XP')}</span>
			</li>
		{/each}
	</ol>
</section>
