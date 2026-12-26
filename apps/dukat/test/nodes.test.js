// The lines for a server: only a private address, no root, and nothing a name could smuggle into a shell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { begin, cardIn, carry, doorOf, isReady, isTail, isUser, make, pack, withGuest } from '../src/lib/nodes.ts';

const good = { name: 'vps 1', user: 'jana', ip: '100.92.10.7', wallet: 'dukat1' + 'q'.repeat(38) };

test('a Tailscale address is known from every other one', () => {
	for (const ip of ['100.64.0.1', '100.99.1.2', '100.127.255.254']) assert.ok(isTail(ip), ip);
	for (const ip of ['100.63.0.1', '100.128.0.1', '192.168.1.20', '203.0.113.7', '100.92.10.7; id', '']) assert.ok(!isTail(ip), ip);
	assert.equal(doorOf('127.0.0.1:26656'), '');
	assert.equal(doorOf('100.92.10.7:26656'), '100.92.10.7:26656');
	assert.equal(doorOf(undefined), '');
});

test('no line appears before the server is described, and never for root', () => {
	assert.ok(isReady(good));
	assert.ok(!isUser('root'));
	for (const bad of [{ user: 'root' }, { user: 'a b' }, { user: '-oProxyCommand=x' }, { name: "x'; id #" }, { name: '' }, { ip: '203.0.113.7' }, { wallet: '' }, { wallet: '$(id)' }]) assert.ok(!isReady({ ...good, ...bad }), JSON.stringify(bad));
});

test('bash reads each line as one that is whole, and a strange path stays one word', () => {
	const file = "/home/jana/Downloads/it's $(id) here.json";
	for (const line of [pack(good), make(good), carry(good, file), begin()]) execFileSync('bash', ['-n', '-c', line]);
	const said = execFileSync('bash', ['-c', `scp() { printf '%s\\n' "$@"; }; ${carry(good, file)}`], { encoding: 'utf8' });
	assert.equal(said, `${file}\njana@100.92.10.7:dukat-invitation\n`);
});

test('a card is found under the sentence above it, and a second one with the same key replaces the first', () => {
	const card = { name: 'vps 1', operator: 'cosmos1x', signer: 'S', node: 'n', address: '100.92.10.7:26656' };
	assert.deepEqual(cardIn('The public card of this computer:\n' + JSON.stringify(card, null, 2) + '\n'), card);
	assert.equal(cardIn('{ "name": "x" }'), null);
	assert.equal(cardIn(''), null);
	const old = { name: 'a', operator: 'cosmos1x' };
	assert.equal(withGuest([old, card], { ...card, file: 'f' }).length, 2);
	assert.equal(withGuest([old], card).length, 2);
});
