// What a secret looks like in a text: private keys, API keys, tokens, real wallet words and personal e-mail addresses.
// Shared by test/no-secrets.test.js (every tracked file, at every test run) and scripts/release-check.mjs (the same,
// plus every line ever added in the git history, before a public release). It only reads text; it sends nothing.
import { readFileSync } from 'node:fs';

/** @type {readonly (readonly [string, RegExp])[]} */
export const PATTERNS = Object.freeze([
  ['a PEM private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['an OpenAI key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/],
  ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['a Google client secret', /GOCSPX-[A-Za-z0-9_-]{10,}/],
  ['a GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['an AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['a Slack token', /xox[abp]-[A-Za-z0-9-]{10,}/],
  ['an extended private key', /\b[xt]prv[1-9A-HJ-NP-Za-km-z]{100,}/],
  // Referral and affiliate codes are often made from the account holder's name; one sat on the donate page.
  ['a referral code in a link', /[?&](?:referral_?code|ref_?code|aff(?:iliate)?_?(?:id|code))=(?!REMOVED\b)/i], // REMOVED: the history rewrite's inert marker
  ['a personal e-mail address', /[A-Za-z0-9._%+-]+@(?:gmail|googlemail|seznam|centrum|email|post|yahoo|outlook|hotmail|icloud|proton(?:mail)?)\.[a-z]{2,}/i],
]);

export const WORDLIST = 'tools/wallets/bip39-english.txt';
/** @returns {Set<string>} the 2048 BIP-39 English words */
export const loadWords = () => new Set(readFileSync(new URL(`../${WORDLIST}`, import.meta.url), 'utf8').split(/\s+/).filter(Boolean));

// The public BIP-39 reference mnemonics used by the tests, and nothing else.
const PUBLIC_WORDS = /^(?:(?:abandon )+\w+|(?:zoo )+\w+|(?:legal winner thank year wave sausage worth useful )+.*|(?:letter advice cage absurd amount doctor acoustic avoid )+.*)$/;
export const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf|mp3|wav|ogg|mp4|webm|zip|gz|jar|aab|apk)$/i;

/**
 * Everything in one text that looks secret, by kind only: never the matched text, so a report can be shown and kept.
 * @param {string} text @param {Set<string>} words @returns {string[]}
 */
export function findSecrets(text, words) {
  const found = [];
  for (const [what, re] of PATTERNS) if (re.test(text)) found.push(what);
  // twelve or more BIP-39 words in a row, apart from the public test vectors
  const tokens = text.toLowerCase().match(/[a-z]+/g) || [];
  for (let i = 0, run = 0; i < tokens.length; i++) {
    run = words.has(/** @type {string} */ (tokens[i])) ? run + 1 : 0;
    if (run >= 12) {
      const seq = tokens.slice(i - 11, i + 1).join(' ');
      // code and prose also make runs of common words: only a run with no word repeated looks like a mnemonic
      if (!PUBLIC_WORDS.test(seq) && new Set(seq.split(' ')).size === 12) found.push('Unreviewed sequence of wallet words');
      run = 0;
    }
  }
  return found;
}

// File names that hold secrets or private data by their nature, whatever is inside (see .gitignore).
/** @type {readonly (readonly [string, RegExp])[]} */
export const SECRET_FILES = Object.freeze([
  ['an environment file', /(?:^|\/)\.env(?:\.(?!example$)[^/]*)?$/],
  ['a key file', /\.(?:pem|key|jks|keystore|p12|pfx)$/i],
  ['wallet words or a share', /(?:-words\.txt|-share-\d+-of-\d+\.txt)$/],
  ['a database', /\.(?:db|db-wal|db-shm|sqlite|sqlite3)$/i],
  ['a service-account key', /service-account.*\.json$|-firebase-adminsdk-.*\.json$/i],
  ['signing batches or the signing key', /(?:^|\/)(?:signed\/|sign-key\.pem$|to-sign\.json$|[^/]*\.signed-batch\.json$)/],
  ['mint batches or a deploy plan', /(?:^|\/)(?:mint-batches|dao-deploy|offline-out)\//],
  ['an SSH private key', /(?:^|\/)id_(?:rsa|ecdsa|ed25519)$/],
  ['a keyring', /(?:^|\/)keyring-(?:file|test)\//],
]);

/** @param {string} file @returns {string | null} */
export const secretFileKind = (file) => SECRET_FILES.find(([, re]) => re.test(file))?.[0] ?? null;
