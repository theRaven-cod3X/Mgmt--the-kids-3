// The ten practice members: whether they take part, and what they did. They work while this window is open.
import { practice, whyNot } from './api.ts';
import type { Crowd } from './types.ts';

const KEEP = 'dukat-practice';

class People {
	now = $state<Crowd | null>(null);
	wrong = $state('');

	/** `work` lets them take part or stops them, and the next start of the app remembers it. */
	async look(work?: boolean) {
		this.wrong = '';
		try {
			this.now = await practice(work);
			if (work === true) localStorage.setItem(KEEP, 'yes');
			if (work === false) localStorage.removeItem(KEEP);
		} catch (e) {
			this.wrong = whyNot(e);
		}
	}

	begin() {
		if (localStorage.getItem(KEEP)) void this.look(true);
	}
}
export const crowd = new People();
