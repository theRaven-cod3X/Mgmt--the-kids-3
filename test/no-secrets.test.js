// Tree only. Check Git identities, original dates, all fetched branches and GitHub discussions separately
// with scripts/publication-check.mjs. Search tracked text files for private keys, API keys, tokens, real
// mnemonics and personal e-mail addresses. The only keys and words allowed are the published test vectors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { allowedGuide, privatePath, privateTerms } from '../scripts/publication-policy.mjs';
import { unsafeText } from '../scripts/publication-check.mjs';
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
const PATTERNS = [
  ['a PEM private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['an OpenAI key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/],
  ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['a Google client secret', /GOCSPX-[A-Za-z0-9_-]{10,}/],
  ['a GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['an AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['a Slack token', /xox[abp]-[A-Za-z0-9-]{10,}/],
  ['an extended private key', /\b[xt]prv[1-9A-HJ-NP-Za-km-z]{100,}/],
  // Referral and affiliate codes are often made from the account holder's name; one sat on the donate page.
  ['a referral code in a link', /[?&](?:referral_?code|ref_?code|aff(?:iliate)?_?(?:id|code))=/i],
  ['a personal e-mail address', /[A-Za-z0-9._%+-]+@(?:gmail|googlemail|seznam|centrum|email|post|yahoo|outlook|hotmail|icloud|proton(?:mail)?)\.[a-z]{2,}/i],
];
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf|mp3|wav|ogg|mp4|webm|zip|gz|jar|aab|apk)$/i;
const WORDLIST = 'tools/wallets/bip39-english.txt';
const WORDS = new Set(readFileSync(new URL(`../${WORDLIST}`, import.meta.url), 'utf8').split(/\s+/).filter(Boolean));
// The public BIP-39 reference mnemonics used by the tests, and nothing else.
const PUBLIC_WORDS = /^(?:(?:abandon )+\w+|(?:zoo )+\w+|(?:legal winner thank year wave sausage worth useful )+.*|(?:letter advice cage absurd amount doctor acoustic avoid )+.*)$/;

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
    for (const [what, re] of PATTERNS) if (re.test(text)) found.push(what);
    // twelve or more BIP-39 words in a row, apart from the public test vectors
    const tokens = text.toLowerCase().match(/[a-z]+/g) || [];
    for (let i = 0, run = 0; i < tokens.length; i++) {
      run = WORDS.has(tokens[i]) ? run + 1 : 0;
      if (run >= 12) {
        const seq = tokens.slice(i - 11, i + 1).join(' ');
        // code and prose also make runs of common words: only a run with no word repeated looks like a mnemonic
        if (!PUBLIC_WORDS.test(seq) && new Set(seq.split(' ')).size === 12) found.push('Unreviewed sequence of wallet words');
        run = 0;
      }
    }
  }
  assert.deepEqual(found, [], found.join('\n'));
});
