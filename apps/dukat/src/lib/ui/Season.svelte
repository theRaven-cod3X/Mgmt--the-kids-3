<script lang="ts">
	// Something of the season falls behind the blocks of the room. It never covers words, and is still for whoever wants less motion.
	import { seasonOf } from '#lib/season.ts';

	const { id } = seasonOf(new Date());
	const INKS: Record<typeof id, string[]> = {
		winter: ['#FFFFFF'],
		christmas: ['#FFFFFF', '#FFFFFF', '#FFC857', '#E5484D', '#3E9B5F'],
		birthday: ['#E5484D', '#5A6BF0', '#F2A33A', '#E86FB4', '#79E8BE', '#FFFFFF'],
		spring: ['#F7B4CF', '#FBD9E6'],
		summer: ['#FFE28C'],
		autumn: ['#D9772B', '#B8451F', '#E3A73A']
	};
	function fall(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d')!;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const inks = INKS[id];
		const bits = Array.from({ length: 42 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, v: 0.6 + (i % 5) * 0.22, s: 3 + 3 * (i % 3 === 0 ? 1 : 0), ink: inks[i % inks.length] }));
		const draw = (t: number) => {
			const [w, h] = [canvas.clientWidth, canvas.clientHeight];
			if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
			ctx.clearRect(0, 0, w, h);
			for (const b of bits) {
				// Fireflies stay where they are and glow. Everything else falls.
				const y = id === 'summer' ? b.y * h + Math.sin(t / 1700 + b.x * 9) * 26 : ((b.y + (t * b.v) / 26000) % 1) * (h + 12) - 6;
				const x = b.x * w + Math.sin(t / 1900 + b.y * 9) * (id === 'autumn' || id === 'spring' ? 26 : 12);
				ctx.globalAlpha = id === 'summer' ? 0.25 + 0.55 * Math.max(0, Math.sin(t / 800 + b.x * 30)) : 0.6;
				ctx.fillStyle = b.ink;
				ctx.fillRect(Math.round(x / 3) * 3, Math.round(y / 3) * 3, b.s, b.s);
			}
		};
		if (calm) return void draw(4000);
		const clock = setInterval(() => document.hidden || draw(performance.now()), 66);
		return () => clearInterval(clock);
	}
</script>

<canvas class={['season', id]} {@attach fall} aria-hidden="true"></canvas>
