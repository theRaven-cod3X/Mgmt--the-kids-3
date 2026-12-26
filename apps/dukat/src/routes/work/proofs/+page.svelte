<script lang="ts">
	// What proofs without knowledge will do here. The chain can't check them yet, so nothing on this page can be pressed.
	import Banner from '#lib/ui/Banner.svelte';
	import Proof from '#lib/ui/Proof.svelte';
	import type { SceneName } from '#lib/scenes.ts';
	import { count, t } from '#lib/tongue.ts';

	const WAY = $derived<[string, SceneName][]>([
		[t('The player walks in the fog.'), 'walk'],
		[t('A helper turns the walk into a proof.'), 'helper'],
		[t('Every validator checks the proof.'), 'proven'],
		[t('The chain takes the walk and never learns where it went.'), 'kept']
	]);
</script>

<div class="head"><h1>{t('Proofs')}</h1><span class="tags"><Proof is="ZK" long /> <span class="soon">{t('Planned')}</span></span><p>{t('Your computer makes proofs for players whose phone or browser is slow. A proof shows that a hidden move was allowed, without showing the move.')}</p></div>
<div class="set">
	<p class="note">{t('The chain cannot do this yet. The page shows what is being prepared.')}</p>
	<div class="block"><h2>{t('The way of a hidden walk')}</h2>
		<ol class="way">{#each WAY as [does, is] (does)}<li><Banner {is} /><p>{does}</p></li>{/each}</ol></div>
	<div class="pair">
		<div class="block"><Banner is="helper" /><h2>{t('With a helper')}</h2><p>{t('Players choose their helper themselves and pay about 1 groš a proof. The chain pays it out once it has accepted the proof.')}</p>
			<p class="note">{t('A helper sees where the player is. Everybody is told that before they choose one.')}</p></div>
		<div class="block"><Banner is="time" /><h2>{t('How long one proof takes')}</h2><p class="quiet small">{t('Measured in our trial. Phones are not measured yet.')}</p>
			<div class="scroll"><table class="sheetlike"><thead><tr><td></td><th class="n">{t('In a browser')}</th><th class="n">{t('With a helper')}</th></tr></thead>
				<tbody>{#each [[8, 5, 0.2], [32, 17, 0.8]] as [squares, slow, fast] (squares)}<tr><td>{t('{0} squares', squares)}</td><td class="n">{count(slow)} s</td><td class="n"><b>{count(fast)} s</b></td></tr>{/each}</tbody></table></div></div>
	</div>
	<div class="block"><p>{t('Hidden: where you are, the way you walked, and what you have explored.')}</p><p style="margin-top:8px">{t('Open to everybody: the land, a camp once it stands, and what is in a city’s stores.')}</p></div>
</div>

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.way {
		list-style: none;
		margin: 14px 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
		gap: 10px;
	}
	.way li {
		display: grid;
		gap: 6px;
		align-content: start;
		padding: 16px 18px 18px;
		background: var(--well);
		clip-path: var(--steps);
	}
</style>
