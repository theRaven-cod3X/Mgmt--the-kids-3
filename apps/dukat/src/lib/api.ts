// The one door to the Rust side (src-tauri/src/lib.rs).
import { invoke } from '@tauri-apps/api/core';
import { heard, t, tongue } from './tongue.ts';
import type { Alarm, Backup, Block, Crowd, Land, Made, Making, Node, PhonePage, Piece, Recipe, Task } from './types.ts';

export const sentence = (text: string) =>
	text ? text[0].toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : t('Something went wrong.');

async function call<T>(command: string, args?: Record<string, unknown> | Uint8Array, headers?: Record<string, string>): Promise<T> {
	try {
		return await invoke<T>(command, args, headers && { headers });
	} catch (e) {
		throw new Error(heard(sentence(String(e))));
	}
}

export const wallet = <T>(ask: string, given: Record<string, unknown> = {}) => call<T>('wallet', { ask, with: given });
/** The ten made-up members of a practice chain. `work` lets them take part, or stops them. */
export const practice = (work?: boolean) => call<Crowd>('practice', { work });
/** Makes them once, and gives their addresses. */
export const practiceMake = () => call<string[]>('practice_make');
/** The page that shows a phone how the validator is doing. `turn` opens it, makes a new code, or closes it. */
export const phone = (turn?: 'open' | 'new_code' | 'close') => call<PhonePage>('phone', { turn });
export const nodeStatus = () => call<Node>('node_status');
export const nodeDo = (task: Task) => call<string>('node_do', { task });
/** Hands an invitation over in pieces: after an upgrade it holds a copy of the chain's blocks. */
export async function nodeInvitation(file: Blob, size = 4 << 20) {
	let at = 0;
	do {
		await call<void>('node_invitation', new Uint8Array(await file.slice(at, at + size).arrayBuffer()), { at: String(at) });
		at += size;
	} while (at < file.size);
}
export const nodeLogs = () => call<string>('node_logs');
export const nodeBackups = () => call<Backup[]>('node_backups');
export const nodeBlocks = (after: number) => call<Block[]>('node_blocks', { after });
export const nodeMaking = () => call<Making>('node_making');
export const nodeMade = (after: number) => call<Made>('node_made', { after });
/** Opens the big world in the person's own browser. */
export type GameRoom = 'all' | 'drawn' | 'harbour' | 'city';
export const worldOpen = (room: GameRoom, planet = 0) => call<void>('world_open', { room, planet });
export const worldHere = (room: GameRoom, planet = 0) => call<string>('world_here', { room, planet });
/** Whether this package brings the world drawn with Godot. */
export const worldDrawn = () => call<boolean>('world_drawn');
/** Which version this window is, and whether another one was installed meanwhile. */
export const version = () => call<{ is: string; replaced: boolean }>('version');
export const versionOpen = () => call<void>('version_open');
/** A message on the desktop, for somebody who does not look at the window. */
export const alarm = (about: Alarm) => call<void>('alarm', { about, tongue });
/** Looks after the validator also while this app is closed (watch.rs), or no longer. */
export const watch = (on: boolean) => call<void>('watch', { on, tongue });
/** How Dukát behaves in the background (stay.rs), after setting what is given. Null where it cannot. */
export type Background = { stay: boolean; login: boolean; symbol: boolean };
export const background = (set: { stay?: boolean; login?: boolean } = {}) => call<Background | null>('background', { ...set, tongue });
/** Ends the app, also when closing the window would only hide it. */
export const quit = () => call<void>('quit');
export const addresses = () => call<string[]>('addresses');

// The Game of Life and the lands. A board travels as bytes, one for each square.
export const lifeStep = async (cells: Uint8Array) => new Uint8Array(await call<ArrayBuffer>('life_step', cells));
export const lifeSave = (cells: Uint8Array) => call<string>('life_save', cells);
export const lifeOpen = async (text: string, least: number) => new Uint8Array(await call<ArrayBuffer>('life_open', { text, least }));
export const landMake = (recipe: Recipe) => call<Land>('land_make', { recipe });
export const landSave = (recipe: Recipe) => call<string>('land_save', { recipe });
export const planetSave = (piece: Piece) => call<string>('planet_save', { piece });

export const whyNot = (e: unknown) => sentence(e instanceof Error ? e.message : String(e));
