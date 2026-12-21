import test from 'node:test';
import assert from 'node:assert/strict';
import { preparedQuestion } from '../public/pip-chat.js';
import { LAB_FAQ as PIP_FAQ } from '../server/compute/faq.js';
import {
  predictTopic, reviewedQueries, routerFromCounts, trainRouter, trainingBatch, validateRouter,
} from '../server/compute/training.js';

test('FAQ training uses fresh binary examples and the same integer reduction on each worker', () => {
  const { rows, classes, samples, width } = trainingBatch();
  assert.equal(classes, PIP_FAQ.length);
  assert.equal(rows.length, classes * samples * width);
  assert.ok(rows.every(n => n === 0 || n === 1));
  const counts = new Uint32Array(classes * width);
  rows.forEach((v, i) => { counts[Math.floor(i / (samples * width)) * width + i % width] += v; });
  const result = routerFromCounts(counts);
  assert.deepEqual(result, trainRouter());
  assert.ok(JSON.stringify(result).length < 16_384);
  rows.fill(0);
  assert.deepEqual(result, trainRouter());
  assert.throws(() => routerFromCounts(counts.slice(1)), /feature counts/);
  counts[0] = samples + 1;
  assert.throws(() => routerFromCounts(counts), /feature counts/);
});

test('the model routes additional reviewed phrases across all five topics and abstains on uncertain inputs', () => {
  const model = JSON.parse(JSON.stringify(trainRouter()));
  assert.ok(validateRouter(model));
  assert.ok(Object.isFrozen(reviewedQueries) && reviewedQueries.every(Object.isFrozen));
  assert.equal(new Set(reviewedQueries.map(q => q.question)).size, reviewedQueries.length);
  for (const { id, question } of PIP_FAQ) {
    const queries = reviewedQueries.filter(q => q.id === id);
    assert.ok(queries.length >= 3);
    assert.equal(predictTopic(model, question), id);
    for (const sample of queries) {
      assert.equal(preparedQuestion(sample.question)?.id, id);
      assert.equal(preparedQuestion(sample.question + ' I need help.'), undefined);
      assert.equal(predictTopic(model, sample.question), id);
      assert.equal(predictTopic(model, sample.question + ' I need help.'), null);
    }
  }
  for (const question of ['', 'Can I play music?', 'Does Beep play for my team?', 'I am scared.', 'Change my name.']) {
    assert.equal(predictTopic(model, question), null);
  }
  model.counts.fill(0);
  for (const sample of reviewedQueries) assert.equal(predictTopic(model, sample.question), null);
});

test('only a complete replayable model can pass, even if a small change preserves predictions', () => {
  const model = trainRouter();
  for (const other of [null, [], {}, { ...model, version: 2 }, { ...model, notes: '' },
    { ...model, counts: new Uint32Array(model.counts) }, { ...model, counts: model.counts.slice(1) },
    { ...model, counts: [...model.counts, 0] }]) assert.equal(validateRouter(other), false);
  for (const n of [null, '0', NaN, -1, -0, 0.1]) {
    const changed = structuredClone(model);
    changed.counts[0] = n;
    assert.equal(validateRouter(changed), false);
  }
  const similar = structuredClone(model);
  similar.counts[0]++;
  assert.ok(reviewedQueries.every(q => predictTopic(similar, q.question) === q.id));
  assert.equal(validateRouter(similar), false);
  assert.ok(validateRouter(model));
});
