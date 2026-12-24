<script lang="ts" module>
	/** One validator at the table. "mark" is what it did in this round. */
	export type Chair = { id: string; name: string; power: number; awake: boolean; mark?: 'makes' | 'votes' | 'signs' };
	/** A block needs MORE than two thirds of the weight. */
	export const enough = (chairs: Chair[]) => {
		const all = chairs.reduce((n, c) => n + c.power, 0);
		return 3 * chairs.reduce((n, c) => n + (c.awake ? c.power : 0), 0) > 2 * all;
	};
</script>

<script lang="ts">
	import { nice, t } from '#lib/tongue.ts';
	// The validators as a ring, each as wide as its weight. A click sends one to sleep or wakes it.
	let { chairs, toggle, middle, under = '' }: { chairs: Chair[]; toggle?: (id: string) => void; middle: string; under?: string } = $props();
	const all = $derived(chairs.reduce((n, c) => n + c.power, 0) || 1);
	const awake = $derived(chairs.reduce((n, c) => n + (c.awake ? c.power : 0), 0));
	const R = 84;
	const ROUND = 2 * Math.PI * R;
	const parts = $derived.by(() => {
		let from = 0;
		return chairs.map((c) => {
			const part = { ...c, from, size: c.power / all };
			from += part.size;
			return part;
		});
	});
	const colour = (c: Chair) => (!c.awake ? 'var(--stop)' : c.mark === 'makes' ? 'var(--here)' : c.mark === 'votes' ? 'var(--go-edge)' : 'var(--go)');
</script>

<div class="table">
	<svg viewBox="0 0 220 220" role="img" aria-label={t('{0}% of the weight is awake', nice(((100 * awake) / all).toFixed(1)))}>
		<g transform="rotate(-90 110 110)" fill="none">
			{#each parts as c (c.id)}
				{const gap = $derived(chairs.length > 1 ? Math.min(3, (c.size * ROUND) / 3) : 0)}
				<circle cx="110" cy="110" r={R} stroke={colour(c)} stroke-width="26" stroke-dasharray="{Math.max(0.5, c.size * ROUND - gap)} {ROUND}" stroke-dashoffset={-c.from * ROUND} />
			{/each}
			<circle cx="110" cy="110" r="62" stroke="var(--well)" stroke-width="8" />
			<circle cx="110" cy="110" r="62" stroke={enough(chairs) ? 'var(--go)' : 'var(--stop)'} stroke-width="8" stroke-dasharray="{(awake / all) * 2 * Math.PI * 62} 400" />
			<line x1={110 + 56 * Math.cos((4 * Math.PI) / 3)} y1={110 + 56 * Math.sin((4 * Math.PI) / 3)} x2={110 + 69 * Math.cos((4 * Math.PI) / 3)} y2={110 + 69 * Math.sin((4 * Math.PI) / 3)} stroke="var(--word)" stroke-width="3" />
		</g>
		<text x="110" y="108" text-anchor="middle" class="middle">{middle}</text>
		<text x="110" y="128" text-anchor="middle" class="under">{under}</text>
	</svg>
	<div>
		<p class="quiet small">{t('The mark on the inner ring is two thirds. A block needs more than that.')}</p>
		<ul class="chairs">
			{#each chairs as c (c.id)}
				<li>{#if toggle}<button aria-pressed={!c.awake} onclick={() => toggle(c.id)}><i style:background={colour(c)}></i><span>{c.name}<small>{nice(((100 * c.power) / all).toFixed(1))}% · {c.awake ? t('awake') : t('asleep')}</small></span></button>
					{:else}<div><i style:background={colour(c)}></i><span>{c.name}<small>{!c.awake ? t('asleep') : c.mark === 'makes' ? t('makes the block') : c.mark === 'votes' ? t('says it is right') : c.mark === 'signs' ? t('has signed') : t('waits')}</small></span></div>{/if}</li>
			{/each}
		</ul>
	</div>
</div>
