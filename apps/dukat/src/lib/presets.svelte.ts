// The player's own presets on the testing grounds: drawings with a name, kept on this computer only.
import { readPresets, type Preset } from './patterns.ts';

const KEEP = 'dukat-presets';

class Presets {
	all = $state<Preset[]>(readPresets(localStorage.getItem(KEEP)));
	/** The same name again takes the place of the older one. */
	keep(name: string, rows: string[]) {
		this.#store([...this.all.filter((p) => p.name !== name), { name, rows }]);
	}
	drop(name: string) {
		this.#store(this.all.filter((p) => p.name !== name));
	}
	#store(all: Preset[]) {
		localStorage.setItem(KEEP, JSON.stringify(all)); // if there is no room for it, the list stays as it was
		this.all = all;
	}
}
export const presets = new Presets();
