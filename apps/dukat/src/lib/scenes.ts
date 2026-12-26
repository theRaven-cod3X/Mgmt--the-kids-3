// The moving pictures of the app: a strip above a page, and the wide ones on some pages. Each one is a function that
// draws one moment. The width follows the window, so what matters stands around the middle.
import type { Brush, Sprite } from './pixels.ts';

// ---------- the figures ----------
const PIP: Sprite = ['..g.......g..', '...w.....w...', '....wwwww....', '..wwwwwwwww..', '.wwwwwwwwwww.', '.wwwkwwwkwww.', '.wwwkwwwkwww.', '.wpwwwwwwwpw.', '.wwwwkwkwwww.', '.wwwwwkwwwww.', '.wwwwwwwwwww.', '.ww.www.www..'];
const PIP_WINK = PIP.with(5, '.wwwwwwwwwww.');
const PIP_STEP = PIP.with(11, '..www.w.www..');
const BEEP: Sprite = ['......v......', '......V......', '.vvvvvvvvvvv.', '.vVVVVVVVVVv.', '.vViyViiyiVv.', '.vViyiiiyiVv.', '.vViiiiiiiVv.', '.vViyyyyyiVv.', '.vVVVVVVVVVv.', '.vvvvvvvvvvv.', '..VV.....VV..', '..VV.....VV..'];
const BEEP_LOOK = BEEP.with(4, '.vViiiiiiiVv.').with(7, '.vViiyyyiiVv.');
const WOMAN: Sprite = ['..rrrr..', '.rrffrr.', '.rfkfkr.', '..ffff..', '..wwww..', '.fwrrwf.', '.f.rr.f.', '..bbbb..', '.bbbbbb.', '.bybyby.', '..N..N..'];
export const MAN: Sprite = ['..nnnn..', '.nnnnnn.', '.nfkfk..', '..ffff..', '..wwww..', '.fwwwwf.', '.f.ww.f.', '..rrrr..', '..bbbb..', '..b..b..', '..N..N..'];
const COTTAGE: Sprite = ['.......nn.......', '.....nnnnnn.....', '...nnnnnnnnnn...', '.nnnnnnnnnnnnnn.', 'NNNNNNNNNNNNNNNN', '.cccccccccccccc.', '.crcccccccccrcc.', '.ccllcNNNcllccc.', '.ccllcNNNcllccc.', '.cccccNNNcccccc.', '.rwrwrNNNrwrwrw.'];
const COIN: Sprite[] = [['..yyy..', '.yllYy.', 'ylyyyYy', 'ylyryYy', 'yyyyyYy', '.yYYYy.', '..yyy..'], ['..yy...', '.ylYy..', '.ylYy..', '.ylYy..', '.ylYy..', '.yYYy..', '..yy...'], ['...y...', '...Y...', '...Y...', '...Y...', '...Y...', '...Y...', '...y...'], ['...yy..', '..yYly.', '..yYly.', '..yYly.', '..yYly.', '..yYYy.', '...yy..']];
const LAMP: Sprite = ['...n...', '..nnn..', '.nlyln.', '.nyyyn.', '.nlyln.', '..nnn..'];
const LAMP_OUT = LAMP.map((r) => r.replace(/[ly]/g, 'S'));
const SERVER: Sprite = ['ssssssssssss', 'sddddddddddS', 'sdgddddSSSdS', 'sddddddddddS', 'ssssssssssss', 'sddddddddddS', 'sdydSSSSSSdS', 'sddddddddddS', 'ssssssssssss', 'sddddddddddS', 'sdgddddSSSdS', 'sddddddddddS', 'SSSSSSSSSSSS'];
const SCREEN: Sprite = ['ssssssssssssss', 'siiiiiiiiiiiiS', 'siggiggggiiiiS', 'siiiiiiiiiiiiS', 'sigggiggiigiiS', 'siiiiiiiiiiiiS', 'siggiiiiiiiiiS', 'ssssssssssssSS', '.....sSSs.....', '...ssssssSs...'];
const BIRD: Sprite[] = [['..w.....', '..ww....', '.wwww.ww', 'yw.wwwww', '..wwwww.', '...ww...'], ['........', '......ww', '.wwwwwww', 'yw.wwww.', '...ww...', '...w....']];
const HEART: Sprite = ['.rr.rr.', 'rprrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
const STAR: Sprite = ['...y...', '..yly..', 'yylllyy', '.yllly.', '.yyyyy.', '.y...y.'];
const PAPER: Sprite = ['wwwwwwww', 'wssssssw', 'wwwwwwww', 'wsssswww', 'wwwwwwww', 'wsssssww', 'wwwwwwrw', 'wwwwwrrr', 'wwwwwwrw'];
const LETTER: Sprite = ['wwwwwwwww', 'wcwwwwwcw', 'wwcwwwcww', 'wwwcrcwww', 'wwwwwwwww'];
const TREE: Sprite = ['....t....', '...ttT...', '..tttTT..', '...ttT...', '..tttTT..', '.ttttTTT.', '..tttTT..', '.ttttTTT.', 'tttttTTTT', '....n....', '....n....'];
const SHIP: Sprite = ['......N.......', '.....rNww.....', '....rrNwww....', '...rrrNwwww...', '..rrrrNwwwww..', '......N.......', 'nnnnnnnnnnnnnn', '.nynnynnynnyn.', '..NNNNNNNNNN..'];
const KEY: Sprite = ['.yyy........', 'yy.yy.......', 'y...yyyyyyyy', 'yy.yy...y.yy', '.yyy....y..y'];
const PICK: Sprite[] = [['..sssss..', '.ss.n.ss.', '.s..n..s.', '....n....', '....n....', '....n....'], ['......ss.', '....nn.ss', '...nn...s', '..nn....s', '.nn......', 'nn.......']];
const CHEST: Sprite = ['..nnnnnnnnnnnnnn..', '.nnnnnnnyynnnnnnn.', 'nNnnnnnnyynnnnnnNn', 'yyyyyyyyyyyyyyyyyy', 'nNnnnnnyyyynnnnnNn', 'nNnnnnnyNNynnnnnNn', 'nNnnnnnyyyynnnnnNn', 'nNnnnnnnnnnnnnnnNn', 'yyyyyyyyyyyyyyyyyy'];
const CUBE: Sprite = ['.bbbbbbbbbbb.', 'bbbbbbbbbbbbb', 'bBBBBBBBBBBBb', 'bBwBwwBwBwwBb', 'bBBBBBBBBBBBb', 'bBwwBwBwwBwBb', 'bBBBBBBBBBBBb', 'bBwBwwBwwBBBb', 'bBBBBBBBBBBBb', 'bbbbbbbbbbbbb', '.BBBBBBBBBBB.'];
const inked = (s: Sprite, from: string, to: string): Sprite => s.map((r) => r.replace(new RegExp(`[${from}]`, 'g'), (c) => to[from.indexOf(c)]));
const GOLD_CUBE = inked(CUBE, 'bB', 'yY');
const GREEN_CUBE = inked(CUBE, 'bB', 'gG');

// ---------- the land behind them ----------
/** The night over blue print cloth: stars, hills, and a stitched border for the ground. Says where the ground is. */
export function night(b: Brush, hills = true) {
	const g = b.h - 6;
	['#0B1030', '#0F1538', '#141B46', '#1A2354', '#212C64'].forEach((ink, i) => b.box(0, Math.floor((i * g) / 5), b.w, Math.ceil(g / 5) + 1, ink));
	for (let i = 0; i < b.w / 6; i++) {
		const lit = b.turn(520, 7, i * 910);
		if (lit) b.box(some(i, 1) % b.w, some(i, 2) % Math.floor(g * 0.66), 1, 1, lit === 3 ? 'w' : i % 5 ? '#7F8CC8' : 'y');
	}
	if (hills) for (let x = 0; x < b.w; x++) {
		const y = Math.round(4 + 3 * Math.sin(x / 23) + 2 * Math.sin(x / 9 + 2));
		b.box(x, g - y, 1, y, '#121A45');
	}
	b.box(0, g, b.w, 6, 'c');
	b.box(0, g, b.w, 1, '#B9A98C');
	for (let x = -(b.w % 8) / 2; x < b.w; x += 8) {
		b.box(x + 1, g + 3, 3, 1, 'r');
		b.box(x + 2, g + 2, 1, 3, 'r');
		b.box(x + 6, g + 3, 1, 1, 'B');
	}
	return g;
}
/** Cottages with smoke along the ground, left and right of the middle that a picture needs for itself. */
export function village(b: Brush, g: number, free: number) {
	for (const side of [-1, 1])
		for (let i = 0, x = b.w / 2 + side * (free / 2 + 12); x > -8 && x < b.w + 8; i++, x += side * 34) {
			if (i % 2) b.put(TREE, x, g);
			else {
				b.put(COTTAGE, x, g);
				for (let k = 0; k < 3; k++) {
					const up = b.round(3000, k * 1000 + i * 400);
					b.box(x + 4 + Math.sin(up * 5) * 2, g - 12 - up * 9, 1 + Math.round(up), 1 + Math.round(up), up < 0.7 ? '#7F8CC8' : '#4A568F');
				}
			}
		}
}
const pip = (b: Brush, x: number, g: number, late = 0) => b.put(b.turn(170, 19, late) === 0 ? PIP_WINK : PIP, x, g - (b.turn(420, 4, late) === 0 ? 1 : 0));
const coin = (b: Brush, x: number, y: number, late = 0) => b.put(COIN[b.turn(130, 4, late)], x, y);
/** A number that looks thrown, the same at every look. */
const some = (i: number, s: number) => (Math.imul(i * 7 + s, 0x9e3779b1) >>> 0) >> 9;
const sum = (n: number) => Array.from({ length: n }, (_, i) => i);
function tower(b: Brush, x: number, g: number, lit: boolean, late = 0) {
	if (lit) {
		const a = Math.cos(b.t / 900 + late);
		for (let i = 2; i < 16; i++) b.box(x + a * i * 1.5 - 1, g - 19 - (i >> 3), 2, 1 + (i >> 2), `rgba(255,226,140,${0.5 - i / 36})`);
	}
	for (let i = 0; i < 15; i++) b.box(x - 3 - (i > 9 ? 1 : 0), g - 15 + i, i > 9 ? 8 : 6, 1, (i >> 2) % 2 ? 'c' : 'r');
	b.box(x - 4, g - 16, 8, 1, 'N');
	b.box(x - 2, g - 20, 4, 4, lit ? 'l' : 'd');
	b.box(x - 3, g - 21, 6, 1, 'R');
	b.box(x - 1, g - 22, 2, 1, 'R');
}

// ---------- the pictures ----------
export type Draw = (b: Brush, /** What the page wants to show: a step, or an age. */ at: number, /** How many steps there are. */ of?: number) => void;
/** The night without hills or houses, for one large step of a page. */
const STEPS = {
	/** Which computer? A light goes from one server to the next. */
	choose(b) {
		const g = night(b, false), m = b.w / 2, on = b.turn(900, 3);
		sum(3).forEach((i) => {
			const x = m + (i - 1) * 24;
			if (i === on) sum(5).forEach((k) => b.box(x - 5 - k, g - 20 + k * 4, 11 + k * 2, 4, 'rgba(255,226,140,.2)'));
			b.put(SERVER, x, g - (i === on ? 1 : 0));
		});
		b.put(WOMAN, m - 46, g);
		b.box(m - 42, g - 7, 4, 1, 'f');
	},
	install(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(3600);
		b.box(m - 20, g - 22, 40, 20, 's');
		b.box(m - 18, g - 20, 36, 16, 'i');
		b.box(m - 5, g - 2, 10, 2, 'S');
		b.box(m - 14, g - 8, 28, 2, 'd');
		b.box(m - 14, g - 8, Math.floor(Math.min(1, go * 1.25) * 28), 2, 'g');
		coin(b, m, g - 10);
		sum(3).forEach((i) => b.box(m - 34 - i * 6, g - 14 + ((b.turn(200, 6) + i * 2) % 6), 2, 2, 'b'));
		pip(b, m + 34, g);
	},
	/** A door in a wall opens, and only friends come through. */
	door(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(5000), open = go > 0.3 && go < 0.85;
		for (let y = 0; y < 16; y++) for (let x = -44; x < 44; x += 8) b.box(m + x + (y % 4 < 2 ? 0 : 3), g - 16 + y, 7, 1, y % 2 ? '#3B467F' : '#4A568F');
		b.box(m - 7, g - 16, 14, 16, 'N');
		b.box(m - 5, g - 14, 10, 14, open ? 'l' : 'n');
		if (open) b.box(m + 5, g - 14, 2, 14, 'n');
		else b.box(m + 2, g - 7, 1, 2, 'y');
		b.put(SCREEN, m + 60, g);
		const x = m - 62 + Math.min(1, go / 0.6) * 62;
		if (go < 0.6) b.put(b.turn(200, 2) ? PIP : PIP_STEP, x, g);
		else if (open) b.box(m - 4, g - 9, 8, 9, 'w');
	},
	/** The server makes its own key, and a card comes out. */
	make(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(4200);
		b.put(b.turn(200, 2) ? SERVER : inked(SERVER, 'gy', 'yg'), m, g);
		if (go > 0.2) b.put(KEY, m, g - 14 - (b.turn(500, 2) ? 1 : 0));
		if (go < 0.3) sum(6).forEach((i) => b.turn(140, 3, i * 140) || b.box(m - 9 + (some(i, 8) % 18), g - 14 - (some(i, 9) % 7), 1, 1, 'y'));
		const out = Math.max(0, Math.min(1, (go - 0.45) * 2.6));
		if (out) card(b, m + 8 + out * 22, g - 1);
		b.put(MAN, m + 50, g);
	},
	card(b) {
		const g = night(b, false), m = b.w / 2, go = Math.min(1, b.round(3000) * 1.4);
		b.put(SCREEN, m - 40, g);
		b.put(SCREEN, m + 40, g);
		card(b, m - 30 + go * 60, g - 6 - Math.sin(go * Math.PI) * 10);
	},
	letter(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(4200), x = m - 44 + Math.min(1, go * 1.3) * 80;
		b.put(SCREEN, m - 48, g);
		b.put(SERVER, m + 44, g);
		b.put(BIRD[b.turn(170, 2)], x, g - 13 + Math.sin(b.t / 400) * 2, true);
		b.put(LETTER, x + 1, g - 7 + Math.sin(b.t / 400) * 2);
	},
	/** Block after block goes into the new node. */
	follow(b) {
		const g = night(b, false), m = b.w / 2;
		sum(5).forEach((i) => {
			const x = m - 58 + ((i + b.round(1800)) / 5) * 92;
			b.put(CUBE, x, g - 2);
		});
		b.box(m + 26, g - 15, 24, 15, '#1A2354');
		b.put(b.turn(300, 2) ? SERVER : inked(SERVER, 'gy', 'yg'), m + 38, g);
		check(b, m + 48, g - 16, b.round(1800) < 0.5);
	},
	licence(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(3600);
		b.box(m - 9, g - 20, 18, 20, 'c');
		sum(4).forEach((i) => b.box(m - 6, g - 17 + i * 3, [12, 9, 11, 6][i], 1, 's'));
		const down = go < 0.4 ? go / 0.4 : 1;
		if (go > 0.4) b.put(HEART, m + 3, g - 1);
		if (go < 0.55) b.put(['.nn.', '.nn.', 'nnnn', 'RRRR'], m + 3, g - 14 + down * 12);
		[-40, -28, 28, 40].forEach((at, i) => {
			b.put(i % 2 ? WOMAN : MAN, m + at, g);
			if (go > 0.15 + i * 0.05) b.box(m + at + (at < 0 ? 3 : -4), g - 12, 1, 7, 'f');
		});
	},
	/** The first block of all falls into its place. */
	first(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(4000), y = Math.max(0, 0.3 - go) * 70;
		b.put(GOLD_CUBE, m, g - y);
		if (go > 0.3 && go < 0.45) for (const s of [-1, 1]) b.box(m + s * (9 + (go - 0.3) * 40), g - 2, 3, 1, 'S');
		if (go > 0.45) {
			b.box(m, g - 21, 1, 10, 'n');
			sum(4).forEach((i) => b.box(m + 1 + i * 2, g - 21 + (b.turn(220, 2, i * 220) ? 1 : 0), 2, 5, i % 2 ? 'w' : 'r'));
		}
		b.put(WOMAN, m - 24, g - (go > 0.45 && b.turn(200, 2) ? 2 : 0));
		pip(b, m + 24, g);
	},
	meet(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(160, 12);
		b.put(SCREEN, m - 34, g);
		b.put(SCREEN, m + 34, g);
		sum(16).forEach((i) => b.box(m - 24 + i * 3, g - 7, 2, 1, i <= n + 3 ? 'g' : 'S'));
		if (n > 8) b.put(HEART, m, g - 10);
	},
	/** The old key goes, and a new one takes its place. */
	swap(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(3600);
		b.put(SERVER, m, g);
		b.put(inked(KEY, 'y', 'S'), m - 12 - go * 40, g - 5);
		b.put(KEY, m + 52 - Math.min(1, go * 1.4) * 38, g - 5, true);
	},

	// one block, step by step
	propose(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(2600);
		b.put(['b...........b', 'b...........b', 'bB.........Bb', 'bB.........Bb', 'bB.........Bb', 'bBBBBBBBBBBBb', 'bbbbbbbbbbbbb'], m, g);
		sum(3).forEach((i) => {
			const one = Math.min(1, Math.max(0, go * 2 - i * 0.35));
			b.put(LETTER, m - 44 + one * 44, g - 1 - Math.sin(one * Math.PI) * 15 - (one === 1 ? i * 2 : 0));
		});
		tower(b, m + 34, g, true);
	},
	check(b) {
		const g = night(b, false), m = b.w / 2, x = m - 8 + b.turn(140, 9) * 2;
		b.put(CUBE, m, g - 2);
		b.box(x - 4, g - 13, 9, 1, 'y');
		b.box(x - 4, g - 5, 9, 1, 'y');
		b.box(x - 5, g - 12, 1, 7, 'y');
		b.box(x + 5, g - 12, 1, 7, 'y');
		b.box(x - 4, g - 12, 9, 7, 'rgba(165,200,255,.35)');
		sum(3).forEach((i) => b.box(x + 5 + i, g - 5 + i, 2, 2, 'n'));
		[-44, -28, 34, 50].forEach((at, i) => tower(b, m + at, g, b.turn(600, 5) > i, i));
	},
	sign(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(600, 6);
		b.put(CUBE, m, g - 2);
		[-52, -34, 34, 52].forEach((at, i) => {
			tower(b, m + at, g, true, i);
			if (n > i) {
				const near = m + (at < 0 ? -9 : 9) + (i % 3 ? 0 : at < 0 ? -4 : 4);
				b.box(near - 1, g - 9 + (i % 2) * 4, 3, 3, ['y', 'g', 'o', 'v'][i]);
			}
		});
	},
	stands(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(3000);
		sum(4).forEach((i) => (b.box(m - 58 + i * 20, g - 8, 12, 1, 's'), b.put(CUBE, m - 56 + i * 20, g - 2)));
		b.put(GOLD_CUBE, m + 24, g - 2 - Math.max(0, 0.3 - go) * 50);
		if (go > 0.3) check(b, m + 38, g - 10, true);
	},
	/** One tower sleeps, and the others keep the light. */
	sleeps(b) {
		const g = night(b, false), m = b.w / 2;
		[-45, -15, 15, 45].forEach((at, i) => tower(b, m + at, g, i !== 2, i));
		sum(3).forEach((i) => {
			const up = b.round(2700, i * 900);
			zed(b, m + 19 + up * 6, g - 18 - up * 7);
		});
	},
	paid(b) {
		const g = night(b, false), m = b.w / 2;
		tower(b, m - 34, g, true);
		sum(3).forEach((i) => {
			const go = b.round(2400, i * 800);
			coin(b, m - 28 + go * 48, g - 3 - Math.sin(go * Math.PI) * 14, i * 90);
		});
		b.put(WOMAN, m + 26, g - (b.turn(400, 4) === 0 ? 1 : 0));
	},
	book(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(1800);
		b.box(m - 18, g - 13, 36, 12, 'R');
		b.box(m - 16, g - 15, 15, 13, 'c');
		b.box(m + 1, g - 15, 15, 13, 'c');
		sum(4).forEach((i) => (b.box(m - 14, g - 13 + i * 3, 9 + (i % 2) * 2, 1, 's'), b.box(m + 3, g - 13 + i * 3, 11 - (i % 2) * 3, 1, 's')));
		if (go < 0.5) b.box(m + 14 - go * 60, g - 17, 2, 15, 'w');
		pip(b, m - 34, g);
	},
	exam(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(700, 6);
		b.box(m - 14, g - 21, 28, 21, 'c');
		sum(4).forEach((i) => {
			b.box(m - 11, g - 19 + i * 5, 3, 3, n > i ? 'G' : 's');
			b.box(m - 5, g - 18 + i * 5, 14 - (i % 2) * 4, 1, 'S');
		});
		pip(b, m + 30, g);
		b.put(MAN, m - 30, g);
	},

	// the way of a hidden walk
	walk(b) {
		const g = night(b, false), x = b.w / 2 - 14 + b.round(4000) * 28;
		b.put(b.turn(200, 2) ? PIP : PIP_STEP, x, g);
		b.put(LAMP, x + 9, g - 5);
		mist(b, g, x + 4);
	},
	helper(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(2800);
		b.put(b.turn(240, 2) ? SERVER : inked(SERVER, 'gy', 'yg'), m, g);
		if (go < 0.5) sum(3).forEach((i) => b.box(m - 26 + go * 40 - i * 4, g - 5 + (i % 2), 2, 2, 'w'));
		else b.put(SEAL, m + 8 + (go - 0.5) * 34, g - 3);
	},
	proven(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(500, 5);
		b.put(SEAL, m, g - 13);
		[-20, 0, 20].forEach((at, i) => {
			tower(b, m + at, g + 10, false);
			b.box(m + at - 5, g, 11, 6, 'c');
			check(b, m + at - 2, g - 6, n > i);
		});
	},
	kept(b) {
		const g = night(b, false), m = b.w / 2;
		b.put(CUBE, m - 15, g - 2);
		b.put(GOLD_CUBE, m + 1, g - 2);
		b.put(SEAL, m + 1, g - 3 - (b.turn(500, 2) ? 1 : 0));
		mist(b, g, m - 6, 20);
	},

	// what one can give, and the first start
	idea(b) {
		const g = night(b, false), m = b.w / 2, on = b.turn(700, 3) > 0;
		b.put(WOMAN, m - 12, g);
		b.put(on ? ['.yyyy.', 'yllllY', 'yllllY', 'yllllY', '.yllY.', '..ss..', '..SS..'] : ['.ssss.', 'sddddS', 'sddddS', 'sddddS', '.sddS.', '..ss..', '..SS..'], m + 8, g - 9);
		if (on) for (const [x, y] of [[-6, 3], [6, 3], [0, -4], [-5, -2], [5, -2]]) b.box(m + 7 + x, g - 13 + y, 2, 1, 'y');
	},
	time(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(4000), top = Math.round((1 - go) * 6);
		b.box(m - 7, g - 20, 14, 2, 'n');
		b.box(m - 7, g - 2, 14, 2, 'n');
		sum(16).forEach((i) => {
			const half = Math.max(1, Math.round(Math.abs(i - 7.5) * 0.75));
			b.box(m - half, g - 18 + i, half * 2, 1, i < 8 ? (i >= 7 - top ? 'y' : '#33406B') : i >= 9 + top ? 'y' : '#33406B');
		});
		b.box(m, g - 11, 1, 8, 'y');
		pip(b, m + 24, g);
	},
	/** The words of a wallet go onto paper. */
	paper(b) {
		const g = night(b, false), m = b.w / 2, n = Math.floor(b.round(5200) * 14);
		b.box(m - 15, g - 21, 30, 21, 'c');
		sum(12).forEach((i) => i < n && b.box(m - 12 + (i % 3) * 9, g - 18 + Math.floor(i / 3) * 5, 6, 1, 'B'));
		const at = Math.min(11, n);
		sum(6).forEach((i) => b.box(m - 7 + (at % 3) * 9 + i, g - 19 + Math.floor(at / 3) * 5 - i + b.turn(120, 2), 2, 1, i < 2 ? 'k' : 'w'));
		b.put(KEY, m + 30, g - 4);
	},
	hello(b) {
		const g = night(b, false), m = b.w / 2;
		b.put(b.turn(1500, 2) ? PIP : PIP_WINK, m, g - (b.turn(300, 4) === 0 ? 3 : 0));
		coin(b, m - 24, g - 6 - b.turn(400, 2));
		b.put(HEART, m + 24, g - 6 - b.turn(400, 2, 400));
		sum(6).forEach((i) => b.turn(260, 5, i * 610) === 0 && b.put(['.y.', 'yly', '.y.'], m - 50 + i * 20, 9 + (i % 2) * 5));
	},
	roads(b) {
		const g = night(b, false), m = b.w / 2, on = b.turn(1000, 3);
		b.box(m, g - 21, 2, 21, 'n');
		sum(3).forEach((i) => {
			const left = i % 2 === 1;
			b.box(m + (left ? -17 : 2), g - 20 + i * 5, 17, 4, i === on ? 'y' : 'Y');
			b.box(m + (left ? -19 : 19), g - 19 + i * 5, 2, 2, i === on ? 'y' : 'Y');
		});
		pip(b, m + 32, g);
	},
	pay(b) {
		const g = night(b, false), m = b.w / 2, go = Math.min(1, b.round(2400) * 1.3);
		b.put(WOMAN, m - 28, g);
		b.put(MAN, m + 28, g - (go === 1 && b.turn(150, 2) ? 1 : 0));
		coin(b, m - 22 + go * 44, g - 4 - Math.sin(go * Math.PI) * 14);
	},
	/** A board gets wider, and what lives on it goes on. */
	grows(b) {
		const g = night(b, false), m = b.w / 2, n = 2 + b.turn(700, 5) * 2;
		b.box(m - n - 2, g - n * 2 - 3, n * 2 + 4, n * 2 + 3, 'n');
		b.box(m - n, g - n * 2 - 1, n * 2, n * 2, 'i');
		sum(n * n).forEach((i) => some(i, 11 + n) % 3 === 0 && b.box(m - n + (i % n) * 2, g - n * 2 - 1 + Math.floor(i / n) * 2, 2, 2, ['y', 'g', 'v'][i % 3]));
	},
	phone(b) {
		const g = night(b, false), m = b.w / 2;
		b.put(SERVER, m - 26, g);
		sum(3).forEach((i) => b.turn(260, 4) > i && b.box(m - 14 + i * 5, g - 9 - i, 2, 5 + i * 2, 'g'));
		b.box(m + 8, g - 21, 13, 21, 's');
		b.box(m + 10, g - 19, 9, 15, 'i');
		b.put(b.turn(500, 2) ? HEART : HEART.slice(1), m + 15, g - 8);
		b.box(m + 13, g - 3, 3, 1, 'S');
	},
	copies(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(2400);
		b.put(SERVER, m - 24, g);
		b.put(CHEST, m + 22, g);
		if (go < 0.75) b.put(CUBE.slice(3), m - 18 + (go / 0.75) * 40, g - 8 - Math.sin((go / 0.75) * Math.PI) * 8);
	},
	/** Nothing burns, and somebody is asleep. */
	dark(b) {
		const g = night(b), m = b.w / 2;
		tower(b, m, g, false);
		sum(3).forEach((i) => {
			const up = b.round(2700, i * 900);
			zed(b, m + 5 + up * 6, g - 17 - up * 6);
		});
		b.put(PIP_WINK, m - 18, g);
	},
	/** The way of a proposal, a grant, a jury or an election: a stone for each stage, and somebody walks to the one of now. */
	road(b, at, of = 5) {
		const g = night(b, false), m = b.w / 2, n = Math.max(2, of), gap = Math.min(30, (Math.min(b.w, 200) - 30) / (n - 1));
		const here = (i: number) => m + (i - (n - 1) / 2) * gap, now = Math.min(at, n - 1);
		b.box(here(0), g - 2, here(n - 1) - here(0), 1, '#4A568F');
		b.box(here(0), g - 2, here(now) - here(0), 1, 'g');
		sum(n).forEach((i) => {
			const x = here(i), ink = i < now ? 'G' : i === now ? 'y' : 'S';
			b.box(x - 5, g - 3, 10, 3, ink);
			b.box(x - 4, g - 4, 8, 1, i < now ? 'g' : i === now ? 'l' : 's');
			if (i < now) check(b, x, g - 7, true);
		});
		b.box(here(n - 1) + 6, g - 20, 1, 20, 'n');
		b.box(here(n - 1) + 7, g - 20 + b.turn(300, 2), 7, 4, 'r');
		const go = Math.min(1, b.t / 1400), x = here(Math.max(0, now - 1)) + (now ? go * gap : 0);
		b.put(WOMAN, x, g - 4 - (go < 1 && now ? b.turn(160, 2) : b.turn(700, 5) === 0 ? 1 : 0));
	},
	/** A key turns, and the chest opens. */
	unlock(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(3800), open = go > 0.5;
		b.put(CHEST, m, g);
		if (open) {
			b.box(m - 9, g - CHEST.length - 5, 18, 5, 'n');
			b.box(m - 7, g - CHEST.length - 1, 14, 2, 'l');
			sum(3).forEach((i) => coin(b, m - 10 + i * 10, g - CHEST.length - 6 - b.turn(260, 3, i * 260), i * 130));
		} else b.put(KEY, m + 34 - Math.min(1, go * 2.6) * 20, g - 3);
		pip(b, m - 34, g);
	},
	/** It comes back: nothing was done. */
	nope(b) {
		const g = night(b, false), m = b.w / 2, go = Math.min(1, b.round(3600) * 1.5);
		b.put(SCREEN, m - 36, g);
		b.put(LETTER, go < 0.5 ? m - 26 + go * 90 : m + 19 - (go - 0.5) * 60, g - 2 - Math.abs(Math.sin(go * Math.PI * 2)) * 12);
		b.box(m + 24, g - 18, 3, 18, 'S');
		sum(3).forEach((i) => b.box(m + 28, g - 17 + i * 6, 16, 4, i % 2 ? 'w' : 'r'));
		b.put(b.turn(900, 3) ? PIP : PIP_WINK, m - 58, g);
	},
	/** Coins pile up at the foot of a lighthouse, and it shines. */
	lay(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(500, 9);
		tower(b, m + 14, g, n > 4);
		sum(Math.min(n, 6)).forEach((i) => b.box(m - 8 - (i % 2), g - 2 - i * 2, 9, 2, i % 2 ? 'Y' : 'y'));
		if (n < 6) {
			const go = b.round(500);
			coin(b, m - 34 + go * 30, g - 4 - n * 2 - Math.sin(go * Math.PI) * 9);
		}
		b.put(WOMAN, m - 40, g);
	},
	/** From one lighthouse to the next. */
	moves(b) {
		const g = night(b, false), m = b.w / 2, go = Math.min(1, b.round(3600) * 1.5);
		tower(b, m - 34, g, go < 0.5);
		tower(b, m + 34, g, go >= 0.5, 2);
		sum(3).forEach((i) => {
			const one = Math.max(0, Math.min(1, go * 1.6 - i * 0.2));
			coin(b, m - 24 + one * 48, g - 1 - Math.sin(one * Math.PI) * 14, i * 130);
		});
	},
	/** The world that lives longest wins a wreath. */
	wreath(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(260, 12);
		b.box(m - 9, g - 21, 18, 18, 'i');
		sum(36).forEach((i) => some(i, 40 + n) % 3 === 0 && b.box(m - 9 + (i % 6) * 3, g - 21 + Math.floor(i / 6) * 3, 2, 2, ['y', 'g', 'v'][i % 3]));
		sum(18).forEach((i) => {
			const a = (i / 18) * Math.PI * 2 - 1.57;
			if (Math.abs(i - 0) > 0.5) b.box(m + Math.cos(a) * 15 - 1, g - 12 + Math.sin(a) * 12 - 1, 3, 2, i % 3 ? 't' : 'T');
		});
		b.box(m - 3, g - 1, 6, 2, 'r');
		b.put(MAN, m - 34, g - (b.turn(300, 4) === 0 ? 2 : 0));
		b.put(WOMAN, m + 34, g - (b.turn(300, 4, 600) === 0 ? 2 : 0));
	},
	/** Square after square, a heart comes together. */
	mosaic(b) {
		const g = night(b, false), m = b.w / 2, rows = HEART, all = rows.length * 7, n = Math.min(all, Math.floor(b.round(6000) * 1.3 * all));
		b.box(m - 12, g - 22, 25, 22, 'n');
		b.box(m - 11, g - 21, 23, 20, 'c');
		sum(n).forEach((i) => {
			const [x, y] = [i % 7, Math.floor(i / 7)], ink = rows[y][x];
			b.box(m - 10 + x * 3, g - 20 + y * 3, 3, 3, ink === '.' ? (x + y) % 2 ? 'b' : 'B' : ink);
		});
		b.put(WOMAN, m - 28, g);
		if (n < all) b.box(m - 24, g - 7, 5, 1, 'f');
		else b.put(STAR, m + 28, g - 6 - b.turn(400, 2));
	},
	/** A medal for whoever did something for everybody. */
	medal(b) {
		const g = night(b, false), m = b.w / 2, swing = Math.round(Math.sin(b.t / 500) * 2);
		b.box(m - 5, g - 24, 4, 9, 'r');
		b.box(m + 1, g - 24, 4, 9, 'B');
		b.box(m - 1, g - 24, 2, 8, 'w');
		b.put(['..yyyyy..', '.yllyyyY.', 'yllyyyyyY', 'ylyyryyyY', 'yyyrrryyY', 'yyyyryyyY', 'yyyyyyyYY', '.yyyyyYY.', '..YYYYY..'], m + swing, g - 6);
		sum(4).forEach((i) => b.turn(280, 6, i * 700) === 0 && b.put(['.y.', 'yly', '.y.'], m - 21 + i * 14, g - 12 + (i % 2) * 7));
		[-46, -34, 34, 46].forEach((at, i) => b.put(i % 2 ? WOMAN : MAN, m + at, g - (b.turn(260, 6, i * 260) === 0 ? 2 : 0)));
	},
	/** Closed ballots, one from each, go into the box. */
	ballot(b) {
		const g = night(b, false), m = b.w / 2, who = b.turn(1300, 4), go = b.round(1300);
		const from = [-44, 44, -30, 30];
		from.forEach((at, i) => b.put(i % 2 ? WOMAN : MAN, m + at, g));
		b.box(m - 10, g - 13, 20, 13, 'B');
		b.box(m - 11, g - 14, 22, 2, 'b');
		b.box(m - 5, g - 14, 10, 1, 'k');
		b.put(HEART, m, g - 3);
		if (go < 0.8) {
			const one = go / 0.8;
			b.put(LETTER, m + from[who] * (1 - one), g - 8 - one * 7 - Math.sin(one * Math.PI) * 6);
		}
	},
	/** The brake: what lives stands still, and votes and payments go on. */
	brake(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(5200), off = go > 0.4, n = off ? 8 : b.turn(260, 8);
		b.box(m - 38, g - 20, 22, 20, 'n');
		b.box(m - 36, g - 18, 18, 15, 'i');
		sum(30).forEach((i) => some(i, 60 + n) % 3 === 0 && b.box(m - 36 + (i % 6) * 3, g - 18 + Math.floor(i / 6) * 3, 2, 2, off ? 'S' : ['g', 'y', 'v'][i % 3]));
		b.box(m - 4, g - 3, 14, 3, 'S');
		if (off) { sum(8).forEach((i) => b.box(m + 3 + i, g - 4 - i, 2, 2, 's')); b.box(m + 11, g - 14, 4, 4, 'r'); }
		else { sum(8).forEach((i) => b.box(m + 1 - i, g - 4 - i, 2, 2, 's')); b.box(m - 9, g - 14, 4, 4, 'r'); }
		b.put(WOMAN, m + 22, g);
		coin(b, m + 34 + b.round(1300) * 20, g - 5);
		b.put(MAN, m + 60, g);
	},
	/** Who finds new ground first? */
	race(b) {
		const g = night(b, false), m = b.w / 2, hit = b.turn(300, 2), found = b.round(4200) > 0.7;
		[-40, 0, 40].forEach((at, i) => {
			const won = found && i === 1;
			b.box(m + at + 4, g - 4, 13, 4, won ? 't' : 'S');
			b.box(m + at + 6, g - 6, 9, 2, won ? 'g' : 's');
			b.put([MAN, WOMAN, MAN][i], m + at - 7, g - (won ? b.turn(150, 2) * 2 : 0));
			if (!found) b.put(PICK[(hit + i) % 2], m + at + 1, g - 6);
			if (won) b.put(STAR, m + at + 10, g - 8 - b.turn(300, 2));
			else if (!found && (hit + i) % 2) b.box(m + at + 7 + (some(i, b.turn(300, 9)) % 7), g - 9, 1, 1, 'y');
		});
	},
	/** A false answer turns red under the glass. */
	falsely(b) {
		const g = night(b, false), m = b.w / 2, n = b.turn(900, 4);
		sum(4).forEach((i) => {
			const x = m - 36 + i * 24, bad = i === 2 && n >= 2;
			b.put(bad ? inked(CUBE, 'bB', 'rR') : i === 2 || n < i ? CUBE : GREEN_CUBE, x, g - (bad ? b.turn(120, 2) : 0));
			if (n === i) {
				b.box(x - 5, g - 14, 11, 1, 'y');
				b.box(x - 5, g - 3, 11, 1, 'y');
				b.box(x - 6, g - 13, 1, 10, 'y');
				b.box(x + 6, g - 13, 1, 10, 'y');
			}
		});
		b.put(MAN, m - 58, g);
	},
	/** A small world is planted and grows into a tree. */
	planted(b) {
		const g = night(b, false), m = b.w / 2, go = Math.min(1, b.round(5000) * 1.4), high = Math.round(go * TREE.length);
		sum(3).forEach((i) => b.put(TREE, m + 34 + i * 13, g));
		b.box(m - 7, g - 1, 15, 2, 'N');
		if (high > 2) b.put(TREE.slice(0, high - 2).concat(TREE.slice(-2)), m, g);
		else b.box(m - 1, g - 3, 3, 3, 'g');
		b.put(WOMAN, m - 20, g);
		if (go < 1) sum(4).forEach((i) => b.box(m - 13 + i * 3, g - 9 + ((b.turn(110, 8) + i * 2) % 8), 1, 1, 'b'));
		b.box(m - 16, g - 9, 4, 3, 's');
	},
	/** Something old looks out of the ground. */
	fossil(b) {
		const g = night(b, false), m = b.w / 2, go = b.round(5200), up = Math.round(Math.min(1, go * 1.5) * 9);
		const BONES: Sprite = ['....cc.....', '...cckc....', '...cccccc..', '....cc.....', 'cc.cccccc..', '.cccwcwcwc.', '..c.c.c.cc.', '...c...c..c', '..cc..cc...'];
		b.box(m + 1, g - 3, 26, 3, 'N');
		b.box(m + 4, g - 5, 20, 2, 'n');
		if (up) b.put(BONES.slice(0, up), m + 14, g - 4);
		b.put(MAN, m - 14, g);
		b.put(PICK[b.turn(260, 2)], m - 4, g - 5);
		if (b.turn(260, 2)) sum(3).forEach((i) => b.box(m + 1 + i * 3, g - 8 - (some(i, b.turn(260, 9)) % 5), 1, 1, 'n'));
	},
	/** A cup for each first time. */
	cup(b) {
		const g = night(b, false), m = b.w / 2;
		const CUP: Sprite = ['yyyyyyyyy', 'y.ylyyY.y', 'y.ylyyY.y', '.yylyyYy.', '...yyY...', '....Y....', '..yyyyY..'];
		sum(3).forEach((i) => {
			const x = m + (i - 1) * 24, high = [5, 9, 3][i];
			b.box(x - 9, g - high, 18, high, 'S');
			b.box(x - 9, g - high, 18, 1, 's');
			b.put(CUP, x, g - high);
			if (b.turn(320, 7, i * 640) === 0) b.put(['.w.', 'wlw', '.w.'], x + 3, g - high - 5);
		});
		pip(b, m + 48, g);
	},
	/** Three rooms, each with its own kind of transactions. */
	rooms(b) {
		const g = night(b, false), m = b.w / 2;
		b.box(m - 34, g - 21, 69, 21, 'B');
		sum(3).forEach((i) => {
			const x = m - 32 + i * 22;
			b.box(x, g - 19, 21, 17, 'i');
			const n = 1 + ((b.turn(420, 60) + i * 2) % 6);
			sum(n).forEach((k) => b.box(x + 2 + (k % 3) * 6, g - 7 - Math.floor(k / 3) * 6, 5, 4, ['y', 'b', 'g'][i]));
		});
	}
} satisfies Record<string, Draw>;
const SEAL: Sprite = ['.vvvvv.', 'vvwwwvv', 'vwvvvwv', 'vwvvvwv', 'vvwwwvv', '.vvvvv.', '.v...v.'];
const card = (b: Brush, x: number, y: number) => b.put(['yyyyyyyyyyy', 'ywwwwwwwwwy', 'ywbbwsssswy', 'ywbbwwwwwwy', 'ywwwwssswwy', 'yyyyyyyyyyy'], x, y);
const check = (b: Brush, x: number, y: number, on: boolean) => on && sum(8).forEach((i) => b.box(x + i, y + (i < 3 ? i : 5 - i), 2, 2, 'g'));
const zed = (b: Brush, x: number, y: number) => b.put(['www', '.w.', 'www'], x, y);
/** Fog, with a hole where the light is. */
function mist(b: Brush, g: number, x: number, hole = 15) {
	for (let y = 3; y < g; y += 3) for (let fx = -6; fx < b.w; fx += 6) {
		const drift = Math.sin(fx / 19 + b.t / 1600 + (some(y, 7) % 7)) + 0.5 * Math.sin(fx / 7 - b.t / 2300 + y);
		if (drift > -0.2 && Math.hypot(fx + 3 - x, (y - g + 8) * 1.4) > hole) b.box(fx + Math.round(drift * 2), y, 6, 2, y % 2 ? '#8D83B8' : '#6E659C');
	}
}

export const SCENES = {
	/** Four kinds of work side by side. */
	work(b) {
		const g = night(b), m = b.w / 2, k = Math.min(34, b.w / 4.4);
		village(b, g, k * 4 + 16);
		tower(b, m - k * 1.5, g, true);
		mine(b, m - k * 0.5, g);
		pip(b, m + k * 0.5, g);
		b.put(LAMP, m + k * 1.5, g - 7 - b.turn(500, 2));
		b.box(m + k * 1.5 - 1, g - 7, 2, 7, 'n');
	},
	mining(b) {
		const g = night(b, false), m = b.w / 2;
		// a mountain with ore in it
		for (let y = 0; y < 27; y++) b.box(m + 14 - y * 0.8 + (y % 3), g - 27 + y, 14 + y * 1.8, 1, y % 5 === 4 ? '#3A3466' : '#4A4280');
		sum(10).forEach((i) => b.box(m + 6 + (some(i, 3) % 34), g - 3 - (some(i, 4) % 15), 2, 2, b.turn(400, 5, i * 700) ? ['y', 'g', 'o'][i % 3] : 'w'));
		village(b, g, 120);
		mine(b, m - 16, g);
		// what is found flies out as a new board
		const up = b.round(2600);
		b.put(up < 0.5 ? CUBE : GOLD_CUBE, m - 40, g - 3 - Math.abs(Math.sin(up * Math.PI)) * 6);
	},
	bots(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 96);
		pip(b, m - 26, g);
		b.put(b.turn(1300, 3) ? BEEP : BEEP_LOOK, m + 26, g - b.turn(600, 2));
		// a small board between them, on which both draw in turn
		b.box(m - 13, g - 24, 27, 22, 'n');
		b.box(m - 11, g - 22, 23, 18, 'i');
		const n = b.turn(260, 26);
		sum(20).forEach((i) => i < n && b.box(m - 9 + (some(i, 5) % 10) * 2, g - 21 + (some(i, 6) % 8) * 2, 2, 2, i % 2 ? 'v' : 'y'));
		b.box(m - 1, g - 3, 3, 3, 'n');
	},
	proofs(b) {
		const g = night(b), m = b.w / 2;
		const x = m - 34 + b.round(9000) * 68;
		sum(7).forEach((i) => b.put(TREE, m - 66 + i * 22, g));
		b.put(b.turn(200, 2) ? PIP : PIP_STEP, x, g);
		b.put(LAMP, x + 9, g - 5);
		// Fog lies over everything but the light, and a check mark comes out of it.
		mist(b, g, x + 4, 17);
		const up = b.round(3000);
		check(b, x, 8, up > 0.35);
	},
	stake(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 128);
		// coins grow on small trees, one a little later than the other
		[-42, -14, 14, 42].forEach((at, i) => {
			const age = Math.min(1, b.round(8000, i * 1500) * 1.5), x = m + at, high = Math.round(4 + age * 13);
			b.box(x - 4, g - 2, 9, 2, 'n');
			b.box(x, g - 2 - high, 1, high, 't');
			for (let k = 4; k < high; k += 4) b.box(x + (k % 8 ? 1 : -3), g - 2 - k, 3, 1, 'g');
			if (age > 0.55) coin(b, x, g - high - 1, i * 90);
		});
		b.put(WOMAN, m - 28, g - b.turn(600, 2));
		b.put(MAN, m + 28, g);
	},
	assembly(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 118);
		b.box(m - 9, g - 9, 18, 9, 'n');
		b.box(m - 11, g - 10, 22, 2, 'N');
		b.box(m - 3, g - 10, 6, 1, 'k');
		// a paper goes into the box, and then people put up their hands
		const up = b.round(2600);
		if (up < 0.6) {
			const y = g - 26 + (up / 0.6) * 17;
			PAPER.forEach((row, j) => y + j < g - 10 && b.put([row], m, y + j + 1));
		}
		[-50, -38, -26, 26, 38, 50].forEach((at, i) => {
			const hand = b.turn(700, 5, i * 900) === 0;
			b.put(i % 2 ? MAN : WOMAN, m + at, g);
			if (hand) b.box(m + at + (at < 0 ? 3 : -4), g - 12, 1, 7, 'f');
		});
	},
	juries(b) {
		const g = night(b), m = b.w / 2, tip = Math.round(Math.sin(b.t / 900) * 3);
		village(b, g, 104);
		b.box(m, g - 24, 1, 22, 'y');
		b.box(m - 5, g - 2, 11, 2, 'Y');
		for (let i = -15; i <= 15; i++) b.box(m + i, g - 23 + Math.round((i / 15) * tip), 1, 1, 'y');
		for (const s of [-1, 1]) {
			const y = g - 22 + s * tip;
			b.box(m + s * 15, y, 1, 7, 's');
			b.box(m + s * 15 - 5, y + 7, 11, 2, 'Y');
			b.put(s < 0 ? HEART : ['.ss.', 'sSSs', 'sSSs'], m + s * 15, y + 7);
		}
		[-42, -31, 31, 42].forEach((at, i) => b.put(i % 2 ? WOMAN : MAN, m + at, g - (b.turn(800, 4) === i ? 1 : 0)));
	},
	senate(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 116);
		// three rows of seats in a half circle, nine in each
		sum(27).forEach((i) => {
			const row = Math.floor(i / 9), a = Math.PI * (0.06 + 0.11 * (i % 9)), r = 15 + row * 8;
			const x = m - Math.cos(a) * r * 1.5, y = g - 3 - Math.sin(a) * r * 0.75;
			b.box(x - 1, y, 3, 3, b.turn(300, 27) === (i * 10) % 27 ? 'l' : ['r', 'y', 'b'][row]);
			b.box(x, y - 1, 1, 1, 'f');
		});
		b.put(PAPER, m, g - b.turn(700, 2));
	},
	common(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 90);
		// a rope with lanterns, and people who dance under it
		sum(9).forEach((i) => {
			const x = m - 48 + i * 12, y = 5 + Math.round(Math.sin((i / 8) * Math.PI) * 4);
			b.box(x, y, 12, 1, 'S');
			b.put(b.turn(380, 3, i * 380) ? LAMP : LAMP_OUT, x + 4, y + 7);
		});
		sum(4).forEach((i) => b.put(i % 2 ? MAN : WOMAN, m - 27 + i * 18 + [0, 2, 0, -2][b.turn(260, 4)], g - (b.turn(260, 2, i * 260) ? 2 : 0), b.turn(1040, 2) === 1));
	},
	chain(b) {
		const g = night(b);
		// the blocks go by, and the newest is still gold
		const go = b.round(3200), space = 22, n = Math.ceil(b.w / space) + 1;
		sum(n).forEach((i) => {
			const x = b.w - 24 - i * space - Math.max(0, go * 1.6 - 0.6) * space;
			const drop = i ? 0 : Math.max(0, 0.45 - go) * 60;
			b.box(x - 17, g - 9, 12, 1, 's');
			b.box(x - 17, g - 7, 12, 1, 'S');
			b.put(i ? CUBE : GOLD_CUBE, x, g - 2 - drop);
		});
	},
	towers(b) {
		const g = night(b), n = Math.max(3, Math.floor(b.w / 52));
		sum(n).forEach((i) => tower(b, ((i + 0.5) * b.w) / n, g, b.turn(4000, n + 2) !== i, i * 1.3));
		// a word goes from tower to tower
		const at = b.round(n * 700) * (n - 1), i = Math.floor(at);
		b.box(((i + 0.5 + at - i) * b.w) / n, 7 - Math.sin((at - i) * Math.PI) * 4, 2, 2, 'g');
	},
	invite(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 60);
		const x = m - b.w * 0.42 + b.round(9000) * b.w * 0.84, y = 17 + Math.sin(b.t / 700) * 3;
		b.put(BIRD[b.turn(170, 2)], x, y, true);
		b.put(LETTER, x + 1, y + 6);
		pip(b, m, g);
	},
	nodes(b) {
		const g = night(b), m = b.w / 2, k = Math.min(52, b.w / 3);
		village(b, g, k * 2 + 26);
		b.put(SCREEN, m - k, g);
		b.put(b.turn(300, 2) ? SERVER : inked(SERVER, 'gy', 'yg'), m, g);
		b.put(COTTAGE, m + k, g);
		for (const s of [-1, 1]) for (let i = 9; i < k - 9; i += 3) {
			const on = b.turn(110, 9) === Math.floor(i / 3) % 9;
			b.box(m + s * (s < 0 ? k - i : i), g - 6, 2, on ? 2 : 1, on ? 'g' : 'S');
		}
		b.put(['.yyy.', 'yy.yy', 'y...y', 'yyyyy', 'yyNyy', 'yyyyy'], m, g - 16 - b.turn(600, 2));
	},
	donate(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 80);
		b.put(CHEST, m, g);
		sum(3).forEach((i) => {
			const go = b.round(2700, i * 900);
			if (go < 0.8) coin(b, m - 30 + (go / 0.8) * 30, g - 8 - Math.sin((go / 0.8) * Math.PI * 0.86) * 17, i * 60);
		});
		b.put(WOMAN, m - 32, g);
		b.put(HEART, m + 22, g - 10 - b.round(2700) * 12);
	},
	history(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 90);
		// a long letter that writes itself
		b.box(m - 30, 5, 60, g - 7, 'c');
		b.box(m - 32, 4, 64, 3, 'n');
		b.box(m - 32, g - 3, 64, 3, 'n');
		const n = b.round(6000) * 130;
		sum(5).forEach((i) => b.box(m - 24, 10 + i * 4, Math.max(0, Math.min([44, 34, 47, 28, 40][i], n - i * 24)), 1, i % 2 ? 'r' : 'B'));
		const row = Math.min(4, Math.floor(n / 24)), x = m - 24 + Math.min([44, 34, 47, 28, 40][row], n - row * 24);
		sum(6).forEach((i) => b.box(x + i, 9 + row * 4 - i, 2, 1, i < 2 ? 'k' : 'w'));
	},
	prices(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 110);
		sum(7).forEach((i) => {
			const high = 1 + Math.round(2 + 1.6 * Math.sin(b.t / 1100 + i * 1.1));
			sum(high).forEach((k) => (b.box(m - 48 + i * 15, g - 2 - k * 3, 8, 2, 'y'), b.box(m - 48 + i * 15, g - 1 - k * 3, 8, 1, 'Y')));
			coin(b, m - 44 + i * 15, g - high * 3 - 2, i * 130);
		});
	},
	keys(b) {
		const g = night(b), m = b.w / 2, go = b.round(4200);
		village(b, g, 70);
		const open = go > 0.45 && go < 0.9;
		b.box(m - 1, g - (open ? 24 : 20), 2, 2, 's');
		b.box(m - 6, g - (open ? 23 : 19), 13, 2, 's');
		b.box(m - 7, g - (open ? 22 : 18), 2, open ? 7 : 5, 's');
		b.box(m + 6, g - (open ? 22 : 18), 2, open ? 4 : 5, 's');
		b.box(m - 10, g - 14, 21, 14, 'y');
		b.box(m - 10, g - 2, 21, 2, 'Y');
		b.box(m - 1, g - 10, 3, 6, open ? 'g' : 'N');
		b.put(KEY, m + 32 - Math.min(1, go / 0.4) * 14, g - 5, true);
	},
	health(b) {
		const g = night(b), m = b.w / 2, beat = b.turn(220, 5);
		village(b, g, 128);
		const line = [0, 0, 0, 0, 0, -2, 0, 0, 4, -11, 6, 0, 0, -3, -3, 0, 0, 0, 0, 0], now = Math.floor(b.round(2600) * 90);
		sum(90).forEach((i) => {
			const y = line[i % 20], last = i ? line[(i - 1) % 20] : 0;
			b.box(m - 45 + i, g - 13 + Math.min(y, last), 1, Math.max(1, Math.abs(y - last)), i > now ? '#2A3566' : i > now - 14 ? 'w' : 'g');
		});
		b.put(beat < 2 ? HEART : HEART.slice(1), m - 56, g - 8 - (beat === 0 ? 1 : 0));
	},
	machines(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 108);
		[-36, -12, 12].forEach((at, i) => b.put(b.turn(260, 3, i * 260) ? SERVER : inked(SERVER, 'gy', 'yg'), m + at, g));
		// copies go into the chest
		b.put(CHEST, m + 40, g);
		const go = b.round(2200);
		if (go < 0.75) b.put(['bbbb', 'bwwb', 'bbbb'], m + 14 + (go / 0.75) * 26, g - 11 - Math.sin((go / 0.75) * Math.PI) * 11);
	},
	school(b) {
		const g = night(b), m = b.w / 2, step = b.turn(1100, 4);
		village(b, g, 96);
		b.box(m - 24, 5, 48, g - 10, 'n');
		b.box(m - 22, 7, 44, g - 14, '#1F4A38');
		sum(3).forEach((i) => i <= step - 1 && b.box(m - 17 + i * 13, 12, 9, 7, i === 2 ? 'g' : 'w'));
		sum(2).forEach((i) => i < step - 1 && b.box(m - 8 + i * 13, 15, 4, 1, 'y'));
		pip(b, m - 36, g);
		b.box(m - 29, g - 14 + b.turn(550, 2), 7, 1, 'n');
		[30, 41].forEach((at, i) => b.put(i ? MAN : WOMAN, m + at, g));
	},
	settings(b) {
		const g = night(b), m = b.w / 2, go = b.round(8000);
		// sun and moon take turns over the village
		const a = go * Math.PI * 2;
		if (Math.sin(a) > 0) b.box(0, 0, b.w, g, `rgba(96,150,224,${0.6 * Math.sin(a)})`);
		for (const [s, ink] of [[1, 'y'], [-1, 'w']] as const) {
			const y = 17 - Math.sin(a) * s * 12;
			if (y < g - 8) {
				b.box(m - Math.cos(a) * s * 40 - 3, y - 2, 7, 5, ink);
				b.box(m - Math.cos(a) * s * 40 - 2, y - 3, 5, 7, ink);
			}
		}
		village(b, g, 0);
	},
	quests(b) {
		const g = night(b), m = b.w / 2;
		village(b, g, 106);
		[[-24, 9, 's'], [0, 14, 'y'], [24, 6, 'o']].forEach(([at, high, ink]) => {
			b.box(m + Number(at) - 11, g - Number(high), 22, Number(high), 'S');
			b.box(m + Number(at) - 11, g - Number(high), 22, 1, String(ink));
		});
		pip(b, m, g - 14);
		b.put(WOMAN, m - 24, g - 9);
		b.put(MAN, m + 24, g - 6);
		sum(5).forEach((i) => b.turn(300, 6, i * 700) && b.put(STAR, m - 48 + i * 24, 8 + (i % 2) * 3 + b.turn(450, 2, i * 450)));
	},
	museum(b) {
		const g = night(b, false), m = b.w / 2;
		// pictures on a wall, and in each one something lives
		b.box(0, 0, b.w, g, '#1A2354');
		b.box(0, g - 3, b.w, 3, 'n');
		const n = Math.floor(b.w / 30);
		sum(n).forEach((i) => {
			const x = m + (i - (n - 1) / 2) * 30;
			b.box(x - 10, 5, 20, 18, 'Y');
			b.box(x - 8, 7, 16, 14, 'i');
			const ink = ['y', 'g', 'r', 'v', 'b'][i % 5], s = b.turn(360, 4, i * 500);
			// a glider, one generation after the other
			for (const [u, v] of [[[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]], [[0, 1], [2, 1], [1, 2], [2, 2], [1, 3]], [[2, 1], [0, 2], [2, 2], [1, 3], [2, 3]], [[1, 1], [2, 2], [3, 2], [1, 3], [2, 3]]][s])
				b.box(x - 5 + u * 3, 8 + v * 3, 2, 2, ink);
		});
		b.put(b.turn(200, 2) ? PIP : PIP_STEP, b.w * (0.1 + 0.8 * b.round(16000)), g);
	},
	/** A planet of whole squares turns, and a ship sails around it. */
	planet(b) {
		const g = night(b, false), m = b.w / 2, r = 15, cy = g - 16;
		const round = b.t / 260;
		const ship = (b.t / 9000) * Math.PI * 2, sx = m + Math.cos(ship) * 27, sy = cy + Math.sin(ship) * 5;
		if (Math.sin(ship) < 0) b.put(SHIP.slice(0, 6), sx, sy + 3, Math.sin(ship) > 0);
		for (let y = -r; y <= r; y++) {
			const half = Math.sqrt(r * r - y * y);
			for (let x = Math.ceil(-half); x <= half; x++) {
				// where on the turning ball this square lies
				const u = Math.asin(x / (half || 1)) * 10 + Math.floor(round), v = y;
				const high = Math.sin(u / 5) + Math.sin(u / 3 + v / 4) * 0.7 + Math.cos(v / 3.2) * 0.9;
				const far = x > half * 0.55;
				b.box(m + x, cy + y, 1, 1, Math.abs(y) > 12 ? (far ? 's' : 'w') : high > 0.75 ? (far ? 'T' : 't') : far ? '#1E4580' : 'B');
			}
		}
		if (Math.sin(ship) >= 0) b.put(SHIP.slice(0, 6), sx, sy + 3, true);
	},
	/** Gliders cross the field, and what stands there blinks. */
	cells(b) {
		const g = night(b, false), n = Math.floor(b.t / 270);
		const GLIDER = [[[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]], [[0, 1], [2, 1], [1, 2], [2, 2], [1, 3]], [[2, 1], [0, 2], [2, 2], [1, 3], [2, 3]], [[1, 1], [2, 2], [3, 2], [1, 3], [2, 3]]];
		b.box(0, 2, b.w, g - 3, '#0C1436');
		const cols = Math.ceil(b.w / 3);
		const cell = (x: number, y: number, ink: string) => b.box((((x % cols) + cols) % cols) * 3, 3 + (((y % 10) + 10) % 10) * 3, 2, 2, ink);
		sum(Math.ceil(b.w / 44)).forEach((i) => {
			const step = n + i * 11, away = Math.floor(step / 4);
			for (const [x, y] of GLIDER[step % 4]) cell(i * 14 + x + away, y + away + i * 3, ['y', 'g', 'v', 'r'][i % 4]);
			// a blinker that stands or lies
			sum(3).forEach((k) => (n % 2 ? cell(i * 14 + 8 + k, 5, 'b') : cell(i * 14 + 9, 4 + k, 'b')));
		});
		pip(b, b.w / 2, g);
	},
	/** The Game of Life makes a land: hills come up out of the water. */
	maker(b) {
		const g = night(b), m = b.w / 2, go = Math.min(1, b.round(7000) * 1.6), half = Math.min(52, b.w / 2 - 6);
		for (let x = -half; x < half; x += 2) {
			const shape = (Math.cos((x / half) * 1.6) * 9 + Math.sin(x / 5) * 3 + Math.sin(x / 11 + 1) * 5) * go;
			const y = Math.round(shape / 2) * 2;
			if (y > 0) {
				b.box(m + x, g - y - 4, 2, y + 4, '#5D4A6E');
				b.box(m + x, g - y - 4, 2, 2, y > 13 ? 'w' : 't');
			}
			if (go < 1 && some(x + 99, b.turn(200, 20)) % 9 === 0) b.box(m + x, g - y - 8 - (some(x + 99, 3) % 6), 2, 2, 'g');
		}
		for (let x = 0; x < b.w; x++) b.box(x, g - 4 + ((x + b.turn(400, 8)) % 8 < 4 ? 0 : 1), 1, 4, 'B');
		for (let x = b.turn(500, 14) - 14; x < b.w; x += 14) b.box(x, g - 2, 4, 1, 'b');
		if (go === 1) b.put(COTTAGE.slice(1), m, g - 13);
		b.put(SHIP, m - half - 14, g - 2 + b.turn(700, 2));
	},
	/** Over the land that stands behind the title of the start page. Only what moves. */
	sky(b) {
		sum(Math.floor(b.w / 9)).forEach((i) => b.turn(480, 6, i * 830) === 0 && b.box(some(i, 1) % b.w, some(i, 2) % 20, 1, 1, 'w'));
		const go = b.round(11000);
		if (go < 0.07) sum(7).forEach((i) => b.box(b.w * 0.8 - go * 700 + i * 2, 3 + go * 160 - i, 2, 1, i < 2 ? 'w' : '#7F8CC8'));
		b.put(BIRD[b.turn(200, 2)], b.w - b.round(26000) * (b.w + 30) + 12, 15 + Math.sin(b.t / 900) * 2);
	},

	...STEPS,

	// ---------- the wide ones ----------
	/** The way of a transaction. `at` is the step, 0 to 4. */
	journey(b, at) {
		const g = night(b), n = 5, x = (i: number) => ((i + 0.5) * b.w) / n;
		const go = Math.min(1, b.t / 1100);
		// 0 the wallet, 1 the waiting room, 2 the block, 3 the validators, 4 the chain
		b.put(SCREEN, x(0), g);
		b.put(WOMAN, x(0) - 13, g);
		b.box(x(1) - 12, g - 2, 24, 2, 'n');
		sum(3).forEach((i) => b.put(LETTER, x(1) - 7 + i * 6 + (i % 2), g - 2 - (i % 2) * 5));
		b.box(x(2) - 10, g - 18, 20, 18, at >= 2 ? 'B' : 'd');
		b.box(x(2) - 8, g - 16, 16, 14, 'i');
		// the three rooms of a block
		(['y', 'b', 'g'] as const).forEach((ink, i) => {
			const full = at > 2 ? 14 : at === 2 ? 4 + ((b.turn(170, 60) + i * 3) % 11) : 3;
			b.box(x(2) - 7 + i * 5, g - 2 - full, 4, full, at >= 2 ? ink : 'S');
		});
		sum(3).forEach((i) => tower(b, x(3) + (i - 1) * 14, g, at > 3 || (at === 3 && b.t > 400 + i * 500), i));
		sum(3).forEach((i) => b.put(CUBE, x(4) + 15 - i * 15, g - 2));
		if (at === 4) b.put(GOLD_CUBE, x(4) - 15, g - 2 - Math.max(0, 1 - go) * 30);
		// the letter itself hops from place to place
		if (at < 4) {
			const from = x(Math.max(0, at - 1)), y = g - 24 - Math.sin(go * Math.PI) * (at ? 12 : 3);
			b.put(LETTER, at ? from + (x(at) - from) * go : x(0), y - (go === 1 ? b.turn(400, 2) : 0));
		} else sum(6).forEach((i) => go === 1 && b.turn(240, 4, i * 300) && b.box(x(4) - 26 + ((i * 11) % 24), g - 26 + ((i * 7) % 11), 2, 2, i % 2 ? 'y' : 'g'));
		if (at === 3) sum(3).forEach((i) => b.t > 400 + i * 500 && sum(5).forEach((k) => b.box(x(3) + (i - 1) * 14 - 3 + k, g - 28 + (k < 2 ? k : 3 - k), 2, 2, 'g')));
	},
	/** Coins come in on the left and go out on the right. */
	treasury(b) {
		const g = night(b), m = b.w / 2;
		// a strong house with pillars, and the coin over its door
		b.box(m - 30, g - 4, 60, 4, 'c');
		b.box(m - 27, g - 24, 54, 20, '#CFC3AC');
		sum(5).forEach((i) => b.box(m - 24 + i * 11, g - 22, 5, 18, 'c'));
		b.box(m - 7, g - 17, 14, 13, 'N');
		sum(11).forEach((i) => b.box(m - 32 + i * 3, g - 25 - i, 64 - i * 6, 1, i % 3 ? 'n' : 'N'));
		coin(b, m, g - 26);
		b.put(CHEST.slice(3), m, g - 4);
		sum(5).forEach((i) => {
			const go = b.round(5000, i * 1000);
			coin(b, m - b.w / 2 - 4 + go * (b.w / 2 - 28), g - 1 - Math.abs(Math.sin(go * Math.PI * 4)) * 6, i * 70);
			if (i % 2 === 0) coin(b, m + 34 + go * (b.w / 2 - 28), g - 1 - Math.abs(Math.sin(go * Math.PI * 4)) * 6, i * 70);
		});
		[-0.36, -0.24, 0.24, 0.36].forEach((at, i) => b.put(i % 2 ? WOMAN : MAN, m + at * b.w, g - (b.turn(500, 4) === i ? 1 : 0)));
	},
	/** One land in all six ages: the ground stays, and the sea rises. */
	ages(b, at) {
		const last = 5, sea = b.h - 6 - Math.round((b.h * 0.62 * Math.min(last, at)) / last), swell = Math.round(Math.sin(b.t / 900));
		['#0B1030', '#141B46', '#212C64', '#2C3A7A'].forEach((ink, i) => b.box(0, (i * b.h) / 4, b.w, Math.ceil(b.h / 4), ink));
		sum(Math.floor(b.w / 8)).forEach((i) => b.turn(520, 7, i * 910) && b.box(some(i, 1) % b.w, some(i, 2) % 22, 1, 1, i % 4 ? '#7F8CC8' : 'y'));
		const top = (x: number) => {
			const u = x / b.w;
			return Math.round(b.h - 5 - b.h * (0.1 + 0.62 * Math.exp(-(((u - 0.3) / 0.1) ** 2)) + 0.5 * Math.exp(-(((u - 0.68) / 0.13) ** 2)) + 0.2 * Math.exp(-(((u - 0.49) / 0.1) ** 2)) + 0.03 * Math.sin(x / 5)));
		};
		for (let x = 0; x < b.w; x++) {
			const y = top(x);
			b.box(x, y, 1, b.h - y, y < b.h * 0.36 ? '#7C86B4' : '#4D4470');
			b.box(x, y, 1, 3, y < b.h * 0.36 ? 'w' : y > sea - 4 ? '#E3C98C' : 't');
		}
		sum(9).forEach((i) => {
			const x = Math.round(b.w * (0.08 + i * 0.105)), y = top(x);
			if (y < sea - 3 && y > b.h * 0.36) b.put(i % 3 === 1 ? COTTAGE : TREE, x, y + 1);
		});
		b.box(0, sea + swell, b.w, b.h, 'rgba(38,92,160,.82)');
		sum(Math.ceil(b.w / 14)).forEach((i) => b.box(((i * 14 + b.t / 130) % (b.w + 10)) - 8, sea + swell, 7, 1, '#A5C8FF'));
		sum(Math.ceil(b.w / 20)).forEach((i) => b.box(((i * 20 + 9 - b.t / 210) % (b.w + 10) + b.w + 10) % (b.w + 10) - 8, sea + 4 + swell + (i % 3) * 3, 5, 1, '#5C93DA'));
		if (at >= 1) b.put(SHIP, ((b.t / 150) % (b.w + 40)) - 20, sea + 3 + swell);
	}
} satisfies Record<string, Draw>;
export type SceneName = keyof typeof SCENES;

function mine(b: Brush, x: number, g: number) {
	const hit = b.turn(330, 2);
	b.put(MAN, x, g);
	b.box(x - 3, g - 12, 6, 2, 'y');
	b.box(x + 1, g - 12, 1, 1, 'w');
	b.put(PICK[hit], x + 6, g - (hit ? 3 : 7));
	b.put(['..SSS..', '.SyySS.', 'SSSSSgS'], x + 14, g);
	if (hit) sum(4).forEach((i) => b.box(x + 9 + i * 3, g - 5 - ((i * 5) % 7), 1, 1, 'l'));
}

/** Which picture stands above which page. The others have one of their own, or a game that needs the room. */
export const ABOVE: Record<string, SceneName> = {
	'/work': 'work', '/work/mining': 'mining', '/work/pip': 'bots', '/work/proofs': 'proofs',
	'/stake': 'stake', '/node/stake': 'stake', '/node/health': 'health', '/node/machines': 'machines', '/node/learn': 'school',
	'/assembly': 'assembly', '/juries': 'juries', '/senate': 'senate', '/common': 'common',
	'/network': 'chain', '/network/validators': 'towers', '/invite': 'invite',
	'/settings': 'settings', '/settings/nodes': 'nodes', '/settings/home': 'nodes', '/settings/vps': 'nodes',
	'/wallet/donate': 'donate', '/wallet/history': 'history', '/wallet/prices': 'prices', '/wallet/keys': 'keys',
	'/planet': 'planet', '/life': 'cells', '/land': 'maker',
	'/quests': 'quests', '/museum': 'museum'
};
