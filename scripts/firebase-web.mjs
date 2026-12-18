// Operator tool. With no arguments this prints a plan and never contacts Firebase.
// --check reads the two existing registrations. --apply writes a local file only.
import { spawnSync } from 'node:child_process';
import { linkSync, lstatSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const project = 'pip-the-bot-dbd88';
const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const usage = 'Run node scripts/firebase-web.mjs for the plan, --check to verify both web apps or --apply --output /absolute/private/firebase-auth.env to export settings.';
let problem = usage;

/** @param {string} output */
function outputDirectory(output) {
  problem = 'Choose a new absolute file in a trusted, owner-controlled directory outside Git.';
  const parent = dirname(output);
  if (!isAbsolute(output) || resolve(output) !== output || realpathSync(parent) !== parent ||
      lstatSync(output, { throwIfNoEntry: false })) throw new Error();
  const owner = lstatSync(parent);
  if (owner.uid !== process.getuid?.() || (owner.mode & 0o022)) throw new Error();
  for (let path = parent; ; path = dirname(path)) {
    if (path === root || lstatSync(join(path, '.git'), { throwIfNoEntry: false })) throw new Error();
    if (path === dirname(path)) break;
  }
  return parent;
}

/** @param {string} cwd @param {string} [gameId] @returns {unknown} */
function firebase(cwd, gameId) {
  // The CLI debug log can include the SDK response, even with --json. Let it
  // unlink only a disposable link in our private directory when the command exits.
  const log = join(cwd, 'firebase-debug.log');
  rmSync(log, { force: true });
  symlinkSync(devNull, log);
  const args = gameId ? ['apps:sdkconfig', 'WEB', gameId] : ['apps:list', 'WEB'];
  const cmd = spawnSync('npx', ['-y', 'firebase-tools@latest', ...args, '--project', project, '--json', '--non-interactive'],
    { cwd, env: { ...process.env, CI: 'true', FIREBASE_DEBUG_PATH: cwd }, timeout: 120000,
      stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
  if (cmd.status !== 0) throw new Error();
  const reply = JSON.parse(cmd.stdout);
  if (reply?.status !== 'success') throw new Error();
  return reply.result;
}

// Detect confusingly similar names before accepting either role. Never guess by list order.
/** @param {string} cwd */
function findApps(cwd) {
  problem = 'Cannot verify VIOLET NIGHT and PIP-THE-BOT. Check Firebase CLI sign-in, project access and active web app names.';
  const apps = firebase(cwd);
  if (!Array.isArray(apps)) throw new Error();
  let gameId = '', pipId = '';
  for (const app of apps) {
    if (typeof app?.displayName !== 'string') continue;
    const name = app.displayName.normalize('NFKC').toUpperCase().replace(/[\s_\p{Pd}]+/gu, '');
    if (name !== 'VIOLETNIGHT' && name !== 'PIPTHEBOT') continue;
    if (app.platform !== 'WEB' || app.projectId !== project || app.state !== 'ACTIVE' ||
        typeof app.appId !== 'string' || !/^1:[1-9]\d*:web:[\w-]+$/.test(app.appId)) throw new Error();
    if (name === 'VIOLETNIGHT') {
      if (gameId || app.displayName !== 'VIOLET NIGHT') throw new Error();
      gameId = app.appId;
    } else {
      if (pipId || !/^pip(?:-the-| +the +)bot$/i.test(app.displayName.trim())) throw new Error();
      pipId = app.appId;
    }
  }
  const number = gameId.split(':')[1];
  if (!gameId || !pipId || gameId === pipId || pipId.split(':')[1] !== number) throw new Error();
  return { gameId, pipId, number };
}

function main() {
  const { values } = parseArgs({ options: { check: { type: 'boolean' }, apply: { type: 'boolean' }, output: { type: 'string' } } });
  if (!values.check && !values.apply && values.output === undefined) {
    console.log(`Plan only. Verify VIOLET NIGHT and PIP-THE-BOT in ${project}. No apps will be created. ${usage}`);
    return;
  }
  if (values.check ? values.apply || values.output !== undefined : !values.apply || !values.output) throw new Error();
  process.umask(0o077);
  // A fresh directory keeps saved aliases and target mappings out of the CLI invocation.
  const cwd = mkdtempSync(join(values.output ? outputDirectory(values.output) : tmpdir(), '.violet-night-check-'));
  try {
    writeFileSync(join(cwd, 'firebase.json'), '{}');
    writeFileSync(join(cwd, '.firebaserc'), JSON.stringify({ projects: { default: project } }));
    const { gameId, pipId, number } = findApps(cwd);
    if (!values.output) {
      console.log('Verified two distinct active web apps for VIOLET NIGHT and PIP-THE-BOT.');
      return;
    }
    problem = 'Cannot verify the game configuration or save settings. Check the app and choose a new output path.';
    // Only the adult game needs an Auth SDK configuration. Use Pip's ID only for server-side FAQ requests.
    const response = firebase(cwd, gameId);
    if (!response || typeof response !== 'object' || !('sdkConfig' in response)) throw new Error();
    const config = /** @type {Record<string, unknown>} */ (response.sdkConfig);
    if (config.projectId !== project || config.appId !== gameId || config.authDomain !== project + '.firebaseapp.com' ||
        (config.messagingSenderId !== undefined && config.messagingSenderId !== number) ||
        typeof config.apiKey !== 'string' || !/^[\w-]{20,128}$/.test(config.apiKey)) throw new Error();
    const staged = join(cwd, 'firebase-auth.env');
    writeFileSync(staged, `FIREBASE_AUTH_PROJECT_ID=${project}\nFIREBASE_AUTH_APP_ID=${gameId}\nFIREBASE_AUTH_WEB_API_KEY=${config.apiKey}\nPIP_FIREBASE_APP_ID=${pipId}\n`,
      { mode: 0o600, flag: 'wx' });
    linkSync(staged, values.output); // Publish the complete file exclusively, even if a target appeared meanwhile.
    console.log('Private settings saved. Verify shared sign-in providers in Firebase Console.');
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}

// Never echo CLI responses, paths, credentials or account details, including on failure.
try { main(); } catch { console.error(problem); process.exitCode = 1; }
