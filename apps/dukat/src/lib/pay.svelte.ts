// The diary of the pay for the chain and the wallet that are open (pay.ts), and what this computer works on now.
import { wallet } from './api.ts';
import { app } from './app.svelte.ts';
import { coins } from './away.ts';
import { noted, type Diary, type Sums } from './pay.ts';
import type { Jobs, Mining } from './types.ts';

const EVERY = 60_000;

class Pay {
	diary = $state.raw<Diary | null>(null);
	mining = $state.raw<Mining | null>(null);
	jobs = $state.raw<Jobs | null>(null);
	#busy = false;

	async look() {
		const { look, me } = app;
		if (!look || !me || this.#busy) return;
		this.#busy = true;
		const [mining, jobs] = await Promise.all([
			app.net?.node === false ? null : wallet<Mining>('mining', { mining: {} }).catch(() => null),
			wallet<Jobs>('jobs', { address: me.address }).catch(() => null) // a chain without jobs
		]);
		this.#busy = false;
		if (app.me?.address !== me.address || app.look?.chainId !== look.chainId) return;
		this.mining = mining;
		this.jobs = jobs;
		const sums: Sums = {};
		if (mining) sums.mining = coins(mining.paid);
		for (const m of app.node?.miners ?? []) if (m.stand) sums['mining:' + m.name] = coins(m.stand.paid);
		if (jobs) sums.jobs = coins(jobs.mine?.earned);
		for (const v of look.validators) if (v.mine) sums['stake:' + v.operator] = coins(v.rewards);
		const keep = `dukat-pay-${look.chainId}-${me.address}`;
		let kept: Diary | null = null;
		try {
			kept = JSON.parse(localStorage.getItem(keep) ?? 'null');
		} catch {
			// then it begins anew
		}
		this.diary = noted(kept, sums, new Date());
		localStorage.setItem(keep, JSON.stringify(this.diary));
	}
	begin() {
		const every = setInterval(() => void this.look(), EVERY);
		return () => clearInterval(every);
	}
}
export const pay = new Pay();
