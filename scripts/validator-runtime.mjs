// Operator-only I/O shared by the compute lab and the Life chain workshop.
// Neither the public server nor a peer chooses the journal or signing adapter.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { isAbsolute, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

/** Read a single bounded regular JSON file. @param {string} path @param {number} [maxBytes] @returns {unknown} */
export function load(path, maxBytes = 65536) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('Invalid size limit.');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('Invalid operator file.');
    const data = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < stat.size) {
      const n = readSync(fd, data, offset, stat.size - offset, null);
      if (!n) throw new Error('Incomplete file.');
      offset += n;
    }
    if (fstatSync(fd).size !== stat.size) throw new Error('File changed during read.');
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  } finally { closeSync(fd); }
}

/** @param {string} dir */
function privateHome(dir) {
  if (!isAbsolute(dir) || realpathSync(dir) !== dir ||
      (dir + sep).startsWith(realpathSync(fileURLToPath(new URL('../', import.meta.url))) + sep)) {
    throw new Error('Use an absolute operator directory outside the checkout.');
  }
  const home = lstatSync(dir);
  if (!home.isDirectory() || (home.mode & 0o077) || home.uid !== process.getuid?.()) {
    throw new Error('Operator directory must be private.');
  }
}

export function operatorRuntime() {
  const { PIP_LAB_HOME: dir, PIP_LAB_NODE: me, PIP_LAB_SIGNER: tool } = process.env;
  if (!dir || !me || !/^node-(?:0[1-9]|[1-9][0-9])$/.test(me)) throw new Error('Operator configuration required.');
  privateHome(dir);
  const roster = load(join(dir, 'roster.json'));
  // The caller validates the pinned snapshot for the relevant block time.
  // Never pass paths, environment or arguments from the packet to the signer.
  /** @type {import('../server/compute/committee.js').Signer} */
  const sign = (who, bytes) => {
    if (who !== me || !tool || !isAbsolute(tool)) throw new Error('No matching operator signer.');
    const signature = execFileSync(tool, [], {
      timeout: 30000, maxBuffer: 1024, cwd: dir, input: bytes,
      env: {}, stdio: ['pipe', 'pipe', 'ignore'], shell: false,
    });
    if (signature.length !== 64) throw new Error('Invalid signer response.');
    return signature;
  };
  return { dir, me, roster, sign };
}

/** @param {string} dir @param {'pip-lab.sqlite'|'life-chain.sqlite'} name @param {{readOnly?:boolean}} [options] */
export function openJournal(dir, name, { readOnly = false } = {}) {
  if (name !== 'pip-lab.sqlite' && name !== 'life-chain.sqlite') throw new Error('Unknown journal.');
  privateHome(dir);
  const path = join(dir, name);
  for (const suffix of ['', '-journal', '-shm', '-wal']) {
    const file = lstatSync(path + suffix, { throwIfNoEntry: false });
    if (file && (!file.isFile() || file.nlink !== 1 || (file.mode & 0o077) || file.uid !== process.getuid?.())) {
      throw new Error('Journal must be a private operator file.');
    }
  }
  // A diagnostic must fail on an absent journal, never initialize one.
  if (readOnly) return new DatabaseSync(path, { readOnly: true });
  // Create with private permissions even if called outside the CLI's strict umask.
  const fd = openSync(path, constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600);
  closeSync(fd);
  return new DatabaseSync(path);
}
