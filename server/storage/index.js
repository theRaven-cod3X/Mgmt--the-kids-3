// Picks where games are kept, from the environment (see deploy/game.env.example):
//   STORAGE=sqlite (default)  one file on this server, data/life.db
//   STORAGE=firestore         Firebase Firestore, reached only from this server with a service account
// Secrets never live in the repository: the service-account key is a file outside it, named by FIREBASE_CREDENTIALS_FILE.
import { readFileSync } from 'node:fs';
import { createSqliteStore } from './sqlite.js';
import { createFirestoreStore } from './firestore.js';
import { createFirestoreClient } from '../firestore-rest.js';

// EU regions only: Belgium, Frankfurt, Netherlands, Milan, Paris, Berlin, Turin, Finland, Stockholm, Warsaw, Madrid,
// and eur3 (Belgium and the Netherlands). London and Zurich are in Europe but not in the EU.
export const EU_LOCATIONS = ['eur3', 'europe-west1', 'europe-west3', 'europe-west4', 'europe-west8', 'europe-west9', 'europe-west10', 'europe-west12',
  'europe-north1', 'europe-north2', 'europe-central2', 'europe-southwest1'];

/**
 * @param {Record<string, string | undefined>} env the environment, usually process.env
 * @param {{ dbPath: string, log?: (message: string) => void }} options
 * @returns {Promise<import('../types.js').Store>}
 */
export async function openStore(env, { dbPath, log = () => {} }) {
  const kind = (env.STORAGE || 'sqlite').toLowerCase();
  if (kind === 'sqlite') return createSqliteStore({ dbPath: env.SQLITE_PATH || dbPath });
  if (kind !== 'firestore') throw new Error(`Unknown STORAGE "${env.STORAGE}". Use sqlite or firestore.`);
  const emulatorHost = env.FIRESTORE_EMULATOR_HOST || null;
  /** @type {import('../types.js').ServiceAccount | null} */
  let credentials = null;
  if (!emulatorHost) {
    if (!env.FIREBASE_CREDENTIALS_FILE) throw new Error('STORAGE=firestore needs FIREBASE_CREDENTIALS_FILE: the path to the service-account key file.');
    credentials = JSON.parse(readFileSync(env.FIREBASE_CREDENTIALS_FILE, 'utf8'));
  }
  const projectId = env.FIREBASE_PROJECT_ID || (credentials && credentials.project_id);
  if (!projectId) throw new Error('STORAGE=firestore needs FIREBASE_PROJECT_ID.');
  const client = createFirestoreClient({ projectId, database: env.FIRESTORE_DATABASE || '(default)', credentials, emulatorHost, baseUrl: env.FIRESTORE_BASE_URL || null });
  // The game promises its data stays in the EU, so it will not start on a database it knows is elsewhere.
  // FIRESTORE_ALLOW_LOCATION=<id> accepts one more location on purpose.
  if (!emulatorHost) {
    let where = null;
    try { where = (await client.database()).locationId || null; } catch (error) { log(`Could not confirm where the Firestore database is (${/** @type {Error} */ (error).message}). Make sure it is in an EU location.`); }
    if (where && !EU_LOCATIONS.includes(where) && env.FIRESTORE_ALLOW_LOCATION !== where) {
      throw new Error(`The Firestore database is in ${where}, which is not an EU location. Create it in eur3 or a europe- region in the EU, or set FIRESTORE_ALLOW_LOCATION=${where} on purpose.`);
    }
  }
  return createFirestoreStore({ client });
}
