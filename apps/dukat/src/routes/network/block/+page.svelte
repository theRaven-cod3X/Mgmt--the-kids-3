<script lang="ts">
	// The way of one transaction, from the press of a button to a block that nobody can take back.
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import Scene from '#lib/ui/Scene.svelte';
	import { count, t } from '#lib/tongue.ts';

	const STEPS = $derived([
		{ name: t('You sign it'), says: t('Your wallet writes down what you want and signs it on this device. The key stays here.') },
		{ name: t('It waits'), says: t('Your node passes it on to the others. There it waits for the next block.') },
		{ name: t('One makes it'), says: t('The chain says whose turn it is. That validator puts the waiting transactions into a block and sends it to the others. Who weighs more has a turn more often.') },
		{ name: t('All sign it'), says: t('Once more than two thirds said that it is right, they sign it. From then on none of them may sign another block of the same number.') },
		{ name: t('It stands'), says: t('With the signatures of more than two thirds the block is final. Nobody can take it back, and the next one begins. All this takes about five seconds.') }
	]);
	let at = $state(0);
	const newest = $derived(play.blocks.slice(-6).toReversed());
</script>

<div class="head"><h1>{t('Inside a block')}</h1><p>{t('Everything you sign travels this way. Follow one transaction, step by step.')}</p></div>
<div class="set">
	<div class="block">
		<Scene name="journey" high={56} dot={3} {at} />
		<ol class="stages">{#each STEPS as s, i (s.name)}<li class={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{s.name}</li>{/each}</ol>
		<p class="says-it" aria-live="polite">{STEPS[at].says}</p>
		<div class="acts"><button class="go" onclick={() => (at = (at + 1) % STEPS.length)}>{at === STEPS.length - 1 ? t('Once more') : t('Go on')}</button></div>
	</div>
	{#if app.look}
		<div class="block"><div class="between"><h2>{t('Finished blocks')}</h2><a class="more" href="/network">{t('The chain')}</a></div>
			{#if newest.length}<div class="scroll"><table class="sheetlike"><tbody>
				{#each newest as b (b.height)}<tr><td><b>{t('Block {0}', count(b.height))}</b></td><td class="n">{t('{0|transaction|transactions}', b.txs)}</td><td class="n quiet">{b.ours ? t('Made here') : b.signed ? t('Signed here') : ''}</td></tr>{/each}
			</tbody></table></div>{:else}<p class="big">{t('Block {0}', count(app.look.height))}</p>{/if}</div>
	{/if}
</div>

<style>
	.says-it {
		min-height: 4.5em;
		margin-top: 12px;
	}
</style>
