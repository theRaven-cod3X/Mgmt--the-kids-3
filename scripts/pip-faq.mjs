// Operator command only. No arguments means no credentials, no Firestore connection and no writes.
import { openPipLibrary, PIP_EXTENDED_SEED_IDS, PIP_SEED_IDS, PIP_SEED_PROJECT } from '../server/pip-library.js';

const usage = 'Run node scripts/pip-faq.mjs for the offline plan, --check to read or --apply to create missing reviewed FAQs. Add --include-games for the arcade and invitation guide.';
let problem = usage;

async function main() {
  const flags = process.argv.slice(2);
  if (new Set(flags).size !== flags.length) throw new Error();
  const includeGames = flags.includes('--include-games');
  const args = flags.filter(flag => flag !== '--include-games');
  const ids = includeGames ? PIP_EXTENDED_SEED_IDS : PIP_SEED_IDS;
  if (!args.length) {
    console.log(`Offline plan for ${PIP_SEED_PROJECT}/pip-memory. ${ids.length} reviewed documents in faq. No updates or deletions.`);
    console.log(ids.join(', '));
    console.log(usage);
    return;
  }
  if (args.length !== 1 || !['--check', '--apply'].includes(args[0])) throw new Error();
  const apply = args[0] === '--apply';
  const env = process.env;
  problem = 'Check the dedicated Pip project, the two distinct web app IDs and the private pip-memory settings. Remove endpoint overrides.';
  if (env.PIP_MEMORY_PROJECT_ID !== PIP_SEED_PROJECT || env.PIP_MEMORY_DATABASE !== 'pip-memory' ||
      env.FIREBASE_AUTH_PROJECT_ID !== PIP_SEED_PROJECT || !env.PIP_MEMORY_CREDENTIALS ||
      ![env.PIP_FIREBASE_APP_ID, env.FIREBASE_AUTH_APP_ID].every(id => id && /^1:[1-9]\d*:web:[\w-]+$/.test(id)) ||
      env.FIRESTORE_EMULATOR_HOST || env.FIRESTORE_BASE_URL || env.FIRESTORE_ALLOW_LOCATION) throw new Error();
  const library = await openPipLibrary(env);
  if (!library) throw new Error();
  problem = 'Could not verify every reviewed FAQ. Check database access, mismatched records or concurrent changes. Never overwrite an existing entry.';
  const { missing, created } = await library.seed({ apply, includeGames });
  console.log(`Verified ${ids.length - missing} of ${ids.length} reviewed FAQs. Created ${created}. Missing ${missing}.`);
  if (missing) process.exitCode = 1;
}

try { await main(); }
catch {
  // Neither raw service errors, user-supplied arguments nor credential paths belong in logs.
  console.error(problem);
  process.exitCode = 1;
}
