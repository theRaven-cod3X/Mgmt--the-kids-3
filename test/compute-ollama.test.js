import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { LAB_FAQ as PIP_FAQ } from '../server/compute/faq.js';
import { reviewedQueries } from '../server/compute/training.js';
import { generateTopic, LOCAL_MODEL } from '../server/compute/ollama.js';

const failure = { message: 'Local inference unavailable or invalid.' };
const answer = (content = '{"topic":"life"}') => ({
  model: LOCAL_MODEL, done: true, done_reason: 'stop', message: { role: 'assistant', content },
});

// Exercise real HTTP framing on a random loopback port. A test cannot reach a running model.
async function fixture(t, respond) {
  const calls = [];
  const server = http.createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const parts = [];
    for await (const part of req) parts.push(part);
    respond(res, JSON.parse(Buffer.concat(parts).toString('utf8')));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const request = http.request;
  t.mock.method(http, 'request', (options, callback) => {
    calls.push(options);
    return request({ ...options, hostname: '127.0.0.1', port: server.address().port }, callback);
  });
  return calls;
}

test('operator inference rejects unknown tasks and cloud or unapproved models before opening a socket', async t => {
  const probe = t.mock.method(http, 'request', () => { throw new Error('unexpected network request'); });
  const denied = { message: 'Unsupported local inference task.' };
  for (const index of [-1, 0.5, '0', NaN, {}, null, reviewedQueries.length, 'say something private']) {
    await assert.rejects(generateTopic(index, LOCAL_MODEL), denied);
  }
  for (const model of [null, {}, LOCAL_MODEL + '-cloud', 'other', 'http://example.invalid']) {
    await assert.rejects(generateTopic(0, model), denied);
  }
  assert.equal(probe.mock.callCount(), 0);
});

test('operator inference sends exactly one reviewed question, no expected result, tools or visitor text', async t => {
  const requests = [];
  const calls = await fixture(t, (res, body) => {
    requests.push(body);
    const topic = PIP_FAQ[requests.length - 1].id;
    res.end(JSON.stringify(answer(' { "topic" : "' + topic + '" }\n')));
  });
  // All five IDs pass the transport boundary even for one question. Validation of the answer belongs to the reviewer.
  for (const { id } of PIP_FAQ) assert.equal(await generateTopic(0, LOCAL_MODEL), id);
  assert.equal(calls.length, 5);
  for (const call of calls) {
    assert.equal(call.hostname, '127.0.0.1');
    assert.equal(call.port, 11434);
    assert.equal(call.agent, false);
    assert.equal(call.path, '/api/chat');
    assert.equal(call.method, 'POST');
    assert.deepEqual(Object.keys(call.headers).sort(), ['content-length', 'content-type']);
    assert.ok(call.signal instanceof AbortSignal);
  }
  for (const body of requests) {
    assert.deepEqual(Object.keys(body).sort(), ['format', 'messages', 'model', 'options', 'stream']);
    assert.equal(body.model, 'qwen2.5:1.5b');
    assert.equal(body.stream, false);
    assert.equal(body.options.num_predict, 32);
    assert.equal(body.options.num_thread, 2);
    assert.deepEqual(body.format.properties.topic.enum, PIP_FAQ.map(item => item.id));
    assert.deepEqual(body.messages.slice(1), [{ role: 'user', content: reviewedQueries[0].question }]);
    assert.deepEqual(JSON.parse(body.messages[0].content.split('\n')[1]),
      PIP_FAQ.map(({ id, question, answer }) => ({ topic: id, question, answer })));
  }
});

test('operator inference rejects malformed, unfinished or unconstrained replies without echoing content', async t => {
  const queue = [
    null, {}, { ...answer(), error: 'private' }, { ...answer(), model: 'other' },
    { ...answer(), done: false }, { ...answer(), done_reason: 'length' },
    { ...answer(), message: { ...answer().message, role: 'user' } },
    { ...answer(), message: { ...answer().message, tool_calls: [{}] } },
    answer('{"topic":"private"}'), answer('{"topic":"life","topic":"beep"}'),
    answer('{"topic":"life","extra":false}'), answer('{"topic":"life"} prose'), answer({ topic: 'name' }),
  ];
  const expectedCalls = queue.length;
  const calls = await fixture(t, res => res.end(JSON.stringify(queue.shift())));
  for (let i = 0; i < expectedCalls; i++) await assert.rejects(generateTopic(0, LOCAL_MODEL), failure);
  assert.equal(calls.length, expectedCalls);
});

test('operator inference refuses redirects, large streams, partial bodies, bad JSON and timeouts', async t => {
  const valid = JSON.stringify(answer());
  const queue = [
    res => res.writeHead(307, { location: '/elsewhere' }).end(valid),
    res => res.writeHead(500).end(valid),
    res => res.writeHead(200, { 'content-type': 'text/plain' }).end(valid),
    res => res.end(valid + ' '.repeat(17_000)),
    res => { res.write(' '.repeat(10_000)); res.end(' '.repeat(10_000) + valid); },
    res => { res.writeHead(200, { 'content-length': valid.length + 2 }); res.write(valid); setImmediate(() => res.destroy()); },
    res => res.end('{'),
    res => { res.write(valid); }, // Leave the connection open until the worker aborts it.
  ];
  const expectedCalls = queue.length;
  const calls = await fixture(t, res => queue.shift()?.(res));
  for (let i = 1; i < expectedCalls; i++) await assert.rejects(generateTopic(0, LOCAL_MODEL), failure);
  const timeout = AbortSignal.timeout;
  const timer = t.mock.method(AbortSignal, 'timeout', () => timeout(100));
  await assert.rejects(generateTopic(0, LOCAL_MODEL), failure);
  assert.equal(timer.mock.calls[0].arguments[0], 60_000);
  assert.equal(calls.length, expectedCalls);
});
