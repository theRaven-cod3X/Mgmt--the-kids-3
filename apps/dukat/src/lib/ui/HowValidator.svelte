<script lang="ts">
	// What a validator does, to try out. The rules are those of the chain (docs/FIRST-VALIDATOR.md).
	import Banner from './Banner.svelte';
	import { play } from '#lib/play.svelte.ts';
	import { EXAM } from '#lib/exam.ts';
	import { app } from '#lib/app.svelte.ts';
	import { nice } from '#lib/words.ts';
	import Table, { enough, type Chair } from './Table.svelte';
	import { t } from '#lib/tongue.ts';

	const NAMES = ['Ada', 'Ben', 'Cleo', 'Dov', 'Edda', 'Finn', 'Gigi'];

	// ---------- one block, step by step ----------
	const STEPS = [
		{ name: 'One makes it', says: 'The chain says whose turn it is. That validator puts the waiting transactions into a block and sends it to the others. Who weighs more has a turn more often.' },
		{ name: 'All check it', says: 'Every validator works the block out again on its own computer. If everything in it is right, it says so to the others.' },
		{ name: 'All sign it', says: 'Once more than two thirds said that it is right, they sign it. From then on none of them may sign another block of the same number.' },
		{ name: 'It stands', says: 'With the signatures of more than two thirds the block is final. Nobody can take it back, and the next one begins. All this takes about five seconds.' }
	];
	let at = $state(0);
	let round = $state(0);
	const maker = $derived(round % 4);
	const chairs = $derived(NAMES.slice(0, 4).map((name, i): Chair => ({ id: name, name, power: 1000, awake: true, mark: at === 3 ? 'signs' : at === 0 ? (i === maker ? 'makes' : undefined) : at === 1 ? 'votes' : 'signs' })));
	function on() {
		if (at === 3) round++;
		at = (at + 1) % 4;
	}

	// ---------- who has to be awake ----------
	let many = $state(4);
	let asleep = $state<string[]>([]);
	const guests = $derived(NAMES.slice(0, many).map((name): Chair => ({ id: name, name, power: 1000, awake: !asleep.includes(name) })));
	const goes = $derived(enough(guests));
	const away = $derived(guests.filter((g) => !g.awake).length);
	/** How many of n equal ones may be away. */
	const spare = $derived(Math.ceil(many / 3) - 1);

	// ---------- the exam ----------
	let q = $state(-1);
	let given = $state<number | null>(null);
	let right = $state(0);
	const now = $derived(EXAM[q]);
	function begin() {
		q = right = 0;
		given = null;
	}
	function answer(i: number) {
		given = i;
		if (i === now.right) right++;
		if (q === EXAM.length - 1 && right === EXAM.length) play.did('exam');
	}
</script>

<div class="block">
	<h2>{t('One block, step by step')}</h2>
	<p class="quiet" style="margin-top:6px">{t('A validator is a computer that makes and checks the blocks of the chain, together with the others. This happens again for every block.')}</p>
	<ol class="stages">{#each STEPS as s, i (s.name)}<li class={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{t(s.name)}</li>{/each}</ol>
	<div style="margin-top:16px"><Banner is={(['propose', 'check', 'sign', 'stands'] as const)[at]} /></div>
	<div style="margin-top:10px"><Table {chairs} middle={t('Block {0}', round + 1)} under={at === 3 ? t('final') : t('on its way')} /></div>
	<p style="min-height:4.5em;margin-top:12px" aria-live="polite">{t(STEPS[at].says)}</p>
	<div class="acts"><button class="go" onclick={on}>{at === 3 ? t('The next block') : t('Go on')}</button></div>
</div>

<div class="block">
	<Banner is="sleeps" /><h2>{t('Who has to be awake?')}</h2>
	<p class="quiet" style="margin-top:6px">{t('Send some of them to sleep and see what the chain does. All of them weigh the same here.')}</p>
	<label style="margin:14px 0">{t('Validators: {0}', many)}<input type="range" min="1" max="7" bind:value={many} oninput={() => (asleep = [])} /></label>
	<Table chairs={guests} toggle={(id) => (asleep = asleep.includes(id) ? asleep.filter((a) => a !== id) : [...asleep, id])} middle={goes ? t('Goes on') : t('Waits')} under={t('{0|is asleep|are asleep}', away)} />
	<p style="margin-top:12px" role="status"><b>{goes ? t('New blocks come.') : t('No new block comes until more of them are back. Nothing is lost.')}</b> {spare === 1 ? t('With {0} equal validators, one may be away.', many) : spare ? t('With {0} equal validators, {1} may be away.', many, spare) : many === 1 ? t('With one validator, none may be away. It takes four.') : t('With {0} equal validators, none may be away. It takes four.', many)}</p>
</div>

<div class="block">
	<Banner is="paid" /><h2>{t('What you get, and what it can cost')}</h2>
	<dl class="facts wide" style="margin-top:14px">
		<div><dt>{t('Your pay')}</dt><dd>{t('5% a year on what is staked with you, in test coins, a little with every block that you signed. You keep up to 10% of what others earn with you.')}</dd></div>
		<div><dt>{t('Your computer sleeps')}</dt><dd>{t('Nothing, if it is for a short time. After more than 9,500 missed blocks of the last 10,000 the chain takes your validator out for ten minutes. “Return to work” brings it back.')} {t('Each time costs a part of the stake: 0.1% the first time in a year, 1% the second and 5% from the third on.')}</dd></div>
		<div><dt>{t('Less than {0} DUKT of your own', nice(app.network?.bond ?? '1000'))}</dt><dd>{t('Your validator is out at once. The app warns you before.')}</dd></div>
		<div><dt>{t('Two different blocks signed')}</dt><dd>{t('5% of the stake and the licence, for good. It happens when one key runs on two computers, so never do that.')}</dd></div>
		<div><dt>{t('The licence is over')}</dt><dd>{t('The Assembly gives it for three years. Ask for a new one in time.')}</dd></div>
	</dl>
</div>

<div class="block">
	<Banner is="book" /><h2>{t('The words')}</h2>
	<dl class="facts wide" style="margin-top:14px">
		<div><dt>{t('Node')}</dt><dd>{t('The program that keeps a whole copy of the chain. Every validator is a node, and not every node is a validator.')}</dd></div>
		<div><dt>{t('Weight')}</dt><dd>{t('The DUKT staked with a validator. It says how much its signature counts, and how often it makes a block.')}</dd></div>
		<div><dt>{t('Signing key')}</dt><dd>{t('It signs blocks and lies on this computer. It is not your wallet and moves no coins.')}</dd></div>
		<div><dt>{t('Licence')}</dt><dd>{t('The Assembly’s permission to run a validator. Coins alone are not enough.')}</dd></div>
		<div><dt>{t('Staking')}</dt><dd>{t('You put coins behind a validator. They earn a part of its pay, and share its loss if it signs twice.')}</dd></div>
	</dl>
</div>

<div class="block" id="exam">
	<Banner is="exam" /><h2>{t('The validator’s exam')}</h2>
	{#if q < 0}
		<p class="quiet" style="margin:6px 0 14px">{t('Five questions. You can try as often as you like.')}{play.kept.done.exam ? ' ' + t('You have passed it already.') : ''}</p>
		<button class="go" onclick={begin}>{t('Begin')}</button>
	{:else if now}
		<p class="quiet small">{t('Question {0} of {1}', q + 1, EXAM.length)}</p>
		<h3 style="margin:6px 0 14px;font-family:inherit;font-weight:800">{t(now.ask)}</h3>
		<div class="answers">{#each now.answers as a, i (a)}<button class={given === null ? '' : i === now.right ? 'go' : i === given ? 'cancel' : ''} disabled={given !== null} onclick={() => answer(i)}>{t(a)}</button>{/each}</div>
		<div aria-live="polite" style="min-height:7em;margin-top:14px">{#if given !== null}<p><b>{given === now.right ? t('Right.') : t('Not quite.')}</b> {t(now.why)}</p>
			<button class="go" style="margin-top:12px" onclick={() => { q++; given = null; }}>{q === EXAM.length - 1 ? t('See how it went') : t('Next question')}</button>{/if}</div>
	{:else}
		<p style="margin:10px 0 14px"><b>{t('{0} of {1} right.', right, EXAM.length)}</b> {right === EXAM.length ? t('You know the job.') : t('Look at the parts above and try again.')}</p>
		<button onclick={begin}>{t('Once more')}</button>
	{/if}
</div>
