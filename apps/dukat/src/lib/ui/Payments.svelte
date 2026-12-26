<script lang="ts">
	// What the worlds of the chain carry, and by which rules (docs/PAYMENTS-IN-WORLDS.md).
	import { coins, purse, t } from '#lib/tongue.ts';
	import type { Mail } from '#lib/types.ts';
	import { count, nice, square } from '#lib/words.ts';
	let { mail }: { mail?: Mail } = $props();
	const all = $derived(mail ? mail.carried + mail.common : 0);
	/** The board for each group of amounts. The last one takes every bigger board too. */
	const last = $derived((mail?.groups.length ?? 0) - 1);
</script>

{#if !mail}
	<div class="block"><h2>{t('This chain began earlier')}</h2>
		<p style="margin-top:8px">{t('On newer chains every payment travels in a world of the Game of Life, and the world earns a small fee for its owner. Your chain began before that. It works as it always did, and nothing here is missing for sending, staking or voting.')}</p>
		<p class="quiet" style="margin-top:8px">{t('A running chain cannot take this over. Only a new chain has it.')}</p>
	</div>
{:else}
	<p>{t('Every payment travels in a world of the Game of Life and uses up one generation that all validators have checked. Coins always arrive at once. Only a fee can wait, for {0|day|days} at most.', mail.waitDays)}</p>
	<div class="post">
		<div class="block"><p class="quiet">{t('Carried by somebody’s world')}</p><p class="big">{count(mail.carried)}</p><p class="quiet small">{t('That is {0}%. All payments: {1}. The common world, which nobody owns, carried the rest.', all ? Math.round((100 * mail.carried) / all) : 0, all)}</p></div>
		<div class="block"><p class="quiet">{t('Fees that wait')}</p><p class="big">{count(mail.waiting)}</p><p class="quiet small">{t('They are paid out when their world grows.')}</p></div>
		<div class="block"><p class="quiet">{t('Pip’s purse')}</p><p class="big">{purse(mail.purse)[0]} <small>{purse(mail.purse)[1]}</small></p><p class="quiet small">{t('Nobody has a key to it. It only helps worlds to grow.')}</p></div>
	</div>
	<section class="cols">
		<table class="fees"><caption>{t('What a payment needs')}</caption>
			<thead><tr><th scope="col">{t('Payments')}</th><th scope="col">{t('Smallest board')}</th><th scope="col">{t('Carrying fee')}</th></tr></thead>
			<tbody>{#each mail.groups as g, i (i)}<tr><td>{g.upTo ? t('up to {0} DUKT', nice(g.upTo)) : t('more')}</td><td>{i === last ? t('{0} or more', square(g.side)) : square(g.side)}</td><td>{coins(g.fee)}</td></tr>{/each}</tbody>
		</table>
		<table class="fees"><caption>{t('The owner’s part of the fee')}</caption>
			<thead><tr><th scope="col">{t('Payments the world has carried')}</th><th scope="col">{t('The owner gets')}</th></tr></thead>
			<tbody>{#each mail.steps as s, i (s.from)}<tr><td>{i === mail.steps.length - 1 ? t('{0} or more', s.from) : t('{0} to {1}', s.from, mail.steps[i + 1].from - 1)}</td><td>{s.share}%</td></tr>{/each}</tbody>
		</table>
	</section>
	<p class="quiet small" style="margin-top:14px">{t('Validators get {0}% of a carrying fee and Pip’s purse {1}%. What is left is burned, and no new coins are made. The chain picks the world by a fixed rule: nobody chooses or guesses.', mail.validators, mail.pip)}</p>
{/if}
