import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const HERE = new URL('..', import.meta.url);

test('the way to dukat-wallet lets through whatever the window asks for', () => {
	const list = readFileSync(new URL('src-tauri/src/wallet.rs', HERE), 'utf8').match(/pub enum Ask \{([^}]*)\}/)[1];
	const allowed = [...list.matchAll(/\w+/g)].map(([name]) => name.replace(/\B[A-Z]/g, '_$&').toLowerCase());
	const asked = readdirSync(new URL('src', HERE), { recursive: true })
		.filter((file) => /\.(svelte|ts)$/.test(file))
		.flatMap((file) => [...readFileSync(new URL('src/' + file, HERE), 'utf8').matchAll(/\bwallet(?:<[^(]*>)?\('(\w+)'/g)].map((m) => m[1]));
	assert.ok(asked.includes('renew_lock') && asked.includes('unlock'));
	assert.deepEqual([...new Set(asked)].filter((ask) => !allowed.includes(ask)), []);
});
