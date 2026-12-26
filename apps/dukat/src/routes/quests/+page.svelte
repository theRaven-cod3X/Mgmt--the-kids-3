<script lang="ts">
	import { play } from '#lib/play.svelte.ts';
	import { CHAPTERS, isDone, LEVELS, offered, QUESTS, STAR_XP } from '#lib/quests.ts';
	import { seasonOf } from '#lib/season.ts';
	import { count } from '#lib/words.ts';
	import { goto } from '$app/navigation';
	import { type Background, background, quit, whyNot } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import Creature from '#lib/ui/Creature.svelte';
	import Next from '#lib/ui/Next.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import { work } from '#lib/ui/Work.svelte';
	import Views from '#lib/ui/Views.svelte';
	import { change, t, tongue, TONGUES, type Tongue, units } from '#lib/tongue.ts';

	/** What Dukát does in the background. Null where it cannot. */
	let back = $state<Background | null>(null);
	let wrong = $state('');
	const hold = (set: Parameters<typeof background>[0]) => background(set).then((is) => ((back = is), (wrong = '')), (e) => (wrong = whyNot(e)));
	void hold({});
	const now = seasonOf(new Date());
	const f = $derived(play.facts);
	const done = $derived(QUESTS.filter((q) => q.id in play.kept.done).length);
	const level = $derived(LEVELS[play.level]);
	const share = $derived(play.next ? (100 * (play.xp - level.from)) / (play.next.from - level.from) : 100);
</script>

<div class="head"><h1>{t('Quests')}</h1><p>{t('You get XP for things you really did in this app or on the chain. XP is not a coin: it is worth nothing, and it stays on this computer.')}</p></div>

<div style="margin-bottom:16px"><Views label={t('View')} all={[{ is: 'quests', name: t('Quests') }, { is: 'museum', name: t('Museum') }]} now="quests" pick={(v) => void goto('/' + v)} /></div>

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
	<h2>{t('The creatures')}</h2>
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

{#each CHAPTERS as c (c.name)}
	{const got = $derived(c.quests.filter((q) => q.id in play.kept.done).length)}
	<section>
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
	</section>
{/each}

<section id="settings">
	<h2>{t('Settings')}</h2>
	<label class="tongues"><b>{tongue === 'en' ? 'Language' : `Language · ${t('Language')}`}</b>
		<select value={tongue} disabled={!!work.now} onchange={(e) => change(e.currentTarget.value as Tongue)}>
			{#each TONGUES as [is, name] (is)}<option value={is} lang={is}>{name}</option>{/each}
		</select>
	</label>
	<div class="mood">
	<label class="tick"><input type="checkbox" checked={play.kept.alarms} onchange={(e) => play.set('alarms', e.currentTarget.checked)} /><span>{t('A message on the desktop when your validator stops or the blocks do, also while this app is closed')}</span></label>
	{#if app.unwatched && play.kept.alarms}<p class="note">{t('This computer cannot look after it while the app is closed.')}</p>{/if}
	<label class="tick"><input type="checkbox" checked={play.kept.guide} onchange={(e) => play.set('guide', e.currentTarget.checked)} /><span>{t('Pip helps from the corner')}</span></label>
	<label class="tick"><input type="checkbox" checked={play.kept.seasons} onchange={(e) => play.set('seasons', e.currentTarget.checked)} /><span>{t('The seasons are here too. Now it is {0}', tongue === 'en' && !['birthday', 'christmas'].includes(now.id) ? now.name.toLowerCase() : now.name)}</span></label>
	<label class="tick"><input type="checkbox" checked={play.kept.party} onchange={(e) => play.set('party', e.currentTarget.checked)} /><span>{t('Squares fly when a quest is done')}</span></label>
	</div>
	{#if back}<h3>{t('In the background')}</h3>
	<div class="mood">
		<label class="tick"><input type="checkbox" checked={back.stay} onchange={(e) => hold({ stay: e.currentTarget.checked })} /><span>{t('When I close the window, Dukát goes on in the background, with its messages, searches and practice members')}</span></label>
		<label class="tick"><input type="checkbox" checked={back.login} onchange={(e) => hold({ login: e.currentTarget.checked })} /><span>{t('Start Dukát by itself in the background after I log in')}</span></label>
		<p class="quiet small">{t('To bring the window back, open Dukát from your list of programs.')}{#if back.symbol}{' '}{t('Its symbol in the bar of your desktop does it too.')}{/if}</p>
		{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
		<div class="acts"><button onclick={() => quit().catch((e) => (wrong = whyNot(e)))}>{t('Quit Dukát')}</button></div>
	</div>{/if}
</section>
