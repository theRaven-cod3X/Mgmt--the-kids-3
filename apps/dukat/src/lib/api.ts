// The one door to the Rust side (src-tauri/src/lib.rs).
import { invoke } from '@tauri-apps/api/core';
import type { Backup, Node, Task } from './types.ts';

export const sentence = (text: string) =>
	text ? text[0].toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : 'Something went wrong.';

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
	try {
		return await invoke<T>(command, args);
	} catch (e) {
		throw new Error(sentence(String(e)));
	}
}

export const wallet = <T>(ask: string, given: Record<string, unknown> = {}) => call<T>('wallet', { ask, with: given });
export const nodeStatus = () => call<Node>('node_status');
export const nodeDo = (task: Task) => call<string>('node_do', { task });
export const nodeLogs = () => call<string>('node_logs');
export const nodeBackups = () => call<Backup[]>('node_backups');
export const addresses = () => call<string[]>('addresses');

export const whyNot = (e: unknown) => sentence(e instanceof Error ? e.message : String(e));
