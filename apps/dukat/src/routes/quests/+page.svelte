<script lang="ts">
	import { play } from '#lib/play.svelte.ts';
	import { CHAPTERS, isDone, LEVELS, offered, QUESTS, STAR_XP } from '#lib/quests.ts';
	import { seasonOf } from '#lib/season.ts';
	import { count, plural } from '#lib/words.ts';
	import { goto } from '$app/navigation';
	import Creature from '#lib/ui/Creature.svelte';
	import Next from '#lib/ui/Next.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Views from '#lib/ui/Views.svelte';

	const f = $derived(play.facts);
	const done = $derived(QUESTS.filter((q) => q.id in play.kept.done).length);
	const level = $derived(LEVELS[play.level]);
	const share = $derived(play.next ? (100 * (play.xp - level.from)) / (play.next.from - level.from) : 100);
</script>

<div class="head"><h1>Quests</h1><p>You get XP for things you really did in this app or on the chain. XP is not a coin: it is worth nothing, and it stays on this computer.</p></div>

<div style="margin-bottom:16px"><Views label="View" all={[{ is: 'quests', name: 'Quests' }, { is: 'museum', name: 'Museum' }]} now="quests" pick={(v) => void goto('/' + v)} /></div>

<div class="block player">
	<div class="tank"><Creature {level} size={132} /></div>
	<div>
		<p class="quiet">Level {play.level + 1}</p>
		<h2>{level.name}</h2>
		<p class="quiet">{level.says}</p>
		<div class="bar" style="margin-top:14px" role="progressbar" aria-label="To the next level" aria-valuenow={Math.round(share)} aria-valuemin="0" aria-valuemax="100"><i style:--w="{share}%"></i></div>
		<p class="between"><b>{count(play.xp)} XP</b><span class="quiet">{play.next ? `${count(play.next.from - play.xp)} more to ${play.next.name}` : 'This is the last level'}</span></p>
		<p class="quiet small">{done} of {QUESTS.length} quests · {play.stars} of {f.allStars} puzzle stars, {STAR_XP} XP each</p>
	</div>
</div>

{#if play.open.length}<section><h2>Try next</h2><Next n={3} /></section>{/if}

<section>
	<h2>The creatures</h2>
	<p class="quiet">Each level is a creature of the Game of Life. They live by its rule, also here.</p>
	<ol class="creatures">
		{#each LEVELS as l, i (l.name)}
			<li class={{ met: i <= play.level, now: i === play.level }}>
				<div class="tank"><Creature level={l} size={64} still={i > play.level} /></div>
				<b>{i <= play.level ? l.name : '?'}</b><span class="quiet small">{l.from} XP</span>
			</li>
		{/each}
	</ol>
</section>

{#each CHAPTERS as c (c.name)}
	{const got = $derived(c.quests.filter((q) => q.id in play.kept.done).length)}
	<section>
		<div class="between"><h2>{c.name}</h2><b class="quiet">{got} of {c.quests.length}</b></div>
		<p class="quiet">{c.says}</p>
		<ul class="quests">
			{#each c.quests as q (q.id)}
				{const is = $derived(q.id in play.kept.done)}
				{const [now, all] = $derived(q.far(f))}
				<li class={['block', is && 'done']}>
					<span class="medal" aria-hidden="true"><Pixels icon="star" size={24} /></span>
					<div><h3>{q.name}</h3><p class="quiet">{q.how}</p>{#if !is && !offered(q, f)}<p class="quiet small">Your chain began before worlds could do this.</p>{/if}
						{#if !is && all > 1 && !isDone(q, f)}<div class="bar thin"><i style:--w="{(100 * Math.min(now, all)) / all}%"></i></div><p class="quiet small">{count(Math.min(now, all))} of {count(all)}</p>{/if}
					</div>
					{#if is}<span class="xp">Done<span class="hush">, </span><small>{q.xp} XP</small></span>{:else if offered(q, f)}<a class="xp" href={q.at} aria-label="Go to {q.name}">Go<small>{q.xp} XP</small></a>{:else}<span class="xp"><small>{q.xp} XP</small></span>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/each}

<section id="settings">
	<h2>Settings</h2>
	<div class="mood">
	<label class="tick"><input type="checkbox" checked={play.kept.alarms} onchange={(e) => play.set('alarms', e.currentTarget.checked)} /><span>A message on the desktop when your validator stops or the blocks do, while this app is open behind other windows</span></label>
	<label class="tick"><input type="checkbox" checked={play.kept.guide} onchange={(e) => play.set('guide', e.currentTarget.checked)} /><span>Pip helps from the corner</span></label>
	<label class="tick"><input type="checkbox" checked={play.kept.seasons} onchange={(e) => play.set('seasons', e.currentTarget.checked)} /><span>The seasons are here too. Now it is {seasonOf(new Date()).name === 'Pip’s birthday' ? 'Pip’s birthday' : seasonOf(new Date()).name.toLowerCase().replace('christmas', 'Christmas')}</span></label>
	<label class="tick"><input type="checkbox" checked={play.kept.party} onchange={(e) => play.set('party', e.currentTarget.checked)} /><span>Squares fly when a quest is done</span></label>
	</div>
</section>
