// No secret is ever committed: every tracked text file is searched for private keys, API keys, tokens, real
// mnemonics and personal e-mail addresses. The only keys and words allowed are the published test vectors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const REPO = new URL('..', import.meta.url).pathname;
// The tracked files; on the server a release is a plain copy of one commit (git archive), so every file is tracked.
const SKIP = new Set(['.git', 'node_modules', 'data', 'target', 'gen']);
/** @param {string} dir @returns {string[]} */
const walk = (dir) => readdirSync(`${REPO}${dir}`, { withFileTypes: true }).flatMap((e) => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]);
let files;
try { files = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean); }
catch { files = walk(''); }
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
  for (const file of files) {
    if (BINARY.test(file) || file === WORDLIST) continue;
    let text;
    try { text = readFileSync(`${REPO}${file}`, 'utf8'); } catch { continue; }
    if (text.includes('\0')) continue;
    for (const [what, re] of PATTERNS) if (re.test(text)) found.push(`${file}: ${what}`);
    // twelve or more BIP-39 words in a row, apart from the public test vectors
    const tokens = text.toLowerCase().match(/[a-z]+/g) || [];
    for (let i = 0, run = 0; i < tokens.length; i++) {
      run = WORDS.has(tokens[i]) ? run + 1 : 0;
      if (run >= 12) {
        const seq = tokens.slice(i - 11, i + 1).join(' ');
        // code and prose also make runs of common words: only a run with no word repeated looks like a mnemonic
        if (!PUBLIC_WORDS.test(seq) && new Set(seq.split(' ')).size === 12) found.push(`${file}: twelve wallet words in a row ("${seq.split(' ').slice(0, 3).join(' ')} …")`);
        run = 0;
      }
    }
  }
  assert.deepEqual(found, [], found.join('\n'));
});

// The author is known only by the signature R.P.T.P. The agents' notes in ai/ once grew into a profile of the
// author (time zone, family, voice habits, verbatim messages); these words must not come back there.
test('the agents’ notes describe nobody beyond the signature', () => {
  const DOSSIER = [/\bPrague\b/i, /Central European/i, /\bCET\b/, /dictat/i, /wife/i, /girlfriend/i, /\bhis dad\b/i,
    /\bsame name on X\b/i];
  const found = [];
  for (const file of files) {
    if (!file.startsWith('ai/') || !file.endsWith('.md')) continue;
    const text = readFileSync(`${REPO}${file}`, 'utf8');
    for (const re of DOSSIER) if (re.test(text)) found.push(`${file}: ${re}`);
  }
  assert.deepEqual(found, [], found.join('\n'));
});
