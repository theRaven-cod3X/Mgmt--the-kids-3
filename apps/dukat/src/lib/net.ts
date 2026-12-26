// The private way to a chain that another computer runs, and from invited devices to this one's
// (src-tauri/src/net.rs, tools/dukat-net).
import { invoke } from '@tauri-apps/api/core';
import { heard } from './tongue.ts';
import { sentence } from './api.ts';

export type Net = {
	system: 'linux' | 'windows' | 'macos' | 'android' | 'ios' | string;
	/** This device can run a node of its own. */
	node: boolean;
	/** `joining` and `opening` until the way is there, also after each start of the app. */
	way: 'off' | 'joining' | 'guest' | 'opening' | 'host';
	/** What the person who invited calls their node, or what one's own is called. */
	to: string;
	/** Why the way is not there yet. */
	wrong?: string;
	/** All ways that a guest has to the chain. They stand in for one another. */
	doors?: Way[];
	/** Whoever came in through an invitation, newest first. For the one who runs the node. */
	guests?: Guest[];
	/** Where the owner's phone finds the pages that Keplr signs on, while they are open. */
	page?: string;
};
/** `at` tells two of the same name apart. The blocks behind one that `is` "other" are not those of the one in use. */
export type Way = { name: string; at: string; used?: boolean; is: 'open' | 'silent' | 'late' | 'other' };
/** `name` and `address` are there once the person has asked for their first coins. */
export type Guest = { device: string; name?: string; address?: string; at: number; refused?: boolean };

async function ask<T = Net>(what: string, given?: Record<string, unknown>): Promise<T> {
	try {
		return await invoke<T>('net', { ask: what, with: given });
	} catch (e) {
		throw new Error(heard(sentence(String(e))));
	}
}
export const net = () => ask('look');
/** Goes in with an invitation, or gets a second door with it. It works once, and it is kept nowhere. */
export const netJoin = (invitation: string) => ask('join', { invitation });
/** Leaves the chain, or gives up one of several doors to it. */
export const netLeave = (device?: string) => ask('leave', device ? { device } : undefined);
/** Tells the person who invited which address waits for its first coins. */
export const netKnock = (name: string, address: string) => ask<void>('knock', { name, address });
/** Lets invited devices reach this computer's node. The client is one of Tailscale's that writes keys for tag:dukat-owner
 *  and reads the rules. */
export const netOpen = (name: string, client: string, secret: string) => ask('open', { name, client, secret });
export const netClose = () => ask('close');
/** A new invitation for one device, good for a day. */
export const netInvite = () => ask<string>('invite');
/** Opens the pages for the owner's own phone, inside the private network only, or closes them. */
export async function netPhone(open: boolean): Promise<Net> {
	try {
		return await invoke<Net>('phone_page', { open });
	} catch (e) {
		throw new Error(heard(sentence(String(e))));
	}
}
export const netRefuse = (device: string, refused: boolean) => ask(refused ? 'refuse' : 'allow', { device });

/** What the host's network has to say before a guest may come (tools/dukat-net/rules.go checks it each time): people reach
 *  everything as before, and a guest's device reaches the node's one port and nothing else. */
export const RULES = `{
  "tagOwners": {
    "tag:dukat-owner": ["autogroup:admin"],
    "tag:dukat-node": ["tag:dukat-owner"],
    "tag:dukat-guest": ["tag:dukat-owner"]
  },
  "grants": [
    {"src": ["autogroup:member"], "dst": ["*"], "ip": ["*"]},
    {"src": ["tag:dukat-guest"], "dst": ["tag:dukat-node"], "ip": ["tcp:8121"]}
  ]
}`;
