<script lang="ts">
	// Opens this computer to the private network, and closes it again.
	import { addresses } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { doorOf, isTail } from '#lib/nodes.ts';
	import { t } from '#lib/tongue.ts';
	import Form from './Form.svelte';
	import { run, work } from './Work.svelte';

	const node = $derived(app.node);
	const door = $derived(doorOf(node?.openAt));
	const busy = $derived(Boolean(work.now));
	let ips = $state<string[]>([]);
	let at = $state('');
	$effect(() => void addresses().then((a) => ([ips, at] = [a, a.find(isTail) ?? a[0] ?? '']), () => {}));
	let ask = $state<'' | 'open' | 'close'>('');
</script>

{#if door}<p class="quiet">{t('Others reach it at this address:')} <b>{door}</b><br />{t('On the list: {0}. Connected now: {1}.', node?.letIn ?? 0, node?.connected ?? 0)}</p>
	<!-- Closing forgets everyone on the list, and the machines on this computer are on it too. -->
	{#if !node?.machines.length}<button disabled={busy} onclick={() => (ask = 'close')}>{t('Close it again')}</button>{/if}
{:else}<p class="quiet">{t('Without this nobody can reach it.')}</p><button class="go" disabled={busy || !ips.length || !node?.chain} onclick={() => (ask = 'open')}>{t('Open it')}</button>
	{#if !ips.length}<p class="quiet small">{t('This computer has no address in a private network now.')}</p>{/if}{/if}

{#if ask === 'open'}
	<Form is="door" title={t('Open it to your network?')} go={t('Open it')} act={async () => { ask = ''; await run(t('Opening. The node starts again for a moment.'), t('Computers you let in can reach it now.'), { do: 'open', address: at }); }} onclose={() => (ask = '')}>
		<label>{t('This computer’s address')}<select bind:value={at}>{#each ips as ip (ip)}<option value={ip}>{ip}{isTail(ip) ? ' · Tailscale' : ''}</option>{/each}</select></label>
		<p>{t('Do this only in a network you trust, such as your home. A stranger is turned away.')}</p>
		<p class="note">{t('From then on a backup of this chain cannot be put back, because other computers know the later blocks.')}</p>
	</Form>
{:else if ask === 'close'}
	<Form is="nope" title={t('Close it again?')} go={t('Close it')} danger act={async () => { ask = ''; await run(t('Closing. The node starts again for a moment.'), t('No other computer reaches it now.'), { do: 'close' }); }} onclose={() => (ask = '')}>
		<p>{t('The other computers lose this one, and you would have to let each of them in again.')} {(app.network?.seats.filter((s) => s.power > 0).length ?? 0) > 1 ? t('The chain then stands still or takes a validator out.') : ''}</p>
	</Form>
{/if}
