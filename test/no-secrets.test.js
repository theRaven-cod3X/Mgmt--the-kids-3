// Tree only. Check Git identities, original dates, all fetched branches and GitHub discussions separately
// with scripts/publication-check.mjs. Search tracked text files for private keys, API keys, tokens, real
// mnemonics and personal e-mail addresses. The only keys and words allowed are the published test vectors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { allowedGuide, privatePath, privateTerms } from '../scripts/publication-policy.mjs';
import { unsafeText } from '../scripts/publication-check.mjs';
import { BINARY, WORDLIST, findSecrets, loadWords, secretFileKind } from '../scripts/secret-patterns.mjs';
import { readFileSync, readdirSync, lstatSync, existsSync } from 'node:fs';

const REPO = fileURLToPath(new URL('../', import.meta.url));
// The tracked files; on the server a release is a plain copy of one commit (git archive), so every file is tracked.
const SKIP = new Set(['.git', 'node_modules', 'data', 'target', 'gen']);
/** @param {string} dir @returns {string[]} */
const walk = (dir) => readdirSync(`${REPO}${dir}`, { withFileTypes: true }).flatMap((e) => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]);
// A release may sit under an unrelated checkout. Only trust this project's own index.
const files = existsSync(REPO + '.git')
  ? execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).split('\0').filter(Boolean)
  : walk('');
const WORDS = loadWords();

test('no secret, real mnemonic or personal e-mail in any tracked file', () => {
  const found = [];
  let terms;
  try { terms = privateTerms(process.env.PUBLICATION_DENYLIST, REPO); }
  catch { assert.fail('Private publication policy could not be loaded securely.'); }
  for (const file of files) {
    if (!allowedGuide(file, '')) {
      found.push('Unapproved agent file');
      continue;
    }
    if (privatePath(file) || unsafeText(file) || terms.some(term => file.toLowerCase().includes(term))) found.push('Private filename');
    let text;
    try {
      if (!lstatSync(REPO + file).isFile()) {
        found.push('Non-regular file in publication tree');
        continue;
      }
      if (BINARY.test(file) || file === WORDLIST) continue;
      text = readFileSync(REPO + file, 'utf8');
    } catch {
      found.push('Publication tree could not be fully inspected');
      continue;
    }
    if (!allowedGuide(file, text) || (file.startsWith('ai/') && text.includes('\0'))) found.push('Private material in public instructions');
    if (unsafeText(text)) found.push('Private attribution, personal contact or referral');
    if (terms.length) {
      const lower = text.toLowerCase();
      if (terms.some(term => lower.includes(term))) found.push('Private policy match');
    }
    if (text.includes('\0')) continue;
    found.push(...findSecrets(text, WORDS));
  }
  assert.deepEqual(found, [], found.join('\n'));
});

test('no file that holds secrets by its nature is tracked (keys, wallet words, databases, signing batches)', () => {
  const found = files.filter((f) => secretFileKind(f)).map((f) => secretFileKind(f));
  assert.deepEqual(found, [], found.join('\n'));
});
