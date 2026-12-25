// What the app sends when a member proposes a new version. The same file goes through the wallet and the contracts in
// tools/dukat-chain/rehearse (TestWalletAndJuries).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forVersion, versionFrom } from '../src/lib/version.ts';

test('a new version is proposed like a change to the Charter, with a reason', () => {
	const sent = JSON.parse(readFileSync(new URL('../../../tools/dukat-chain/rehearse/testdata/propose-version.json', import.meta.url), 'utf8'));
	assert.deepEqual(forVersion({ name: 'next', program: 'ab'.repeat(32) }, 'Version next of the chain', ' One world a day, for everybody.\n'), sent);
});

test('it begins at the earliest after both votes and the wait', () => {
	assert.equal(versionFrom({ daySeconds: 60 }, 1000), 1000 + 94 * 60);
	assert.equal(versionFrom({ daySeconds: 86400 }, 0) / 86400, 94);
});
