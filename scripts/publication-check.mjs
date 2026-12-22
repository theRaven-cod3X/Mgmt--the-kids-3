// Report counts and PR numbers only. Never echo identities, matched text, patches or API responses.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { allowedGuide, privatePath } from './publication-policy.mjs';
import { pathToFileURL } from 'node:url';

const allowed = /^(?:noreply@anthropic\.com|codex@openai\.com|noreply@github\.com|[a-z0-9][a-z0-9.+_-]*@users\.noreply\.github\.com)$/i;
// The previous rewrite replaced old codes with this exact inert marker.
const referral = /(?:referral_?code|ref_?code|aff(?:iliate)?_?(?:id|code))\s*(?:=|%3d)(?!`(?:[\s.,…)]|$))(?!REMOVED(?:["'\s&#<>`)]|$))/i;
const personal = /[\w.+-]+@(?:gmail|googlemail|seznam|centrum|email|post|yahoo|outlook|hotmail|icloud|proton(?:mail)?)\.[a-z]{2,}/i;
const attribution = /\bclaude-projects-attr[i]bution\b|(?:^|\n)\s*[*_> -]*requested\s+by\b|(?:claude\.ai\/(?:code|project|chat)\/|chatgpt\.com\/(?:c|share|codex)\/(?!cloud\/settings(?:\/[\w-]+)?(?:[\s)>"\x27]|$)))/i;
const sha = /^[a-f0-9]{40}$/;
const empty = '0'.repeat(40);

/** @param {string} text */
export const unsafeText = text => referral.test(text) || personal.test(text) || attribution.test(text) ||
  [...text.matchAll(/^\s*(?:co-authored-by|signed-off-by):[^\n]*?<([^<>\s]+@[^<>\s]+)>/gim)].some(match => !allowed.test(match[1]));

/** @param {string[]} args */
const git = args => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

/** @param {string} commit */
const present = commit => {
  if (!sha.test(commit) || commit === empty) return false;
  try { git(['cat-file', '-e', commit + '^{commit}']); return true; } catch { return false; }
};

// Before the first commit, inspect Git's effective settings locally without printing either identity.
function identity() {
  const valid = ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT'].every(key => {
    const match = /^(.+) <([^<>]+)> \d+ \+0000$/.exec(git(['var', key]));
    if (!match || !allowed.test(match[2])) return false;
    return /^(?:Codex|Claude|R\.P\.T\.P|theRaven-cod3X)$/i.test(match[1]);
  });
  console.log(valid ? 'Project identity and UTC verified.' : 'Review both aliases, no-reply addresses and UTC settings privately.');
  return valid;
}

/** @param {string[]} args @param {(line: string) => void} inspect */
async function lines(args, inspect) {
  const cmd = spawn('git', args, { stdio: ['ignore', 'pipe', 'ignore'] });
  const result = new Promise(resolve => {
    cmd.once('error', () => resolve(false));
    cmd.once('close', code => resolve(code === 0));
  });
  for await (const line of createInterface({ input: cmd.stdout, crlfDelay: Infinity })) inspect(line);
  if (!await result) throw new Error('incomplete history');
}

/** Check both identities and both original UTC offsets. Review even transient additions removed in later commits.
 * @param {string[]} revisions */
async function history(revisions) {
  if (git(['rev-parse', '--is-shallow-repository']) !== 'false') throw new Error('history unavailable');
  let commits = 0, email = 0, offset = 0, text = 0;
  // Include binary backups and private filenames even if a later commit deleted them.
  const paths = git(['log', '--no-show-signature', '--format=', '--name-only', '-z', '--diff-filter=AM',
    '--diff-merges=first-parent', '--no-renames', ...revisions, '--']).split('\0');
  const files = paths.filter(path => privatePath(path) || unsafeText(path)).length;
  await lines(['log', '--no-show-signature', '--format=%ae%x00%ce%x00%ai%x00%ci', ...revisions, '--'], line => {
    const [author, committer, a, c] = line.split('\0');
    commits++;
    if (!allowed.test(author) || !allowed.test(committer)) email++;
    if (!a?.endsWith(' +0000') || !c?.endsWith(' +0000')) offset++;
  });
  await lines(['log', '--no-show-signature', '--format=%B', ...revisions, '--'], line => { if (unsafeText(line)) text++; });
  await lines(['log', '--no-show-signature', '--no-ext-diff', '--no-textconv', '--format=', '-p', '--diff-merges=first-parent',
    '--no-renames', '-U0', ...revisions, '--'], line => {
    if (line.startsWith('+') && unsafeText(line.slice(1))) text++;
  });
  console.log(`Commits ${commits}. Unapproved email ${email}. Non-UTC ${offset}. Flagged text lines ${text}. Flagged paths ${files}.`);
  return !(email || offset || text || files);
}

/** @param {string} before @param {string} after @param {string} [defaultBranch] @param {string} [branch] */
export function range(before, after, defaultBranch, branch) {
  if (!sha.test(before) || !sha.test(after) || after === empty) throw new Error('invalid range');
  if (before !== empty) return [before + '..' + after];
  if (defaultBranch && branch !== 'refs/heads/' + defaultBranch) {
    git(['check-ref-format', 'refs/heads/' + defaultBranch]);
    return [after, '^refs/remotes/origin/' + defaultBranch];
  }
  return [after];
}

// Scan each local or fetched branch tip independently. No ref or filename is printed.
function branches() {
  const refs = new Set(git(['for-each-ref', '--format=%(objectname)', 'refs/heads', 'refs/remotes']).split('\n'));
  let count = 0, guides = 0;
  const seen = new Map();
  for (const id of refs) {
    if (!sha.test(id)) throw new Error('invalid ref');
    let flagged = false, review = false;
    for (const item of git(['ls-tree', '-r', '-z', id]).split('\0')) {
      if (!item) continue;
      const split = item.indexOf('\t'), path = item.slice(split + 1);
      const [mode, kind, oid] = item.slice(0, split).split(' ');
      if (split < 0 || !sha.test(oid)) throw new Error('incomplete tree');
      if (privatePath(path) || unsafeText(path)) flagged = true;
      if (!path.toLowerCase().startsWith('ai/')) continue;
      if (kind !== 'blob' || !/^100(?:644|755)$/.test(mode) || !allowedGuide(path, '')) {
        review = true;
        continue;
      }
      // Cache verdicts only. Different branches often share the same guide.
      if (!seen.has(oid)) {
        const text = git(['cat-file', 'blob', oid]);
        seen.set(oid, !text.includes('\0') && allowedGuide(path, text));
      }
      if (!seen.get(oid)) review = true;
    }
    if (review) guides++;
    try {
      const hits = git(['grep', '--threads=2', '-IhiE', '@|ref_?code|referral_?code|aff(iliate)?_?(id|code)|claude[.]ai/|chatgpt[.]com/|claude-projects-|requested[[:space:]]+by', id, '--']);
      if (unsafeText(hits)) flagged = true;
    } catch (e) {
      if (/** @type {{status?: number}} */ (e).status !== 1) throw e;
    }
    if (flagged) count++;
  }
  console.log(`Distinct local and fetched tips ${refs.size}. Flagged text or paths ${count}. Tips needing guide review ${guides}.`);
  return !count && !guides;
}

/** @param {string} repo @param {string} path */
async function* pages(repo, path) {
  const headers = { accept: 'application/vnd.github+json', ...(process.env.GH_TOKEN ? { authorization: 'Bearer ' + process.env.GH_TOKEN } : {}) };
  for (let page = 1; ; page++) {
    const url = new URL('https://api.github.com/repos/' + repo + '/' + path);
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(page));
    const r = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('incomplete remote audit');
    const items = await r.json();
    if (!Array.isArray(items)) throw new Error('unexpected response');
    yield* items;
    if (items.length < 100) return;
  }
}

/** Read-only. Check all PR descriptions, reviews, review comments and issue conversation comments.
 * @param {string} repo */
async function github(repo) {
  if (!/^[\w-]+\/[\w.-]+$/.test(repo) || repo.endsWith('/..')) throw new Error('invalid project');
  let total = 0, flagged = 0;
  for await (const pr of pages(repo, 'pulls?state=all')) {
    if (!Number.isSafeInteger(pr.number)) throw new Error('missing PR');
    const num = pr.number;
    let hits = Number(unsafeText((pr.title || '') + '\n' + (pr.body || '')));
    for (const path of [`issues/${num}/comments`, `pulls/${num}/reviews`, `pulls/${num}/comments`]) {
      for await (const row of pages(repo, path)) if (unsafeText(row.body || '')) hits++;
    }
    total++;
    if (hits) { console.log(`PR #${num} has ${hits} flagged entries.`); flagged++; }
  }
  console.log(`Inspected ${total} PRs. Flagged ${flagged}.`);
  return flagged === 0;
}

async function event() {
  const data = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH || '', 'utf8'));
  const kind = process.env.GITHUB_EVENT_NAME;
  if (kind === 'push') {
    // A force push names a 'before' commit that no branch holds any more, so it is not in the checkout. Then audit
    // everything the branch adds to the default branch instead: more than the push, never less.
    const before = data.forced || !present(data.before) ? empty : data.before;
    return history(range(before, data.after, data.repository.default_branch, data.ref));
  }
  const pr = data.pull_request;
  if (!pr && !data.issue?.pull_request) throw new Error('missing PR');
  if ([pr?.title, pr?.body, data.review?.body, data.comment?.body].some(s => s && unsafeText(s))) {
    console.error('Remove private attribution, contact details, referrals or session links from the PR.');
    return false;
  }
  return kind !== 'pull_request' || history(range(pr.base.sha, pr.head.sha));
}

/** @param {string[]} args */
async function run([mode, a, b]) {
  if (mode === '--identity') return identity();
  if (mode === '--event') return event();
  if (mode === '--range') return history(range(a, b));
  if (mode === '--history') return history(['--all']);
  if (mode === '--branches') return branches();
  if (mode === '--github') return github(a);
  throw new Error('missing mode');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { if (!await run(process.argv.slice(2))) process.exitCode = 1; }
  catch {
    console.error('Publication audit incomplete. Verify arguments, full Git history and read permissions.');
    process.exitCode = 2;
  }
}
