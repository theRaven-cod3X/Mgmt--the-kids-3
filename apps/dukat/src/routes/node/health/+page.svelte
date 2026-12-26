<script lang="ts">
	// What keeps the validator well, and what it costs when it stays away or lies (tools/dukat-chain/dukat/ground.go).
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { dukaty } from '#lib/away.ts';
	import { play } from '#lib/play.svelte.ts';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';
	import { coins, heard, nice, t, units } from '#lib/tongue.ts';
	import { count, number } from '#lib/words.ts';

	const node = $derived(app.node);
	const seat = $derived(app.here);
	const full = $derived(play.hearts.filter((h) => h.full).length);
	$effect(() => void play.readBackups());
	/** So many of the last blocks may be missed before the chain gives it a rest. */
	const most = $derived(Math.round((seat?.window ?? 0) * 0.95));
	const hours = $derived(Math.max(1, Math.round((most * play.usual) / 3600)));
	const stake = $derived(Number(number(app.look?.validators.find((v) => v.operator === seat?.operator)?.stake ?? '0')));
	const RESTS = [0.1, 1, 5];
</script>

<div class="head"><h1>{t('Health')}</h1></div>
{#if !node?.chain}<NoChain />{:else}
	<div class="set">
		{#if seat?.jailed}<p class="note">{t('This validator is {0}.', heard(seat.jailed))} <a href="/node" style="color:inherit">{t('My validator')}</a></p>{/if}
		<div><h2>{full === 5 ? t('It is in full health') : t('{0} of 5 hearts', full)}</h2>
			<ul class="hearts" style="margin-top:12px">
				{#each play.hearts as h (h.id)}<li class={['block', h.full && 'full']}><Pixels icon="heart" size={38} /><div><h3>{h.name}<span class="hush">, {h.full ? t('good') : t('needs you')}</span></h3><p class="quiet small">{h.says}</p></div></li>{/each}
			</ul></div>
		{#if seat && most}
			<div class="block"><div class="between"><h2>{t('Missed')}</h2><b>{t('{0} of the last {1}', count(seat.missed), count(seat.window))}</b></div>
				<div class="meter" aria-hidden="true"><i style:--w="{(100 * seat.missed) / seat.window}%"></i></div>
				<p class="quiet">{t('At {0} the chain puts it to rest. That is about {1|hour|hours} away.', count(most), hours)}</p></div>
		{/if}
		<div class="block"><Banner is="sleeps" /><h2>{t('If it stays away for too long')}</h2><p class="quiet" style="margin-top:6px">{t('Each rest within one year costs more. The coins are burned, also those of people who stake with you.')}</p>
			<ol class="rests">{#each RESTS as cut, i (cut)}<li style:border-top-width="{4 + 5 * i}px"><p class="quiet">{i + 1}.{i === 2 ? ' +' : ''}</p><p class="big">{nice(String(cut))}%</p>{#if stake}<p><b>{coins(dukaty((stake * cut) / 100))}</b></p>{/if}{#if i === 2}<p class="quiet small">{t('The Assembly also votes about the licence.')}</p>{/if}</li>{/each}</ol></div>
		<div class="block"><Banner is="check" /><h2>{t('Two different blocks signed')}</h2><p style="margin-top:8px">{t('5% of the stake and the licence, for good. It happens when one key runs on two computers, so never do that.')}</p></div>
		<div class="pair">
			<div class="block"><h2>{node.card?.name ?? t('This node')}</h2>
				<dl class="lines">
					{#if node.running}<div><dt>{t('Memory')}</dt><dd>{t('{0} MB of {1}', node.memoryMb ?? 0, 2048)}</dd></div>{/if}
					<div><dt>{t('Free disk')}</dt><dd>{units(node.freeGb + ' GB')}</dd></div>
					{#if node.shared}<div><dt>{t('Others')}</dt><dd>{t('{0|computer is|computers are} connected', node.connected ?? 0)}</dd></div>{/if}
				</dl></div>
			<div class="block"><Banner is="phone" /><h2>{t('Messages')}</h2>
				<label class="tick"><input type="checkbox" checked={play.kept.alarms} onchange={(e) => play.set('alarms', e.currentTarget.checked)} /><span>{t('A message on the desktop when your validator stops or the blocks do, also while this app is closed')}</span></label>
				<div class="acts"><a class="button" href="/node/machines">{t('Machines and backups')}</a></div></div>
		</div>
	</div>
{/if}

<style>
	.meter {
		height: 16px;
		margin: 14px 0 8px;
		background: linear-gradient(var(--stop), var(--stop)) 95% 0 / 3px 100% no-repeat var(--well);
	}
	.meter i {
		display: block;
		height: 100%;
		width: max(3px, var(--w));
		background: var(--pos);
	}
	.rests {
		list-style: none;
		margin: 14px 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
		gap: 10px;
		align-items: end;
	}
	.rests li {
		display: grid;
		gap: 2px;
		padding: 12px 16px 16px;
		background: var(--well);
		border-top: 4px solid var(--stop);
	}
</style>
