<script lang="ts">
	// The ten practice members: who they are, whether they take part, and what they did last.
	import Banner from './Banner.svelte';
	import { crowd } from '#lib/crowd.svelte.ts';
	import { t } from '#lib/tongue.ts';

	$effect(() => {
		void crowd.look();
		const every = setInterval(() => void crowd.look(), 10_000);
		return () => clearInterval(every);
	});
	const now = $derived(crowd.now);
	/** The program's own first line is for a terminal. */
	const said = $derived(now?.said.filter((line) => !line.includes('Ctrl+C')).slice(0, 12) ?? []);
	let busy = $state(false);
	async function turn() {
		busy = true;
		await crowd.look(!now?.at_work);
		busy = false;
	}
</script>

{#if now?.members.length}
	<section style="margin-top:28px">
		<div class="block">
			<Banner is="walk" /><div class="row"><div><h2>{t('Practice members')}</h2><p class="quiet">{now.at_work ? t('They take part while this window is open.') : t('They rest, so they do not vote.')} {t('They are a program, not people.')}</p></div>
				<button class={now.at_work ? '' : 'go'} disabled={busy} onclick={turn}>{now.at_work ? t('Let them rest') : t('Let them take part')}</button></div>
			{#if crowd.wrong}<p class="wrong" role="alert">{crowd.wrong}</p>{/if}
			{#if said.length}<details style="margin-top:12px"><summary>{t('What they did last')}</summary><ul class="said">{#each said as line, i (i)}<li class="quiet small">{line}</li>{/each}</ul></details>{/if}
			<details style="margin-top:8px"><summary>{t('Who they are')}</summary>
				<dl class="facts" style="margin-top:8px">{#each now.members as m (m.name)}<div><dt class="who">{m.name}</dt><dd>{t(m.character)}</dd></div>{/each}</dl>
			</details>
		</div>
	</section>
{/if}

<style>
	.said {
		margin-top: 8px;
		padding: 0;
		list-style: none;
	}
	.who {
		text-transform: capitalize;
	}
</style>
