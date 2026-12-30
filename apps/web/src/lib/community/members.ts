// The community page's way to the server for shared worlds, likes and reports, as a player of this device.
import { reusableSession } from '../../../../../public/gate.js';
import { store } from '../../../../../public/store.js';
import type { Members, Report, SharedWorld } from './worlds.ts';

const PLACE = '/api/community/worlds';
type Mine = { name: string; worlds: SharedWorld[]; liked: string[] };

/** The worlds everybody sees, or null where sharing is not open. */
export async function sharedWorlds(sensitive: boolean): Promise<SharedWorld[] | null> {
	const reply = await fetch(PLACE + (sensitive ? '?sensitive=1' : ''));
	if (reply.status === 404) return null;
	if (!reply.ok) throw new Error('No answer.');
	return (await reply.json()).worlds;
}

/** @param changed is told what belongs to the player who is open now, after every change; null once nobody is. */
export function membersHere(changed: (mine: Mine | null) => void): Members {
	const players = () => store.list().filter(reusableSession);
	let session: string | null = null;
	let mine: Mine | null = null;
	async function ask(method: string, path: string, as: string | null = session, more: object = {}) {
		const reply = await fetch(PLACE + path, {
			method,
			cache: 'no-store',
			headers: { authorization: 'Bearer ' + as },
			...(method === 'PUT' ? { body: JSON.stringify({ adult: true, ...more }) } : {})
		});
		if (reply.status === 401) {
			session = null;
			changed((mine = null));
		}
		if (!reply.ok) throw new Error('Refused.');
		return reply.json();
	}
	return {
		players: () => players().map((p) => ({ name: p.name || '' })),
		async open(which, pin) {
			const player = players()[which];
			if (!player?.session) return 'wrong';
			const said: { ok: boolean; lockedFor?: number } = await store.checkPin(player, pin);
			if (!said.ok) return said.lockedFor ? Math.ceil(said.lockedFor / 1000) : 'wrong';
			const { worlds, liked } = await ask('GET', '/mine', player.session);
			session = player.session;
			changed((mine = { name: player.name || '', worlds, liked }));
			return 'open';
		},
		async like(id, on) {
			const { likes } = await ask(on ? 'PUT' : 'DELETE', `/${id}/like`);
			if (mine) changed((mine = { ...mine, liked: on ? [...mine.liked, id] : mine.liked.filter((one) => one !== id) }));
			return likes;
		},
		async share(game) {
			const reply = await fetch(PLACE, { method: 'POST', cache: 'no-store', headers: { authorization: 'Bearer ' + session }, body: JSON.stringify({ adult: true, ...game }) });
			if (reply.status === 401) {
				session = null;
				changed((mine = null));
			}
			if (reply.status === 409 || reply.status === 451) return false;
			if (!reply.ok) throw new Error('Refused.');
			const world: SharedWorld = await reply.json();
			if (mine) changed((mine = { ...mine, worlds: [world, ...mine.worlds.filter((w) => w.id !== world.id)] }));
			return true;
		},
		async rename(id, name, adultName) {
			const world: SharedWorld = await ask('PUT', `/${id}/name`, session, { name, adultName });
			if (mine) changed((mine = { ...mine, worlds: mine.worlds.map((w) => (w.id === id ? world : w)) }));
		},
		async takeBack(id) {
			await ask('DELETE', '/' + id);
			if (mine) changed((mine = { ...mine, worlds: mine.worlds.filter((w) => w.id !== id) }));
		}
	};
}

export const sendReport: Report = async (id, reason, note) => {
	const reply = await fetch('/api/reports', {
		method: 'POST',
		body: JSON.stringify({ kind: 'world', id, reason, goodFaith: true, ...(note ? { note } : {}) })
	});
	if (!reply.ok) throw new Error('Refused.');
	const { ref, receivedAt } = await reply.json();
	store.addReport({ ref, at: receivedAt, kind: 'world' }); // the About page asks what was decided
	return ref;
};
