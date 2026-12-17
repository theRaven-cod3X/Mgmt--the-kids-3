// Operator tool. With no arguments this prints a plan and never contacts Firebase.
// --apply --output /absolute/private/firebase-auth.env registers only the adult web app.
import { spawn, spawnSync } from 'node:child_process';
import { linkSync, lstatSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const project = 'pip-the-bot-dbd88', displayName = 'VIOLET NIGHT';
const cli = ['-y', 'firebase-tools@latest'];
const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const usage = 'Run node scripts/firebase-web.mjs for the plan or add --apply --output /absolute/private/firebase-auth.env.';
let problem = usage;

// Work in a fresh directory outside Git with no saved target mappings or Firebase debug logs in the checkout.
/** @param {string} output */
function prepare(output) {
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
  const cwd = join(parent, '.violet-night-registration');
  // Also prevent two concurrent operators in this directory from both seeing an empty list.
  mkdirSync(cwd, { mode: 0o700 });
  const env = { ...process.env };
  delete env.FIREBASE_MCP_DEBUG_LOG;
  return { cwd, env: { ...env, CI: 'true', FIREBASE_DEBUG_PATH: cwd }, timeout: 120000 };
}

/** @param {string} cwd */
function discardDebugLog(cwd) {
  // The CLI debug log can include the SDK response, even with --json. Let it
  // unlink only a disposable link in our private directory when the command exits.
  const log = join(cwd, 'firebase-debug.log');
  rmSync(log, { force: true });
  symlinkSync(devNull, log);
}

/** @param {ReturnType<typeof prepare>} options @param {string[]} args */
function firebase(options, ...args) {
  discardDebugLog(options.cwd);
  const cmd = spawnSync('npx', [...cli, ...args, '--project', project, '--json', '--non-interactive'],
    { ...options, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
  if (cmd.status !== 0) throw new Error();
  const reply = JSON.parse(cmd.stdout);
  if (reply?.status !== 'success') throw new Error();
  return reply.result;
}

// apps:create --non-interactive can also create a Hosting site. Use the app-only tool
// from the CLI's stdio MCP server and verify its active project before changing anything.
/** @param {ReturnType<typeof prepare>} options */
async function createWebApp(options) {
  problem = 'App registration unconfirmed. Check the Firebase app list before retrying.';
  discardDebugLog(options.cwd);
  const child = spawn('npx', [...cli, 'mcp', '--dir', options.cwd, '--tools', 'firebase_get_environment,firebase_create_app'], options);
  const input = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  child.stderr.resume();
  child.stdin.on('error', () => child.kill());
  child.on('error', () => child.stdout.destroy());
  /** @param {string} method @param {object} params @param {number} [id] */
  async function rpc(method, params, id) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params, id }) + '\n');
    if (!id) return;
    for (;;) {
      const next = await input.next();
      if (next.done) throw new Error();
      const reply = JSON.parse(next.value);
      if (reply.id !== id) continue;
      if (reply.error || reply.result?.isError || !reply.result) throw new Error();
      return reply.result;
    }
  }
  try {
    await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'violet-night', version: '1' } }, 1);
    await rpc('notifications/initialized', {});
    const active = await rpc('tools/call', { name: 'firebase_get_environment', arguments: {} }, 2);
    const id = /^Active Project ID: (\S+)/m.exec(active.content[0].text)?.[1];
    if (id !== project) throw new Error();
    const app = await rpc('tools/call', { name: 'firebase_create_app', arguments: { platform: 'web', display_name: displayName } }, 3);
    return app.structuredContent?.appId;
  } finally { child.stdin.end(); }
}

/** @param {ReturnType<typeof prepare>} options */
function findApp(options) {
  problem = 'Cannot confirm one matching web app. Check Firebase CLI sign-in, project access and duplicate names.';
  const apps = firebase(options, 'apps:list', 'WEB');
  if (!Array.isArray(apps)) throw new Error();
  let selected;
  for (const app of apps) {
    if (app.platform !== 'WEB' || app.projectId !== project || !/^1:\d+:web:[\w-]+$/.test(app.appId)) throw new Error();
    if (app.displayName?.trim().toUpperCase() !== displayName) continue;
    if (selected || app.displayName !== displayName || (app.state && app.state !== 'ACTIVE')) throw new Error();
    selected = app.appId;
  }
  return selected;
}

async function main() {
  const { values } = parseArgs({ options: { apply: { type: 'boolean' }, output: { type: 'string' } } });
  if (!values.apply && values.output === undefined) {
    console.log(`Plan only. Reuse or register the ${displayName} web app in ${project} and save three environment settings. ${usage}`);
    return;
  }
  if (!values.apply || !values.output) throw new Error();
  process.umask(0o077);
  const options = prepare(values.output);
  try {
    writeFileSync(join(options.cwd, 'firebase.json'), '{}');
    writeFileSync(join(options.cwd, '.firebaserc'), JSON.stringify({ projects: { default: project } }));
    const previous = findApp(options);
    const appId = previous || await createWebApp(options);
    if (!appId || (!previous && findApp(options) !== appId)) throw new Error();
    problem = 'Cannot verify the web configuration. Check the app in Firebase and retry with a new output path.';
    const { sdkConfig: config } = firebase(options, 'apps:sdkconfig', 'WEB', appId);
    if (config.projectId !== project || config.appId !== appId || config.authDomain !== project + '.firebaseapp.com' ||
        typeof config.apiKey !== 'string' || !/^[\w-]{20,128}$/.test(config.apiKey)) throw new Error();
    const staged = join(options.cwd, 'firebase-auth.env');
    writeFileSync(staged, `FIREBASE_AUTH_PROJECT_ID=${project}\nFIREBASE_AUTH_APP_ID=${appId}\nFIREBASE_AUTH_WEB_API_KEY=${config.apiKey}\n`,
      { mode: 0o600, flag: 'wx' });
    linkSync(staged, values.output); // Publish the complete file exclusively, even if a target appeared meanwhile.
    console.log(`${previous ? 'Reused' : 'Registered'} ${displayName} in ${project}. Private settings saved. Verify sign-in providers in Firebase Console.`);
  } finally { rmSync(options.cwd, { recursive: true, force: true }); }
}

// Never echo CLI responses, paths, credentials or account details, including on failure.
main().catch(() => { console.error(problem); process.exitCode = 1; });
