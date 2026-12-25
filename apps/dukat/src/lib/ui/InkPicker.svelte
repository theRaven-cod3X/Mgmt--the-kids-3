<script lang="ts">
	// The player's colour: one of eight, or any other that is not Pip's or Beep's.
	import { COLOURS, hand } from '#lib/hand.svelte.ts';
	import { t } from '#lib/tongue.ts';
	const NAMES = [t('Blue'), t('Sky blue'), t('Teal'), t('Green'), t('Lime'), t('Red'), t('Pink'), t('Brown')];
	const own = $derived(!COLOURS.some((c) => c.is === hand.ink));
	let wrong = $state(false);
	const pick = (hex: string) => (wrong = !hand.colour(hex));
</script>

<fieldset class="dots">
	<legend>{t('Your colour')}</legend>
	{#each COLOURS as c, i (c.is)}<label title={NAMES[i]} style:--dot={c.is}><input type="radio" name="colour" checked={c.is === hand.ink} onchange={() => pick(c.is)} aria-label={NAMES[i]} /><span></span></label>{/each}
	<label title={t('Your own colour')} class={['mixer', own && 'on']} style:--dot={hand.ink}><input type="color" value={hand.ink} onchange={(e) => pick(e.currentTarget.value)} aria-label={t('Your own colour')} /><span></span></label>
</fieldset>
{#if wrong}<p class="wrong small" role="alert">{t('Pip or Beep has nearly this colour, or it is too hard to see. Choose another.')}</p>{/if}

<style>
	.dots { display: grid; grid-template-columns: repeat(5, minmax(0, 44px)); gap: 4px; }
	label { position: relative; display: block; aspect-ratio: 1; margin: 0; }
	input { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; padding: 0; opacity: 0; cursor: pointer; }
	span { display: block; height: 100%; background: var(--dot); border: 3px solid var(--raise); }
	.mixer span { background: conic-gradient(#e5484d, #f0c000, #3e9b5f, #1e8fd6, #8a35c4, #db4c97, #e5484d); }
	.mixer.on span { background: var(--dot); }
	input:checked + span, .on span { outline: 3px solid var(--hue); }
	input:focus-visible + span { outline: 3px solid var(--word); outline-offset: 2px; }
</style>
