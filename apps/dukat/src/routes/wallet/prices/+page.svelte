<script lang="ts">
	// The coin and its small name, what things cost on this chain, and who receives it.
	import Banner from '#lib/ui/Banner.svelte';
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { gift, growing } from '#lib/shares.ts';
	import coin from '$art/coin.png';
	import gros from '#lib/gros.png';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Parts from '#lib/ui/Parts.svelte';
	import { coins, t } from '#lib/tongue.ts';
	import { nothing, square } from '#lib/words.ts';

	const game = $derived(play.game);
	$effect(() => void play.readGame());
	const costs = $derived(
		([
			[t('Put a world on the chain'), game?.mintFee],
			[t('Open a planet'), game?.planetFee],
			[t('Take its first land'), game?.landFee],
			[t('Deposit'), game?.minStake]
		] as [string, string | undefined][]).filter(([, fee]) => fee && !nothing(fee))
	);
	const PLANS = $derived([
		{ name: t('The lantern game'), says: t('Groš for each of the six boards. You sign once for the whole game.'), bars: [['8', 1], ['16', 2], ['32', 3], ['64', 4], ['128', 5], ['256', 6]] as [string, number][] },
		{ name: t('Camps in the big world'), says: t('Groš. Each further camp costs double, and a camp cannot be moved.'), bars: [['1', 20], ['2', 40], ['3', 80]] as [string, number][] }
	]);
</script>

<div class="head"><h1>{t('Coins and prices')}</h1></div>
<div class="set">
	<div class="block coins"><img src={coin} alt="" width="72" height="72" /><b>1 DUKT</b><span aria-hidden="true">=</span><img src={gros} alt="" width="72" height="72" /><b>100 groš</b><p class="quiet">{t('1 DUKT is 100 groš. It is one coin with two names, and small amounts are shown in groš.')}</p></div>
	{#if !app.look}<NoChain />{:else}
		<div class="pair">
			<div class="block"><h2>{t('What things cost now')}</h2><dl class="lines">{#each costs as [what, fee] (what)}<div><dt>{what}</dt><dd>{coins(fee)}</dd></div>{/each}</dl></div>
			{#if game?.mail?.groups.length}<div class="block"><Banner is="pay" /><h2>{t('Payments')}</h2>
				<dl class="lines">{#each game.mail.groups as g (g.side)}<div><dt>{g.upTo ? '≤ ' + coins(g.upTo) : t('More')} · {square(g.side)}</dt><dd>{coins(g.fee)}</dd></div>{/each}</dl></div>{/if}
		</div>
	{/if}
	<div class="pair">
		<div class="block"><Banner is="grows" /><h2>{t('Growing a world')}</h2><div><Parts parts={growing()} /></div></div>
		<div class="block"><Banner is="donate" /><h2>{t('A gift')}</h2><div><Parts parts={gift()} /></div></div>
	</div>
	<div class="pair">
		{#each PLANS as p (p.name)}
			<div class="block"><div class="between"><h2>{p.name}</h2><span class="soon">{t('Planned')}</span></div><p class="quiet">{p.says}</p>
				<ol class="cost">{#each p.bars as [name, n] (name)}<li><b>{n}</b><i aria-hidden="true" style:height="{(90 * n) / p.bars[p.bars.length - 1][1]}px"></i><small>{name}</small></li>{/each}</ol></div>
		{/each}
	</div>
</div>

<style>
	.coins {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px clamp(8px, 2vw, 18px);
		font: 400 clamp(1.2rem, 5vw, 1.7rem)/1.1 'Berkshire Swash', Nunito, serif;
	}
	.coins img {
		width: clamp(40px, 11vw, 72px);
		height: auto;
	}
	.coins b {
		white-space: nowrap;
	}
	.coins p {
		flex: 1 1 24ch;
		font: 500 1rem/1.5 Nunito, sans-serif;
	}
	.cost {
		list-style: none;
		margin: auto 0 0;
		padding: 0;
		display: flex;
		align-items: end;
		gap: 10px;
	}
	.cost li {
		flex: 1;
		display: grid;
		justify-items: center;
		gap: 5px;
	}
	.cost i {
		width: min(100%, 44px);
		background: var(--pos);
	}
	.cost small {
		color: var(--quiet);
	}
</style>
