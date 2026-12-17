// Picks where games are kept, from the environment (see deploy/game.env.example):
//   STORAGE=sqlite (default)  one file on this server, data/life.db
//   STORAGE=firestore         Firebase Firestore, reached only from this server with a service account
// Secrets never live in the repository: the service-account key is a file outside it, named by FIREBASE_CREDENTIALS_FILE.
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, sep } from 'node:path';
import { createSqliteStore } from './sqlite.js';
import { createFirestoreStore } from './firestore.js';
import { createFirestoreClient } from '../firestore-rest.js';

// EU regions only: Belgium, Frankfurt, Netherlands, Milan, Paris, Berlin, Turin, Finland, Stockholm, Warsaw, Madrid,
// and eur3 (Belgium and the Netherlands). London and Zurich are in Europe but not in the EU.
export const EU_LOCATIONS = ['eur3', 'europe-west1', 'europe-west3', 'europe-west4', 'europe-west8', 'europe-west9', 'europe-west10', 'europe-west12',
  'europe-north1', 'europe-north2', 'europe-central2', 'europe-southwest1'];

/** @param {string} file */
async function loadCredentials(file) {
  try {
    if (!isAbsolute(file)) throw new Error();
    const path = await realpath(file);
    const root = await realpath(new URL('../../', import.meta.url));
    const info = await stat(path);
    if (path.startsWith(root + sep) || !info.isFile() || info.size > 65536) throw new Error();
    const account = /** @type {Record<string, unknown>} */ (JSON.parse(await readFile(path, 'utf8')));
    const { client_email, private_key, project_id, token_uri } = account;
    if (account.type !== 'service_account' || typeof project_id !== 'string' ||
        typeof client_email !== 'string' || !client_email || typeof private_key !== 'string' || !private_key ||
        (token_uri !== undefined && token_uri !== 'https://oauth2.googleapis.com/token')) throw new Error();
    // Let the REST client use only its fixed Google token endpoint.
    return { client_email, private_key, project_id };
  } catch {
    // A parse error may include parts of the key file.
    throw new Error('FIREBASE_CREDENTIALS_FILE must name an external service account file.');
  }
}

/**
 * @param {Record<string, string | undefined>} env the environment, usually process.env
 * @param {{ dbPath: string, log?: (message: string) => void }} options
 * @returns {Promise<import('../types.js').Store>}
 */
export async function openStore(env, { dbPath }) {
  const kind = (env.STORAGE || 'sqlite').toLowerCase();
  if (kind === 'sqlite') return createSqliteStore({ dbPath: env.SQLITE_PATH || dbPath });
  if (kind !== 'firestore') throw new Error(`Unknown STORAGE "${env.STORAGE}". Use sqlite or firestore.`);
  if (env.FIRESTORE_ALLOW_LOCATION || env.FIRESTORE_BASE_URL) {
    throw new Error('Remove Firestore location and endpoint overrides before starting the game.');
  }
  const database = env.FIRESTORE_DATABASE || '(default)';
  if (database === 'pip-memory' || (database !== '(default)' && !/^[a-z][a-z0-9-]{2,61}[a-z0-9]$/.test(database))) {
    throw new Error('FIRESTORE_DATABASE must identify the game database, separate from Pip memory.');
  }
  const emulatorHost = env.FIRESTORE_EMULATOR_HOST || null;
  let credentials = null;
  if (emulatorHost) {
    const local = /^(?:127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})$/.exec(emulatorHost);
    if (!local || Number(local[1]) > 65535 || env.FIREBASE_CREDENTIALS_FILE) {
      throw new Error('Use a loopback host and port for the Firestore emulator and omit FIREBASE_CREDENTIALS_FILE.');
    }
  } else {
    if (!env.FIREBASE_CREDENTIALS_FILE) throw new Error('STORAGE=firestore needs FIREBASE_CREDENTIALS_FILE: the path to the service-account key file.');
    credentials = await loadCredentials(env.FIREBASE_CREDENTIALS_FILE);
  }
  const projectId = env.FIREBASE_PROJECT_ID || credentials?.project_id;
  if (!projectId || (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) && !(emulatorHost && projectId === 'demo')) ||
      (credentials && credentials.project_id !== projectId)) {
    throw new Error('FIREBASE_PROJECT_ID must be valid and match the service account project.');
  }
  const client = createFirestoreClient({
    projectId, database, credentials, emulatorHost,
    fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
  });
  // Refuse to use player data when the database identity or EU location cannot be verified.
  if (!emulatorHost) {
    const meta = await client.database().catch(() => null);
    if (!meta || typeof meta !== 'object' || !('name' in meta) || meta.name !== `projects/${projectId}/databases/${database}` ||
        !meta.locationId || !EU_LOCATIONS.includes(meta.locationId)) {
      throw new Error('The game requires a verified Firestore database in an approved EU location for this project.');
    }
  }
  return createFirestoreStore({ client });
}
