// Fixed English examples for a small nearest-centroid FAQ classifier. No
// training input, weights or labels come from players or chat history.
import { PIP_FAQ } from '../../public/pip-chat.js';

/** @type {Record<string, string[]>} */
const examples = {
  name: ['Introduce yourself, Pip.', 'What is your name?', 'What can I call you?', 'Can I call you Pip?', 'Where is Pip from?'],
  beep: ['Who is my opponent?', 'How does Beep bet?', 'Tell me about Beep.', 'What does Beep do?', 'Who bets against me?'],
  rules: ['How do I start a game?', 'Explain how to play.', 'How do I make a prophecy?', 'What are the steps to play?', 'How do I draw and predict?'],
  teams: ['Which team colours are there?', 'How do teams score?', 'How does my team win?', 'What colours can I choose?', 'Explain the teams.'],
  life: ['When does a cell survive?', 'How many neighbours bring a cell to life?', 'When is a cell born?', 'How do live cells survive?', 'Explain the neighbours rule.'],
};

// The vocabulary and training matrix ignore these questions. Their labels
// are public, so correct classification alone cannot prove GPU execution.
/** @type {Record<string, string[]>} */
const heldOut = {
  name: ['Can you introduce yourself?', 'Pip, what is your name?', 'What should I call you?'],
  beep: ['Is Beep my opponent?', 'How does Beep choose a bet?', 'What is Beep’s role?'],
  rules: ['How can I play a game?', 'How do I start to play?', 'How do I draw and make a prophecy?'],
  teams: ['What are the team colours?', 'How can my team score?', 'Which colours do teams use?'],
  life: ['How many neighbours does a cell need?', 'When can a cell survive?', 'How is a new cell born?'],
};
export const reviewedQueries = Object.freeze(PIP_FAQ.flatMap(({ id }) =>
  heldOut[id].map(question => Object.freeze({ id, question }))));
const training = PIP_FAQ.map(({ id, question }) => [question, ...examples[id]]);
const samples = training[0].length;
const classes = training.length;
if (training.some(row => row.length !== samples)) throw new Error('Unbalanced FAQ training set.');

const stop = new Set('the this are how does can what whats where when which who tell about for and you your'.split(' '));
/** @param {string} question */
function terms(question) {
  return new Set((question.toLowerCase().replace(/['’]s\b/g, '').match(/[a-z]{3,}/g) ?? []).filter(word => !stop.has(word)));
}
const vocabulary = [...new Set(training.flatMap(group => group.flatMap(question => [...terms(question)])))].sort();
const width = vocabulary.length;

// Row-major [class, sample, feature]. Both the CPU and GPU reduce the
// sample axis with integer addition, so independent results agree exactly.
export function trainingBatch() {
  const rows = new Uint32Array(classes * samples * width);
  training.forEach((group, c) => group.forEach((question, s) => {
    const features = terms(question);
    vocabulary.forEach((term, f) => { if (features.has(term)) rows[(c * samples + s) * width + f] = 1; });
  }));
  return { rows, classes, samples, width };
}

/** @param {Uint32Array} counts */
export function routerFromCounts(counts) {
  if (!(counts instanceof Uint32Array) || counts.length !== classes * width || counts.some(n => n > samples)) {
    throw new Error('Invalid FAQ feature counts.');
  }
  return { version: 1, counts: Array.from(counts) };
}

export function trainRouter() {
  const { rows } = trainingBatch();
  const counts = new Uint32Array(classes * width);
  for (let c = 0; c < classes; c++) {
    for (let s = 0; s < samples; s++) {
      for (let f = 0; f < width; f++) counts[c * width + f] += rows[(c * samples + s) * width + f];
    }
  }
  return routerFromCounts(counts);
}

/** Cosine similarity to the mean feature vector for each FAQ. Abstain on
 * weak or ambiguous matches. @param {ReturnType<typeof trainRouter>} model @param {string} question */
function classify(model, question) {
  const features = terms(question);
  if (!features.size) return null;
  let best = 0, second = 0, label = null;
  for (let c = 0; c < classes; c++) {
    let dot = 0, norm = 0;
    for (let f = 0; f < width; f++) {
      const n = model.counts[c * width + f];
      if (features.has(vocabulary[f])) dot += n;
      norm += n * n;
    }
    const score = norm ? dot / Math.sqrt(norm * features.size) : 0;
    if (score > best) { second = best; best = score; label = PIP_FAQ[c].id; }
    else second = Math.max(second, score);
  }
  return best >= 0.25 && best > second * 1.5 ? label : null;
}

// A predicted label alone can never authorize a reply. Limit this experiment
// to whole approved questions, so a longer request for help always falls through.
/** @param {ReturnType<typeof trainRouter>} model @param {string} question */
export function predictTopic(model, question) {
  const sample = reviewedQueries.find(q => q.question === question) ?? PIP_FAQ.find(q => q.question === question);
  if (!sample) return null;
  const topic = classify(model, question);
  return topic === sample.id ? topic : null;
}

/** Check a parsed JSON result against the complete reference fit, not just
 * accuracy on a few examples. @param {unknown} value */
export function validateRouter(value) {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).length !== 2 || !('version' in value) || value.version !== 1 || !('counts' in value) ||
      !Array.isArray(value.counts) || value.counts.length !== classes * width ||
      Object.keys(value.counts).length !== classes * width) return false;
  const counts = value.counts;
  const model = trainRouter();
  if (!model.counts.every((n, i) => Object.is(n, counts[i]))) return false;
  return reviewedQueries.every(q => classify(model, q.question) === q.id) &&
    ['How do I change the music?', 'Where can I find the gallery?', 'Can you help me?'].every(q => classify(model, q) === null);
}
