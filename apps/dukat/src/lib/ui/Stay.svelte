<script lang="ts">
	// The game's server gave notice that this membership ends. Only the member can stop it, with one word.
	import { app } from '#lib/app.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import { until } from '#lib/words.ts';

	const ends = $derived(app.me ? app.look?.endsFrom : 0);
</script>

{#if ends}
	<div class="block row" role="status" style="margin-bottom:14px">
		<p>{ends > app.now ? t('The game’s server says that your membership ends in {0}. If you want to stay, say so.', until(ends, app.now)) : t('The game’s server says that your membership ends now. If you want to stay, say so.')}</p>
		<div class="acts"><button class="go" onclick={() => app.sign({ do: 'stay' }, t('You stay a member'))}>{t('I stay')}</button></div>
	</div>
{/if}
