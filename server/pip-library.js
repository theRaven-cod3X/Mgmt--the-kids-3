// Shared, approved English FAQ entries only. Never accept a message, reply or player as a field or path.
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { PIP_FAQ } from '../public/pip-chat.js';
import { createFirestoreClient } from './firestore-rest.js';

const ids = new Set(['name', 'beep', 'rules', 'teams', 'life']);
const entries = new Map(PIP_FAQ.filter(({ id }) => ids.has(id)).map(({ id, question, answer, next }) =>
  [id, Object.freeze({ id, question, answer, next })]));

/**
 * @param {{ database(): Promise<{locationId?: string, name?: string}>,
 *   get(path: string): Promise<import('./types.js').FirestoreDoc | null>,
 *   commit(writes: import('./types.js').FirestoreWrite[]): Promise<void> }} client
 * @param {string} [expectedDatabase] Full resource name for a configured Cloud Firestore connection.
 */
export async function createPipLibrary(client, expectedDatabase) {
  let meta;
  try { meta = await client.database(); } catch { /* permission or connection failure */ }
  if (!meta || (expectedDatabase && meta.name !== expectedDatabase) ||
      (meta.locationId !== 'europe-west1' && meta.locationId !== 'eur3')) {
    throw new Error('Pip memory requires a verified database in europe-west1 or eur3.');
  }

  /** @param {string} id */
  async function lookup(id) {
    const entry = entries.get(id);
    if (!entry) return null;
    try {
      const doc = await client.get(`faq/${entry.id}`);
      // Even if someone edited the database, only the built-in words can ever reach Pip.
      return isDeepStrictEqual(doc, { id, data: { schema: 1, ...entry } }) ? entry : null;
    } catch {
      throw new Error('Pip memory could not read the FAQ.');
    }
  }

  // At most five promises, shared across simultaneous requests. Retry only after a failure.
  /** @type {Map<string, Promise<void>>} */
  const saved = new Map();
  /** @param {string} id */
  async function remember(id) {
    const entry = entries.get(id);
    if (!entry) return;
    if (!saved.has(id)) {
      saved.set(id, lookup(id).then(found => {
        if (!found) return client.commit([{ path: `faq/${entry.id}`, set: { schema: 1, ...entry } }]);
      }).catch(() => {
        saved.delete(id);
        throw new Error('Pip memory could not save the FAQ.');
      }));
    }
    return saved.get(id);
  }
  return { lookup, remember };
}

/** @param {string} file @param {string} projectId @param {string | undefined} gameFile */
async function loadCredentials(file, projectId, gameFile) {
  try {
    const path = await realpath(file);
    const root = await realpath(new URL('../', import.meta.url));
    const info = await stat(path);
    if (path.startsWith(root + sep) || !info.isFile() || info.size > 65536) throw new Error();
    if (gameFile) {
      const game = await stat(gameFile);
      if (game.dev === info.dev && game.ino === info.ino) throw new Error();
    }
    const account = /** @type {Record<string, unknown>} */ (JSON.parse(await readFile(path, 'utf8')));
    const { client_email, private_key } = account;
    if (account.type !== 'service_account' || account.project_id !== projectId ||
        typeof client_email !== 'string' || !client_email || typeof private_key !== 'string' || !private_key ||
        (account.token_uri !== undefined && account.token_uri !== 'https://oauth2.googleapis.com/token')) throw new Error();
    // Let the REST helper use only its fixed Google token endpoint.
    return { client_email, private_key };
  } catch {
    // JSON and filesystem errors can contain private material.
    throw new Error('PIP_MEMORY_CREDENTIALS must name a separate external service account file for this project.');
  }
}

/** @param {Record<string, string | undefined>} [env] */
export async function openPipLibrary(env = process.env) {
  const { PIP_MEMORY_PROJECT_ID: projectId, PIP_MEMORY_DATABASE: database, PIP_MEMORY_CREDENTIALS: file } = env;
  if (!projectId && !database && !file) return null;
  if (!projectId || !database || !file) throw new Error('Set all three PIP_MEMORY settings together.');
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) || database !== 'pip-memory' ||
      database === env.FIRESTORE_DATABASE || !isAbsolute(file)) {
    throw new Error('Pip memory requires a valid project ID, its own pip-memory database and an absolute credential path.');
  }
  // The registration identifies the app making an FAQ request. Only the dedicated service account authorizes it.
  // Never borrow VIOLET NIGHT's ID or web key, even if a legacy standalone library has no app ID.
  const appId = env.PIP_FIREBASE_APP_ID;
  const game = env.FIREBASE_AUTH_APP_ID;
  if (appId && (!/^1:\d+:web:[\w-]+$/.test(appId) || projectId !== 'pip-the-bot-dbd88' ||
      (game && (appId === game || appId.split(':')[1] !== game.split(':')[1])))) {
    throw new Error('Use the separate PIP-THE-BOT web app in the same Firebase project.');
  }
  const credentials = await loadCredentials(file, projectId, env.FIREBASE_CREDENTIALS_FILE);
  return createPipLibrary(createFirestoreClient({
    projectId, database, credentials, appId,
    fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
  }), `projects/${projectId}/databases/${database}`);
}
