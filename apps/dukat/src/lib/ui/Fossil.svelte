<script lang="ts">
	// A block's fingerprint grows on its board until it comes to rest, and what is left is named.
	import { dig, FIELD, seed, SPECIES } from '#lib/fossils.ts';
	import { plural } from '#lib/words.ts';
	import { t, tongue } from '#lib/tongue.ts';

	type Props = { hash: string; height: number; /** Told when the board has come to rest. */ rests?: () => void };
	let { hash, height, rests }: Props = $props();
	const grown = $derived.by(() => {
		const boards: Uint8Array[] = [];
		return { boards, finds: dig(hash, boards)?.finds ?? {} };
	});
	const boards = $derived(grown.boards);
	const finds = $derived(grown.finds);
	const kinds = $derived(SPECIES.filter((s) => finds[s.id]));
	let at = $state(0);
	const over = $derived(at >= boards.length - 1);

	function grow(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d')!;
		const ink = getComputedStyle(document.documentElement).getPropertyValue('--life');
		const old = getComputedStyle(document.documentElement).getPropertyValue('--hue');
		const first = seed(hash);
		const draw = (i: number) => {
			ctx.clearRect(0, 0, FIELD, FIELD);
			boards[i].forEach((c, k) => {
				if (!c) return;
				ctx.fillStyle = first?.[k] && i < 40 ? old : ink;
				ctx.fillRect(k % FIELD, Math.floor(k / FIELD), 1, 1);
			});
		};
		const last = boards.length - 1;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			draw((at = last));
			return;
		}
		at = 0;
		draw(0);
		let i = 0;
		let wait = 12; // the fingerprint itself stays a moment
		const clock = setInterval(() => {
			if (wait-- > 0) return;
			i++;
			draw(i);
			if (i % 5 === 0 || i === last) at = i;
			if (i >= last) {
				clearInterval(clock);
				rests?.();
			}
		}, 45);
		return () => clearInterval(clock);
	}
</script>

<div class="dig">
	{#key hash}
		<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
		<canvas width={FIELD} height={FIELD} {@attach grow} role="img" aria-label={t('The fingerprint of block {0} grows', height)}></canvas>
	{/key}
	<div>
		<p class="quiet">{t('Block {0}', height)}</p>
		<h3>{over ? (kinds.length ? t('This is what it left') : t('Nothing with a name was left')) : at < 1 ? t('Its fingerprint') : t('Generation {0}', at)}</h3>
		{#if over}<p class="finds">{#each kinds as s (s.id)}<span title={t(s.says)}>{tongue === 'en' ? plural(finds[s.id], s.name.toLowerCase(), s.name.toLowerCase() + 's') : `${t(s.name)}: ${finds[s.id]}`}{#if s.one >= 20}<b>{t('rare')}</b>{/if}</span>{/each}</p>
		{:else}<p class="quiet small">{t('256 bits make a board of 16 × 16. It grows by the rule of the Game of Life.')}</p>{/if}
	</div>
</div>
