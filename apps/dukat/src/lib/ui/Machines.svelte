<script lang="ts">
	// All validators on this computer: the app's own node, and those in containers beside it.
	import { app } from '#lib/app.svelte.ts';
	import { goesOn, standing as stands } from '#lib/quorum.ts';
	import { heard, t } from '#lib/tongue.ts';
	import type { Machine } from '#lib/types.ts';
	import { count } from '#lib/words.ts';
	import Form from './Form.svelte';
	import { run, work } from './Work.svelte';

	/** How the app's own node is, in words. */
	let { standing }: { standing: string } = $props();
	const node = $derived(app.node!);
	const seats = $derived(app.network?.seats ?? []);
	/** One wallet has two spellings, which differ at the beginning and in the last six letters. */
	const same = (a: string, b = '') => a.slice(a.indexOf('1'), -6) === b.slice(b.indexOf('1'), -6);
	const seatOf = (m: Machine) => seats.find((s) => same(s.account, m.operator) && !s.revoked);
	const jailed = (m: Machine) => seatOf(m)?.jailed ?? '';
	const signs = (m: Machine) => m.answers && !m.catchingUp && m.power > 0;
	/** What the chain counts, also when the machine itself is silent. */
	const weight = (m: Machine) => seatOf(m)?.power ?? m.power;

	const total = $derived(seats.reduce((n, s) => n + s.power, 0));
	const own = $derived(node.answers && !node.catchingUp ? node.power : 0);
	const away = $derived(node.machines.filter((m) => !signs(m)).reduce((n, m) => n + weight(m), 0) + (own ? 0 : (app.here?.power ?? 0)));
	const signing = $derived(node.machines.filter(signs).length + (own ? 1 : 0));
	const heaviest = $derived(Math.max(own, ...node.machines.filter(signs).map(weight)));

	const chain = $derived(stands(total, away, heaviest));

	const how = (m: Machine) =>
		m.failing ? t('It stops again and again') : !m.running ? t('It stands still') : !m.answers ? t('It is starting') : m.catchingUp ? t('It is catching up') : m.power > 0 ? t('It runs, and signs blocks') : t('It runs, and signs nothing');
	let stopping = $state<Machine | null>(null);
	const start = (m: Machine) => run(t('Starting. The first new blocks take a moment.'), t('It runs.'), { do: 'machine_start', name: m.name });
	async function stop() {
		const name = stopping!.name;
		stopping = null;
		await run(t('Stopping.'), t('It stands still. Your coins are safe.'), { do: 'machine_stop', name });
	}
</script>

<section>
	<h2>{t('Your validators on this computer')}</h2>
	<p class="quiet">{t('{0} of {1} sign blocks.', signing, node.machines.length + 1)}
		{#if total}{chain === 'still' ? t('The chain stands still until validators with more than two thirds of the weight are back.') : chain === 'safe' ? t('Any one of them may be missing, and the chain goes on.') : t('If one more is missing, the chain can stand still.')}{/if}</p>
	<ul class="list" style="margin-top:12px">
		<li class="row"><div><p><b>{node.card?.name ?? t('This node')}</b> <span class="quiet">· {t('This node')}</span></p><p class="quiet small">{standing}{node.answers ? ' · ' + t('Block {0}', count(node.height)) : ''}</p></div></li>
		{#each node.machines as m (m.name)}
			<li class="row"><div><p><b>{m.title || m.name}</b>{#if m.title && m.title !== m.name}{' '}<span class="quiet">· {m.name}</span>{/if}</p>
					<p class="quiet small">{how(m)}{m.answers ? ' · ' + t('Block {0}', count(m.height)) : ''}</p>
					{#if jailed(m)}<p class="small">{t('This validator is {0}.', heard(jailed(m)))}</p>{/if}</div>
				<div class="acts">
					{#if jailed(m) && m.answers && same(m.operator, app.me?.address)}<button class="go" disabled={Boolean(work.now)} onclick={() => app.sign({ do: 'return' }, t('It is back at work'))}>{t('Return to work')}</button>{/if}
					{#if m.running || m.failing}<button class="cancel" aria-label="{t('Stop')}: {m.title || m.name}" disabled={Boolean(work.now)} onclick={() => (stopping = m)}>{t('Stop')}</button>
					{:else}<button class="go" aria-label="{t('Start')}: {m.title || m.name}" disabled={Boolean(work.now)} onclick={() => start(m)}>{t('Start')}</button>{/if}
				</div></li>
		{/each}
	</ul>
</section>

{#if stopping}
	<Form is="sleeps" title={t('Stop {0}?', stopping.title || stopping.name)} go={t('Stop it')} danger act={stop} onclose={() => (stopping = null)}>
		<p>{!signs(stopping) || goesOn(total, away + weight(stopping)) ? t('The chain goes on without it. After a long absence it loses a small part of its stake, more each time, and has to return to work.') : t('Without it the chain stands still, because more than two thirds of the weight have to sign.')}</p>
	</Form>
{/if}
