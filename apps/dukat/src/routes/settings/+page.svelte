<script lang="ts">
	import { type Background, background, quit, whyNot } from '#lib/api.ts';
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { seasonOf } from '#lib/season.ts';
	import { change, t, tongue, TONGUES, type Tongue } from '#lib/tongue.ts';
	import { work } from '#lib/ui/Work.svelte';

	/** What Dukát does in the background. Null where it cannot. */
	let back = $state<Background | null>(null);
	let wrong = $state('');
	const hold = (set: Parameters<typeof background>[0]) => background(set).then((is) => ((back = is), (wrong = '')), (e) => (wrong = whyNot(e)));
	void hold({});
	const now = seasonOf(new Date());
</script>

<div class="head"><h1>{t('Look and messages')}</h1></div>
<div class="set">
	<div class="block">
		<h2>{tongue === 'en' ? 'Language' : `${t('Language')} · Language`}</h2>
		<label class="tongues">
			<select aria-label={t('Language')} value={tongue} disabled={!!work.now} onchange={(e) => change(e.currentTarget.value as Tongue)}>
				{#each TONGUES as [is, name] (is)}<option value={is} lang={is}>{name}</option>{/each}
			</select>
		</label>
	</div>
	<div class="block">
		<Banner is="hello" /><h2>{t('Look and helpers')}</h2>
		<div class="mood">
			<label class="tick"><input type="checkbox" checked={play.kept.guide} onchange={(e) => play.set('guide', e.currentTarget.checked)} /><span>{t('Pip helps from the corner')}</span></label>
			<label class="tick"><input type="checkbox" checked={play.kept.seasons} onchange={(e) => play.set('seasons', e.currentTarget.checked)} /><span>{t('The seasons are here too. Now it is {0}', tongue === 'en' && !['birthday', 'christmas'].includes(now.id) ? now.name.toLowerCase() : now.name)}</span></label>
			<label class="tick"><input type="checkbox" checked={play.kept.moving} onchange={(e) => play.set('moving', e.currentTarget.checked)} /><span>{t('The pictures move')}</span></label>
			<label class="tick"><input type="checkbox" checked={play.kept.party} onchange={(e) => play.set('party', e.currentTarget.checked)} /><span>{t('Squares fly when a quest is done')}</span></label>
		</div>
	</div>
	<div class="block">
		<Banner is="phone" /><h2>{t('Messages')}</h2>
		<div class="mood">
			<label class="tick"><input type="checkbox" checked={play.kept.alarms} onchange={(e) => play.set('alarms', e.currentTarget.checked)} /><span>{t('A message on the desktop when your validator stops or the blocks do, also while this app is closed')}</span></label>
			{#if app.unwatched && play.kept.alarms}<p class="note">{t('This computer cannot look after it while the app is closed.')}</p>{/if}
		</div>
	</div>
	{#if back}<div class="block"><Banner is="machines" /><h2>{t('In the background')}</h2>
	<div class="mood">
		<label class="tick"><input type="checkbox" checked={back.stay} onchange={(e) => hold({ stay: e.currentTarget.checked })} /><span>{t('When I close the window, Dukát goes on in the background, with its messages, searches and practice members')}</span></label>
		<label class="tick"><input type="checkbox" checked={back.login} onchange={(e) => hold({ login: e.currentTarget.checked })} /><span>{t('Start Dukát by itself in the background after I log in')}</span></label>
		{#if app.net?.node !== false}<a class="more" href="/work/mining">{t('Automatic mining')}</a>{/if}
		<p class="quiet small">{t('To bring the window back, open Dukát from your list of programs.')}{#if back.symbol}{' '}{t('Its symbol in the bar of your desktop does it too.')}{/if}</p>
		{#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
		<div class="acts"><button onclick={() => quit().catch((e) => (wrong = whyNot(e)))}>{t('Quit Dukát')}</button></div>
	</div></div>{/if}
</div>
