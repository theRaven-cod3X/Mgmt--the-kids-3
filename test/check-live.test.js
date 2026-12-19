// The outside check of the live sites, without the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSite } from '../scripts/check-live.mjs';

const headers = { 'strict-transport-security': 'x', 'content-security-policy': 'x', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const daysLeft = async () => 60;

test('a healthy site has nothing wrong', async () => {
  const fetchImpl = async () => new Response('{}', { headers });
  assert.deepEqual(await checkSite('site.example', { fetchImpl, daysLeft, json: true }), []);
});

test('a bad answer, a missing header, a dead site and an old certificate are all named', async () => {
  const { 'content-security-policy': _, ...fewer } = headers;
  const fetchImpl = async () => new Response('no', { status: 502, headers: fewer });
  assert.deepEqual(await checkSite('site.example', { fetchImpl, daysLeft: async () => 3 }),
    ['answers 502', 'lacks content-security-policy', 'certificate ends in 3 days']);
  const dead = async () => { throw new Error('refused'); };
  assert.deepEqual(await checkSite('site.example', { fetchImpl: dead, daysLeft: dead }),
    ['does not answer properly', 'certificate could not be checked']);
});
