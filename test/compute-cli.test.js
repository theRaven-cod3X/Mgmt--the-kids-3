// Real, separate operator processes. Only this test process has ephemeral
// demo keys. The little signer fixture shuttles bytes through a private socket.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { workshop } from '../scripts/compute-demo.mjs';
import { pipTopic } from '../public/pip-chat.js';

test('a requester, a worker and two reviewers hand off signed public packets across restarts', {
  skip: process.platform === 'win32' || !process.env.PATH || !process.execPath.startsWith('/') ? 'Unix operator CLI only' : false,
}, async t => {
  const { roster, signer } = workshop();
  const day = 86_400_000, now = Date.now();
  const directory = mkdtempSync(join(tmpdir(), 'pip-lab-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const root = join(directory, 'operators');
  mkdirSync(root, { mode: 0o700 });
  const utility = join(directory, 'fixture.cjs');
  writeFileSync(utility, '#!' + process.execPath + '\n' +
    "const conn = require('node:net').connect('sign.sock'); process.stdin.pipe(conn); conn.pipe(process.stdout);\n",
  { mode: 0o700 });
  const members = roster.map(m => ({ ...m, joinedAt: now - 80 * day, grantedAt: now - day, until: now + 90 * day }));
  if (new Date(now + 60000).getUTCMonth() !== new Date(now).getUTCMonth()) return t.skip('month closing');
  for (const { operator } of members) {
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
    t.after(() => service.close());
  }
  async function run(node, ...args) {
    const { stdout } = await promisify(execFile)(process.execPath, [resolve('scripts/pip-compute.mjs'), ...args], {
      env: { PIP_LAB_HOME: join(root, node), PIP_LAB_SIGNER: utility, PIP_LAB_NODE: node }, timeout: 15000,
    });
    return JSON.parse(stdout);
  }
  function packet(id, data) {
    const path = join(directory, id + '.json');
    writeFileSync(path, JSON.stringify(data));
    return path;
  }
  const requester = 'node-01';
  const ticket = await run(requester, 'request', '4');
  const { worker, reviewers } = ticket.order;
  const order = packet('ticket', ticket);
  await assert.rejects(run(reviewers[0], 'work', order, 'cpu'));
  const work = packet('result', await run(worker, 'work', order, 'cpu'));
  const votes = await Promise.all(reviewers.map(async node => packet(node, await run(node, 'review', work))));
  const { response, points } = await run(requester, 'settle', work, ...votes);
  assert.deepEqual(response, pipTopic('beep'));
  assert.equal(points[worker], '666');
  await assert.rejects(run(requester, 'settle', work, ...votes));
  assert.deepEqual((await run(requester, 'balance')).earned, points);
  for (const node of [worker, ...reviewers]) assert.equal(existsSync(join(root, node, 'pip-lab.sqlite')), false);
});
