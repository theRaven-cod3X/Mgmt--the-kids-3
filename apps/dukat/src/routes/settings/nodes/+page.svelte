<script lang="ts">
	// All nodes of one person, and the way to one more.
	import { addresses } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { guests } from '#lib/guests.svelte.ts';
	import { doorOf, heart, isTail } from '#lib/nodes.ts';
	import { goesOn } from '#lib/quorum.ts';
	import { t } from '#lib/tongue.ts';
	import { count } from '#lib/words.ts';
	import Guests from '#lib/ui/Guests.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Pixels from '#lib/ui/Pixels.svelte';

	const node = $derived(app.node);
	const door = $derived(doorOf(node?.openAt));
	let tail = $state<string | undefined>();
	$effect(() => void addresses().then((a) => (tail = a.find(isTail)), () => {}));
	const seats = $derived(app.network?.seats ?? []);
	const all = $derived(seats.reduce((n, s) => n + s.power, 0));
	const power = (operator: string) => seats.find((s) => heart(s.account) === heart(operator) && !s.revoked)?.power ?? 0;
	const here = $derived(node?.card ? [{ name: node.card.name, power: app.here?.power ?? 0, height: node.height }, ...node.machines.map((m) => ({ name: m.title || m.name, power: power(m.operator) || m.power, height: m.height }))] : []);
	const share = (n: number) => (n && all ? `${count(Math.round((100 * n) / all))}%` : '–');
	/** Without this computer more than two thirds of the weight no longer sign. */
	const alone = $derived(all > 0 && !goesOn(all, here.reduce((n, x) => n + x.power, 0)));
</script>

<div class="head"><h1>{t('Set up nodes')}</h1><p>{t('Run the chain on more computers of your own, at home or on a server. Tailscale joins them in a private network.')}</p></div>
{#if !app.look || !node?.chain}<NoChain />{:else}
	<div class="block row"><div><h2>Tailscale</h2><p class="quiet">{tail ? t('This computer is {0} in your Tailscale network.', tail) : t('This computer is in no Tailscale network now. Install it from tailscale.com, and leave its Funnel off.')}</p></div></div>
	<div class="pair" style="margin-top:14px">
		<div class="block"><span class="pic"><Pixels icon="home" size={38} /></span><h2>{t('A computer at home')}</h2><p>{t('It has a screen and Dukát on it. The two apps do the rest.')}</p><div class="acts"><a class="button go" href="/settings/home">{t('Set it up')}</a></div></div>
		<div class="block"><span class="pic"><Pixels icon="machine" size={38} /></span><h2>{t('A server (VPS)')}</h2><p>{t('A rented server, also called VPS. The app shows the lines, and you run them yourself.')}</p><div class="acts"><a class="button go" href="/settings/vps">{t('Set it up')}</a></div></div>
	</div>
	<div class="block" style="margin-top:14px"><h2>{t('How they are joined')}</h2>
		<div class="map">
			<div class="net"><b class="cap">{t('Your private network')}</b>
				<div class="mid"><div class="box"><b>{t('This computer')}</b><small>{door || t('Not open yet')}</small></div><i class={{ on: door }}></i>
					<div class="ends">{#each guests.all as g (g.signer ?? g.operator)}<div class="box"><b>{g.name}</b><small>{g.address?.split(':')[0] ?? ''}</small></div>{:else}<div class="box off"><b>{t('A computer at home')}</b></div><div class="box off"><b>{t('A server (VPS)')}</b></div>{/each}</div></div>
			</div>
			<p class="out"><b>{t('The internet')}</b><small>{t('finds no door')}</small></p>
		</div>
	</div>
	<section><h2>{t('Your nodes')}</h2>
		<div class="block scroll" style="margin-top:12px"><table><thead><tr><th>{t('Name')}</th><th>{t('Newest block')}</th><th>{t('Weight')}</th></tr></thead>
			<tbody>{#each here as x (x.name)}<tr><td><b>{x.name}</b> <span class="quiet">· {t('this computer')}</span></td><td>{x.height ? count(x.height) : '–'}</td><td>{share(x.power)}</td></tr>{/each}</tbody></table></div>
		{#if alone}<p class="note" style="margin-top:14px"><b>{t('This computer')}:</b> {t('Without it the chain stands still, because more than two thirds of the weight have to sign.')}</p>{/if}
		<Guests />
	</section>
{/if}

<style>
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 8px 14px 8px 0;
		text-align: start;
	}
	th {
		color: var(--quiet);
	}
	.pic {
		color: var(--sun);
	}
	.map {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
		margin-top: 14px;
	}
	.net {
		flex: 1 1 420px;
		min-width: 0;
		padding: 14px 18px 18px;
		background: var(--well);
		outline: 3px dashed var(--pos);
		outline-offset: -3px;
	}
	.cap {
		color: var(--pos-word);
		font-size: 0.95rem;
	}
	.mid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(16px, 60px) minmax(0, 1fr);
		align-items: center;
		margin-top: 10px;
	}
	.mid > i {
		border-top: 4px dashed var(--rule);
	}
	.mid > i.on {
		border-top: 4px solid var(--ok);
	}
	.ends {
		display: grid;
		gap: 10px;
	}
	.box {
		padding: 10px 14px 12px;
		background: var(--raise);
		overflow-wrap: anywhere;
	}
	.box.off {
		color: var(--quiet);
	}
	.box small,
	.out small {
		display: block;
		color: var(--quiet);
	}
	@media (max-width: 560px) {
		.net {
			padding: 12px;
		}
		.mid {
			grid-template-columns: minmax(0, 1fr) 12px minmax(0, 1fr);
		}
		.box {
			padding: 8px 8px 10px;
			font-size: 0.92rem;
		}
	}
	.out {
		flex: 0 1 140px;
		padding-inline-start: 14px;
		border-inline-start: 8px solid var(--stop);
	}
</style>
