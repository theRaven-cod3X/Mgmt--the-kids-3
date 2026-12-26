<script lang="ts">
	// The start page: the newest world, what waits for a word, and each place at a glance.
	import type { SceneName } from '#lib/scenes.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import Scene from '#lib/ui/Scene.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import type { Icon } from '#lib/icons.ts';
	import { t } from '#lib/tongue.ts';
	import type { Alarm } from '#lib/types.ts';
	import { count, nice, nothing, square } from '#lib/words.ts';
	import { waits } from '#lib/waits.svelte.ts';
	import Collect from '#lib/ui/Collect.svelte';
	import Moving from '#lib/ui/Moving.svelte';
	import Next from '#lib/ui/Next.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import Stay from '#lib/ui/Stay.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';

	const look = $derived(app.look);
	const own = $derived(play.game?.worlds.filter((w) => w.owner === app.me?.address) ?? []);
	/** The one that "Create the block world" shows: the last one chosen there, or else the widest. */
	const world = $derived.by(() => {
		const kept = localStorage.getItem('dukat-world');
		const settled = own.filter((w) => w.settled);
		return settled.find((w) => w.id === kept) ?? settled.toSorted((a, b) => b.side - a.side || b.generations - a.generations)[0];
	});

	const ALARMS: Record<Alarm, string> = {
		waits: t('It waits for a new version'),
		asleep: t('Your node stands still'),
		jailed: t('Your light was out for too long, and the chain counts without you now. “My validator” says how to come back.'),
		late: t('No new block for a while. Perhaps another validator sleeps. Then the chain waits, and your coins are safe.')
	};
	type Todo = { text: string; at: string; go: string };
	/** What the validator needs a hand for stands above everything else. */
	const care = $derived<Todo | null>(app.alarm && { text: ALARMS[app.alarm], at: app.alarm === 'late' ? '/network' : '/node', go: t('Have a look') });
	const todo = $derived(
		(
			[
				waits.votes && { text: t('Proposals open for your vote: {0}', waits.votes), at: '/assembly', go: t('Read it') },
				waits.answers && { text: t('Juries that wait for your answer: {0}', waits.answers), at: '/juries', go: t('To the jury') },
				waits.opens && { text: t('Sealed answers you can open now: {0}', waits.opens), at: '/juries', go: t('To the jury') },
				waits.ballots && { text: t('Senate ballots that wait for you: {0}', waits.ballots), at: '/senate', go: t('Have a look') },
				waits.honours && { text: t('Honours you can take: {0}', waits.honours), at: '/common', go: t('Have a look') },
				play.facts.signs && play.backups?.length === 0 && !app.node?.shared && { text: t('Your validator has no backup yet.'), at: '/node/machines', go: t('Make one') }
			] as (Todo | false | 0 | null)[]
		).filter((x): x is Todo => Boolean(x))
	);
	const coins = $derived(Boolean(look?.validators.some((v) => v.mine && !nothing(v.rewards)) || own.some((w) => w.carries && !nothing(w.carries.earned))));
	const full = $derived(play.hearts.filter((h) => h.full).length);
	const LOOKS: Record<string, SceneName> = { '/wallet': 'pay', '/assembly': 'ballot', '/node': 'stands' };
	const glance = $derived(
		([
			look && { at: '/wallet', icon: 'wallet', name: t('Wallet'), big: `${nice(look.balance)} DUKT`, small: `${t('Staked')} ${nice(look.staked)}` },
			look && { at: '/assembly', icon: 'assembly', name: t('Assembly'), big: t('{0|member|members}', look.members), small: look.founder ? t('Founder, with one vote') : look.votes ? t('Member, with one vote') : look.member ? t('New member. The vote does not count yet') : t('Not a member, so no vote') },
			app.net?.node !== false && { at: '/node', icon: 'node', name: t('My validator'), big: app.node?.chain ? t('{0} of 5 hearts', full) : '–', small: look ? t('Block {0}', count(look.height)) : !app.node?.chain ? t('No chain here yet') : !app.node.running ? t('Your node stands still') : app.node.answers ? t('It runs, and follows the chain') : t('It is starting') }
		] as ({ at: string; icon: Icon; name: string; big: string; small: string } | false | null)[]).filter((x) => !!x)
	);
</script>

{#if !app.me}<Welcome />{:else}
	<div class="land"><Scene name="sky" high={50} over /><h1>{t('Home')}</h1></div>
	{#if care}<div class="block row care" role="status"><div><p>{care.text}</p></div><a class="button" href={care.at}>{care.go}</a></div>{/if}
	{#if look}
		<Stay />
		<div class="block first">
			{#if world}<Moving {world} />{:else}<div class="empty"><Scene name="grows" high={60} /></div>{/if}
			<div>
				<h2>{world ? t('World {0}', world.id.slice(0, 6)) : t('The main game')}</h2>
				{#if world}<p class="quiet">{t('Board: {0}', square(world.side))} · {t('{0|generation|generations}', world.generations)}</p>
				{:else}<p class="quiet">{t('Draw side by side with Pip, against Beep, and light the lanterns. After six boards the world is yours, and other computers can make it grow.')}</p>{/if}
				<div class="acts"><a class="button go" href="/worlds">{world ? t('Go on playing') : t('Create the block world')}</a><a class="button" href="/world">{t('The Block Worlds')}</a></div>
			</div>
		</div>
	{:else}<NoChain />{/if}
	<div class="glance">{#each glance as g (g.at)}<a class="block" href={g.at}><Banner is={LOOKS[g.at]} /><span><Pixels icon={g.icon} size={20} />{g.name}</span><strong>{g.big}</strong><small>{g.small}</small></a>{/each}</div>
	{#if look}
		<section>
			<h2>{t('Waiting for you')}</h2>
			<ul class="list waits">
				{#each todo as x (x.text)}<li class="block row"><div><p>{x.text}</p></div><a class="button" href={x.at}>{x.go}</a></li>{/each}
				<Collect />
				{#if !todo.length && !coins}<li class="quiet">{t('Nothing waits for you now.')}</li>{/if}
			</ul>
		</section>
	{/if}
	{#if play.open.length}<section><div class="between"><h2>{t('Try next')}</h2><a class="more" href="/quests">{t('All quests')}</a></div><Next n={3} /></section>{/if}
{/if}
