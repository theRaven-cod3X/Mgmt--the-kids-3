// Hints: a few words beside a button, for whoever points at it, moves to it with the keyboard, or holds a finger on it.
// The same words make the guided tour. Floating UI finds the place on the screen, driver.js leads through the tour.
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import 'driver.js/dist/driver.css';
import { driver, type Driver, type DriveStep } from 'driver.js';
import { t } from '#lib/tongue.ts';

const WAIT = 350; // before a hint opens, and
const STAY = 200; // before it closes, so that the pointer can cross over to it
const HOLD = 500; // how long a finger rests on the button

let tip: HTMLElement | null = null;
let of: HTMLElement | null = null;
let stop = () => {};
let clock: ReturnType<typeof setTimeout>;

function box() {
	if (tip) return tip;
	tip = document.createElement('div');
	tip.className = 'hint';
	tip.role = 'tooltip';
	tip.popover = 'manual'; // above the dialogs too
	tip.onpointerenter = () => clearTimeout(clock);
	tip.onpointerleave = () => later(shut, STAY);
	document.body.append(tip);
	addEventListener('keydown', (e) => e.key === 'Escape' && shut(), true);
	addEventListener('pointerdown', (e) => of && !of.contains(e.target as Node) && e.target !== tip && shut(), true);
	return tip;
}
function later(what: () => void, wait: number) {
	clearTimeout(clock);
	clock = setTimeout(what, wait);
}
function shut() {
	clearTimeout(clock);
	stop();
	stop = () => {};
	of = null;
	if (tip?.matches(':popover-open')) tip.hidePopover();
}
function show(at: HTMLElement) {
	if (!at.isConnected || !at.dataset.hint || touring) return;
	const b = box();
	shut();
	of = at;
	b.textContent = at.dataset.hint;
	b.showPopover();
	stop = autoUpdate(at, b, async () => {
		if (!at.isConnected) return shut();
		const { x, y } = await computePosition(at, b, { strategy: 'fixed', placement: 'top', middleware: [offset(8), flip(), shift({ padding: 8 })] });
		Object.assign(b.style, { left: x + 'px', top: y + 'px' });
	});
}

/** Words for a button. They come with the pointer, the keyboard or a resting finger, and a screen reader says them too. */
export const hint = (words: string) => (at: HTMLElement) => {
	at.dataset.hint = words;
	at.setAttribute('aria-description', words);
	let held = false;
	const on: { [K in keyof HTMLElementEventMap]?: (e: HTMLElementEventMap[K]) => void } = {
		pointerenter: (e) => e.pointerType !== 'touch' && later(() => show(at), WAIT),
		pointerleave: (e) => e.pointerType !== 'touch' && later(shut, STAY),
		focus: () => at.matches(':focus-visible') && show(at),
		blur: shut,
		pointerdown: (e) => {
			held = false;
			if (e.pointerType !== 'touch') return shut();
			later(() => {
				held = true;
				show(at);
			}, HOLD);
		},
		pointerup: () => held || clearTimeout(clock),
		pointercancel: () => clearTimeout(clock),
		contextmenu: (e) => held && e.preventDefault()
	};
	// Whoever held the button to read about it did not mean to press it.
	const press = (e: MouseEvent) => {
		if (!held) return;
		held = false;
		e.preventDefault();
		e.stopImmediatePropagation();
	};
	at.addEventListener('click', press, true);
	for (const [name, what] of Object.entries(on)) at.addEventListener(name, what as EventListener);
	return () => {
		if (of === at) shut();
		at.removeEventListener('click', press, true);
		for (const [name, what] of Object.entries(on)) at.removeEventListener(name, what as EventListener);
	};
};

/** A stop of the tour that is no button: it has a name of its own, and no hint of its own. */
export const stopAt = (name: string, words: string, last = false) => (at: HTMLElement) => {
	at.dataset.name = name;
	at.toggleAttribute('data-last', last);
	at.dataset.tour = words;
};

let touring: Driver | null = null;
/** Leads through everything in here that has words, in the order it stands on the screen. A stop marked as the last one ends the tour. */
export function tour(within: Element) {
	shut();
	touring?.destroy();
	const steps: DriveStep[] = [...within.querySelectorAll<HTMLElement>('[data-hint],[data-tour]')]
		.filter((e) => e.checkVisibility())
		.sort((a, b) => Number('last' in a.dataset) - Number('last' in b.dataset))
		.map((element) => ({ element, popover: { title: element.dataset.name ?? element.innerText.trim(), description: element.dataset.tour ?? element.dataset.hint } }));
	if (!steps.length) return;
	const back = document.activeElement as HTMLElement | null;
	touring = driver({
		steps,
		showProgress: true,
		progressText: '{{current}} / {{total}}',
		nextBtnText: t('Next'),
		prevBtnText: t('Back'),
		doneBtnText: t('Done'),
		closeBtnLabel: t('Close'),
		animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
		disableActiveInteraction: true,
		overlayColor: '#0B0503',
		overlayOpacity: 0.72,
		stagePadding: 6,
		stageRadius: 0,
		popoverClass: 'tour',
		onDestroyed: () => {
			touring = null;
			back?.focus({ preventScroll: true });
		}
	});
	touring.drive();
}
/** Ends the tour, when the room it leads through is left. */
export const tourEnds = () => touring?.destroy();
