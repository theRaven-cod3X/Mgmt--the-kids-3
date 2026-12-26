// More nodes of one's own: which address is Tailscale's, and the lines that bring a node to a server without a screen.
// The person runs them. The app never signs in to a server, and no line holds a key or a password.
import type { Card } from './types.ts';

/** Tailscale gives every computer an address from 100.64.0.0/10. */
export const isTail = (ip: string) => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(ip);
/** The address that others can reach. At 127.0.0.x only containers on this computer come in. */
export const doorOf = (openAt = '') => (openAt && !openAt.startsWith('127.') ? openAt : '');

/** What the server's owner says about it. */
export type Server = { name: string; user: string; ip: string; wallet: string };
export const isUser = (user: string) => user !== 'root' && /^[a-z_][a-z0-9_-]{0,31}$/.test(user);
export const isReady = (s: Server) => /^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$/.test(s.name) && isUser(s.user) && isTail(s.ip) && /^[a-z0-9]{20,90}$/.test(s.wallet);

const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;
const AT = '~/.local/bin/dukat-laptop';
/** Here: the program and its script go to the server, through its owner's own login. */
export const pack = (s: Server) =>
	`tar -C "$(ls -d ~/.local/opt/dukat-desktop/lib/Dukat /usr/lib/Dukat 2>/dev/null | head -n 1)" -cz deploy/dukat-laptop.sh tools/dukat-chain | ssh ${s.user}@${s.ip} 'mkdir -p ~/dukat && tar -C ~/dukat -xz'`;
/** There: the key is made on the server, and its public card is shown. */
export const make = (s: Server) => `bash ~/dukat/deploy/dukat-laptop.sh build && ${AT} card ${quoted(s.name)} ${s.wallet} ${s.ip}`;
/** Here: the invitation goes the same way. */
export const carry = (s: Server, file: string) => `scp ${quoted(file)} ${s.user}@${s.ip}:dukat-invitation`;
/** There: without "enable-linger" a server stops a person's services when they log out. */
export const begin = () => `sudo loginctl enable-linger "$USER" && ${AT} accept ~/dukat-invitation && ${AT} start`;

/** A pasted card. The script prints a sentence above it, which may come along. */
export function cardIn(text: string): Card | null {
	try {
		const c = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
		return c.name && c.operator && c.signer && c.node && c.address ? c : null;
	} catch {
		return null;
	}
}

/** A computer that was let in. The older ones have only a name and a wallet. */
export type Guest = { name: string; operator: string; signer?: string; address?: string; file?: string; server?: boolean };
export const withGuest = (all: Guest[], g: Guest) => [...all.filter((x) => (x.signer ?? x.operator) !== (g.signer ?? g.operator)), g];
/** One wallet has two spellings, which differ at the beginning and in the last six letters. */
export const heart = (address: string) => address.slice(address.indexOf('1') + 1, -6);
