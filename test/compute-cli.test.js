import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pipTopic } from '../public/pip-chat.js';
import { cliOptions, operators } from './support/compute-nodes.js';

test('a requester, a worker and two reviewers hand off signed public packets across restarts', cliOptions, async t => {
  const fixture = await operators(t, 'pip-compute.mjs');
  if (!fixture) return;
  const { root, run, packet } = fixture;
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
