// Each operator has a private directory. Only this test process ever has
// access to the disposable test signers. No keys reach the CLI or disk.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { workshop } from '../../scripts/compute-demo.mjs';

export const cliOptions = {
  skip: process.platform === 'win32' || !process.env.PATH || !process.execPath.startsWith('/') ? 'Unix operator CLI only' : false,
};

export async function operators(t, script) {
  const { roster, signer } = workshop();
  const day = 86_400_000, now = Date.now();
  // Leave a full minute for the CLI round trip before the UTC rollover expires its ticket.
  if (new Date(now + 60000).getUTCMonth() !== new Date(now).getUTCMonth()) return t.skip('month closing');
  const members = roster.map(m => ({ ...m, joinedAt: now - 80 * day, grantedAt: now - day, until: now + 90 * day }));
  const nodes = members.map(m => m.operator);
  const directory = mkdtempSync(join(realpathSync(tmpdir()), 'pip-lab-'));
  const services = [];
  t.after(() => {
    for (const service of services) service.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const root = join(directory, 'operators');
  const relay = join(directory, 'relay');
  mkdirSync(root, { mode: 0o700 });
  mkdirSync(relay, { mode: 0o700 });
  const utility = join(directory, 'fixture.cjs');
  writeFileSync(utility, '#!' + process.execPath + '\n' +
    "const conn = require('node:net').connect('sign.sock'); process.stdin.pipe(conn); conn.pipe(process.stdout);\n",
  { mode: 0o700 });
  for (const operator of nodes) {
    const home = join(root, operator);
    mkdirSync(home, { mode: 0o700 });
    writeFileSync(join(home, 'roster.json'), JSON.stringify(members));
    const service = createServer({ allowHalfOpen: true }, conn => {
      const chunks = [];
      conn.on('data', data => chunks.push(data));
      conn.on('end', () => conn.end(signer(operator, Buffer.concat(chunks))));
    });
    service.listen(join(home, 'sign.sock'));
    await once(service, 'listening');
    services.push(service);
  }
  const path = fileURLToPath(new URL('../../scripts/' + script, import.meta.url));
  async function invoke(env, args) {
    const { stdout } = await promisify(execFile)(process.execPath, [path, ...args], { env, timeout: 30000 });
    return JSON.parse(stdout);
  }
  function run(node, ...args) {
    return invoke({ PIP_LAB_HOME: join(root, node), PIP_LAB_NODE: node, PIP_LAB_SIGNER: utility, PIP_LIFE_RELAY: relay }, args);
  }
  function replica(genesis) {
    const home = join(directory, 'replica');
    mkdirSync(home, { mode: 0o700 });
    writeFileSync(join(home, 'roster.json'), JSON.stringify(members));
    writeFileSync(join(home, 'genesis.json'), JSON.stringify(genesis));
    return (...args) => invoke({ PIP_LAB_HOME: home, PIP_LAB_NODE: nodes[0] }, args);
  }
  function packet(id, data) {
    const file = join(directory, id + '.json');
    writeFileSync(file, JSON.stringify(data));
    return file;
  }
  return { nodes, root, relay, run, replica, packet };
}
