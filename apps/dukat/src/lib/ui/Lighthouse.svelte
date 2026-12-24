<script lang="ts">
	// The keeper's tower: how the node is, in one picture. The lamp burns while this computer signs, the sea is rough while
	// something needs a hand, and every transaction of the newest blocks sails past as a ship.
	import { app } from '#lib/app.svelte.ts';
	import { play } from '#lib/play.svelte.ts';
	import { seasonOf } from '#lib/season.ts';
	import { t } from '#lib/tongue.ts';

	const [W, H, SEA] = [300, 92, 66];
	const node = $derived(app.node);
	const signs = $derived(Boolean(node?.running && node.answers && node.power > 0 && !app.here?.jailed));
	const awake = $derived(Boolean(node?.running));
	const full = $derived(play.hearts.filter((h) => h.full).length);
	const rough = $derived(awake && full < 4);
	const others = $derived(Math.max(0, (app.network?.seats.filter((s) => s.power > 0).length ?? 0) - (signs ? 1 : 0)));
	const ships = $derived(play.blocks.filter((b) => b.txs).map((b) => ({ at: b.height, n: b.txs })));
	const words = $derived(
		(signs ? t('The lamp burns: your validator signs.') : awake ? t('A small light in the window: your node follows the chain and signs nothing.') : t('The tower is dark: your node stands still.')) +
			(rough ? ' ' + t('The sea is rough, because something needs your hand.') : '') +
			(others ? ' ' + t('{0|other light shines|other lights shine} along the coast.', others) : '') +
			(ships.length ? ' ' + t('{0|ship sails|ships sail} by with payments and votes.', ships.reduce((n, s) => n + s.n, 0)) : '')
	);

	function scene(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d')!;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const day = matchMedia('(prefers-color-scheme: light)');
		const box = (x: number, y: number, w: number, h: number, ink: string) => {
			ctx.fillStyle = ink;
			ctx.fillRect(Math.round(x), Math.round(y), w, h);
		};
		const stars = Array.from({ length: 34 }, (_, i) => [(i * 73 + 11) % W, (i * 31 + 5) % 44, i % 5]);
		const drops = Array.from({ length: 46 }, (_, i) => [(i * 47) % W, (i * 29) % H, 1 + (i % 3)]);
		function draw(t: number) {
			const light = day.matches;
			const snow = play.kept.seasons && ['winter', 'christmas', 'birthday'].includes(seasonOf(new Date()).id);
			const [sky, far, sea, wave, rock, wall] = light ? ['#9FD4E8', '#C9E9F2', '#3E86A8', '#79B8D0', '#5A4632', '#FFF9EE'] : ['#141B3A', '#26305E', '#0F2A44', '#2B5C7D', '#2C2018', '#EFE6D8'];
			box(0, 0, W, H, rough ? (light ? '#8FA3AE' : '#171A28') : sky);
			box(0, 44, W, SEA - 44, rough ? (light ? '#A9B8BF' : '#202536') : far);
			if (!light && !rough) for (const [x, y, k] of stars) if (k !== Math.floor(t / 900) % 5) box(x, y, 1, 1, '#FFF4DC');
			if (rough) for (let i = 0; i < 6; i++) box(((i * 61 + t / 160) % (W + 60)) - 50, 6 + ((i * 17) % 22), 46, 6, light ? '#74858E' : '#2A3044');
			// the other validators' lights
			for (let i = 0; i < Math.min(others, 6); i++) {
				const x = 270 - i * 24;
				box(x - 4, SEA - 5, 9, 5, rock);
				box(x, SEA - 11, 2, 6, wall);
				if (Math.floor(t / 600 + i) % 3) box(x - 1, SEA - 13, 4, 2, '#FFC857');
			}
			const [lx, ly] = [47, 21];
			if (signs) {
				// The beam goes round: long to the side, short towards the eye.
				const turn = calm ? 0.35 : t / 1900;
				for (const a of [turn, turn + Math.PI]) {
					const [dx, deep] = [Math.cos(a), Math.sin(a)];
					ctx.fillStyle = `rgba(255,226,140,${(light ? 0.4 : 0.3) * (0.45 + 0.55 * Math.abs(dx))})`;
					const long = dx * 250;
					for (let s = 0; s < 40; s++) {
						const thick = 2 + (s / 40) * (6 + 5 * Math.abs(deep));
						ctx.fillRect(Math.round(lx + (long * s) / 40), Math.round(ly - thick / 2 + (s / 40) * 7), Math.ceil(Math.abs(long) / 40) + 1, Math.round(thick));
					}
				}
			}
			box(0, SEA, W, H - SEA, rough ? (light ? '#55707E' : '#122031') : sea);
			const high = rough ? 3 : 1;
			for (let row = 0; row < 5; row++) for (let x = -20 + ((t / (rough ? 45 : 110)) * (row % 2 ? 1 : 0.6)) % 26; x < W; x += 26) box(x + row * 7, SEA + 2 + row * 5 + Math.round(Math.sin(t / 500 + x + row) * high), 9, 1, wave);
			for (const [i, s] of ships.entries()) {
				const x = ((s.at * 37 + (calm ? 0 : t / 70)) % (W + 40)) - 20;
				const y = SEA + 5 + ((i * 7) % 16) + Math.round(Math.sin(t / 420 + i) * high);
				box(x - 6, y, 13, 3, '#8A4A20');
				box(x - 4, y + 3, 9, 1, '#5F2F12');
				box(x, y - 9, 1, 9, '#5F2F12');
				box(x + 1, y - 8, 6, 6, i % 2 ? '#FBF6FF' : '#FFC857');
			}
			// the rock and the tower
			for (let i = 0; i < 9; i++) box(6 + i * 2, SEA - 14 + i * 3, 82 - i * -2, 3, i % 2 ? rock : light ? '#6B543D' : '#372A1F');
			for (let i = 0; i < 30; i++) box(40 - Math.floor(i / 9), 25 + i, 15 + 2 * Math.floor(i / 9), 1, Math.floor(i / 6) % 2 ? wall : '#C23B4E');
			box(38, 23, 19, 2, rock);
			box(43, 17, 9, 6, signs ? '#FFE9A8' : light ? '#7C93A0' : '#1D2338');
			box(42, 15, 11, 2, '#8F2A3B');
			box(45, 13, 5, 2, '#8F2A3B');
			box(47, 11, 1, 2, rock);
			box(61, 44, 18, 10, wall);
			box(59, 41, 22, 3, '#8A4A20');
			box(61, 39, 18, 2, '#8A4A20');
			box(65, 47, 4, 4, awake ? '#FFC857' : light ? '#7C93A0' : '#1D2338');
			box(73, 47, 4, 7, '#5F2F12');
			if (snow) {
				box(59, 39, 22, 2, '#FFFFFF');
				box(42, 14, 11, 1, '#FFFFFF');
				box(6, SEA - 15, 34, 2, '#FFFFFF');
				box(80, SEA - 13, 12, 2, '#FFFFFF');
			}
			if (rough || snow) for (const [x, y, v] of drops) {
				const fall = calm ? y : (y + (t * v) / (snow ? 90 : 14)) % H;
				if (snow) box((x + Math.sin(t / 900 + y) * 4 + W) % W, fall, 1, 1, '#FFFFFF');
				else box((x + W - fall / 4) % W, fall, 1, 4, light ? '#4F6470' : '#56708A');
			}
		}
		if (calm) {
			$effect(() => draw(0));
			return;
		}
		const clock = setInterval(() => document.hidden || draw(performance.now()), 80);
		draw(performance.now());
		return () => clearInterval(clock);
	}
</script>

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
<canvas class="tower" width={W} height={H} {@attach scene} role="img" aria-label={words}></canvas>
<p class="quiet small">{words}</p>
