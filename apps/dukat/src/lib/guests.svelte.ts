// The computers this one has let in, kept in the window for each chain.
import { app } from './app.svelte.ts';
import { type Guest, withGuest } from './nodes.ts';

class Guests {
	#more = $state(0);
	#key = $derived('dukat-guests-' + app.node?.chainId);
	all = $derived.by((): Guest[] => {
		void this.#more;
		return JSON.parse(localStorage.getItem(this.#key) ?? '[]');
	});
	add(g: Guest) {
		localStorage.setItem(this.#key, JSON.stringify(withGuest(this.all, g)));
		this.#more++;
	}
}
export const guests = new Guests();
