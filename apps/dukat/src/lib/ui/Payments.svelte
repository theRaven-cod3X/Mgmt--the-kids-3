<script lang="ts">
	// What the worlds of the chain carry, and by which rules (docs/PAYMENTS-IN-WORLDS.md).
	import type { Mail } from '#lib/types.ts';
	import { count, nice, plural, square } from '#lib/words.ts';
	let { mail }: { mail?: Mail } = $props();
	const all = $derived(mail ? mail.carried + mail.common : 0);
	/** The board for each group of amounts. The last one takes every bigger board too. */
	const last = $derived((mail?.groups.length ?? 0) - 1);
</script>

{#if !mail}
	<div class="block"><h2>This chain began earlier</h2>
		<p style="margin-top:8px">On newer chains every payment travels in a world of the Game of Life, and the world earns a small fee for its owner. Your chain began before that. It works as it always did, and nothing here is missing for sending, staking or voting.</p>
		<p class="quiet" style="margin-top:8px">A running chain cannot take this over. Only a new chain has it.</p>
	</div>
{:else}
	<p>Every payment travels in a world of the Game of Life and uses up one generation that all validators have checked. Coins always arrive at once. Only a fee can wait, for up to {plural(mail.waitDays, 'day', 'days')}.</p>
	<div class="post">
		<div class="block"><p class="quiet">Carried by somebody’s world</p><p class="big">{count(mail.carried)}</p><p class="quiet small">{all ? Math.round((100 * mail.carried) / all) : 0}% of {plural(all, 'payment', 'payments')}. The common world, which nobody owns, carried the rest.</p></div>
		<div class="block"><p class="quiet">Fees that wait</p><p class="big">{count(mail.waiting)}</p><p class="quiet small">They are paid out when their world grows.</p></div>
		<div class="block"><p class="quiet">Pip’s purse</p><p class="big">{nice(mail.purse)} <small>DUKT</small></p><p class="quiet small">Nobody has a key to it. It only helps worlds to grow.</p></div>
	</div>
	<section class="cols">
		<table class="fees"><caption>What a payment needs</caption>
			<thead><tr><th scope="col">Payment</th><th scope="col">Smallest board</th><th scope="col">Carrying fee</th></tr></thead>
			<tbody>{#each mail.groups as g, i (i)}<tr><td>{g.upTo ? `up to ${nice(g.upTo)} DUKT` : 'more'}</td><td>{square(g.side)}{i === last ? ' or wider' : ''}</td><td>{nice(g.fee)} DUKT</td></tr>{/each}</tbody>
		</table>
		<table class="fees"><caption>The owner’s part of the fee</caption>
			<thead><tr><th scope="col">The world has carried</th><th scope="col">The owner gets</th></tr></thead>
			<tbody>{#each mail.steps as s, i (s.from)}<tr><td>{i === mail.steps.length - 1 ? `${count(s.from)} or more` : `${count(s.from)} to ${count(mail.steps[i + 1].from - 1)}`}</td><td>{s.share}%</td></tr>{/each}</tbody>
		</table>
	</section>
	<p class="quiet small" style="margin-top:14px">Validators get {mail.validators}% of a carrying fee and Pip’s purse {mail.pip}%. What is left is burned, and no new coins are made. The chain picks the world by a fixed rule: nobody chooses or guesses.</p>
{/if}
