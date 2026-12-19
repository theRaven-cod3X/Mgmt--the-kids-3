// Shared, approved English FAQ entries only. Never accept a message, reply or player as a field or path.
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { PIP_FAQ } from '../public/pip-chat.js';
import { PIP_GAME_TIPS } from '../public/pip-game-tips.js';
import { createFirestoreClient } from './firestore-rest.js';

const ids = new Set(['name', 'beep', 'rules', 'teams', 'life']);
const entries = new Map(PIP_FAQ.filter(({ id }) => ids.has(id)).map(({ id, question, answer, next }) =>
  [id, Object.freeze({ id, question, answer, next })]));

// Only the operator's seed command uses these four additional entries. The talk corners still serve
// their answers locally. Keep separate IDs so the next question stays within the same talk corner.
/** @param {string} source @param {string} id @param {string} next */
function talkCopy(source, id, next) {
  const entry = entries.get(source);
  if (!entry) throw new Error('Missing reviewed Pip question.');
  return { id, question: entry.question, answer: entry.answer, next };
}
const reviewed = [
  ...entries.values(),
  talkCopy('name', 'kids-name', 'kids-music'),
  { id: 'kids-music', question: 'Can we make music?', answer: 'Yes! Tap a rhythm on the table. Can someone beside you tap it back?', next: 'kids-name' },
  talkCopy('name', 'teens-name', 'teens-life'),
  talkCopy('life', 'teens-life', 'teens-name'),
].map(entry => Object.freeze({ schema: 1, ...entry }));
export const PIP_SEED_IDS = Object.freeze(reviewed.map(entry => entry.id));
// Only the opt-in operator seed may create guide records. Never add them to the
// chat lookup, automatic remember path or narrator suggestion vocabulary.
const withGames = [...reviewed, ...PIP_GAME_TIPS.map(({ id, question, answer, next }) =>
  Object.freeze({ schema: 1, id, question, answer, next }))];
export const PIP_EXTENDED_SEED_IDS = Object.freeze(withGames.map(entry => entry.id));
export const PIP_SEED_PROJECT = 'pip-the-bot-dbd88';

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
      const path = `faq/${entry.id}`;
      saved.set(id, client.get(path).then(doc => {
        // Public questions may fill a missing record, never overwrite edits or a concurrent seed.
        if (doc === null) return client.commit([{ path, set: { schema: 1, ...entry }, exists: false }]);
      }).catch(() => {
        saved.delete(id);
        throw new Error('Pip memory could not save the FAQ.');
      }));
    }
    return saved.get(id);
  }

  // The narrator can rotate a single suggestion per adult topic. Only these IDs can cross
  // the database boundary. The original answers and the separate talk corners never change.
  /** @param {string} id */
  async function suggest(id) {
    if (!entries.has(id)) return null;
    try {
      const doc = await client.get(`suggestions/${id}`);
      const next = doc?.data?.next;
      if (typeof next !== 'string' || next === id || !entries.has(next)) return null;
      return isDeepStrictEqual(doc, { id, data: { schema: 1, id, next } }) ? next : null;
    } catch {
      throw new Error('Pip memory could not read the suggestion.');
    }
  }

  /** @param {string} id @param {string} next */
  async function narrate(id, next) {
    if (!entries.has(id) || !entries.has(next) || id === next) return;
    if (await suggest(id) === next) return;
    try {
      await client.commit([{ path: `suggestions/${id}`, set: { schema: 1, id, next } }]);
    } catch {
      throw new Error('Pip memory could not save the suggestion.');
    }
  }

  // Stop the whole seed on a mismatched record. Stage only missing entries
  // and create them atomically, guarded even when another operator wins a race after the reads.
  /** @param {typeof reviewed} selection */
  async function missingEntries(selection) {
    const missing = [];
    for (const data of selection) {
      const path = `faq/${data.id}`;
      const doc = await client.get(path).catch(() => { throw new Error('Could not verify the reviewed FAQs.'); });
      if (doc === null) missing.push({ path, set: data, exists: false });
      else if (!isDeepStrictEqual(doc, { id: data.id, data })) {
        throw new Error(`The existing record at ${path} differs from its reviewed text. No replacement is allowed.`);
      }
    }
    return missing;
  }
  /** @param {{ apply?: boolean, includeGames?: boolean }} [options] */
  async function seed({ apply = false, includeGames = false } = {}) {
    if (expectedDatabase !== `projects/${PIP_SEED_PROJECT}/databases/pip-memory`) {
      throw new Error('Only the dedicated Pip database can receive the reviewed FAQs.');
    }
    const selection = includeGames === true ? withGames : reviewed;
    const missing = await missingEntries(selection);
    if (apply !== true || missing.length === 0) return { missing: missing.length, created: 0 };
    try { await client.commit(missing); }
    catch { throw new Error('Could not confirm FAQ creation. Check for concurrent changes before retrying.'); }
    if ((await missingEntries(selection)).length) throw new Error('FAQ verification after creation failed.');
    return { missing: 0, created: missing.length };
  }
  return { lookup, remember, suggest, narrate, seed };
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
  if (appId && (!/^1:\d+:web:[\w-]+$/.test(appId) || projectId !== PIP_SEED_PROJECT ||
      (game && (appId === game || appId.split(':')[1] !== game.split(':')[1])))) {
    throw new Error('Use the separate PIP-THE-BOT web app in the same Firebase project.');
  }
  const credentials = await loadCredentials(file, projectId, env.FIREBASE_CREDENTIALS_FILE);
  return createPipLibrary(createFirestoreClient({
    projectId, database, credentials, appId,
    fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
  }), `projects/${projectId}/databases/${database}`);
}
