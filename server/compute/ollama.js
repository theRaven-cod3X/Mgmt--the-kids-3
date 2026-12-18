// Operator-only inference on public exercises. The local runtime chooses CPU or GPU.
// A valid topic still has to pass the validator's separate correctness check.
import http from 'node:http';
import { PIP_FAQ } from '../../public/pip-chat.js';
import { reviewedQueries } from './training.js';

export const LOCAL_MODEL = 'qwen2.5:1.5b';
const topics = PIP_FAQ.map(({ id }) => id);
const examples = PIP_FAQ.map(({ id, question, answer }) => ({ topic: id, question, answer }));
const limit = 16 * 1024;

/** @param {string} question */
function requestBody(question) {
  return JSON.stringify({
    model: LOCAL_MODEL, stream: false,
    messages: [
      { role: 'system', content: 'Pick the single closest FAQ topic for the question. Return only the topic object.\n' + JSON.stringify(examples) },
      { role: 'user', content: question },
    ],
    format: {
      type: 'object', additionalProperties: false, required: ['topic'],
      properties: { topic: { type: 'string', enum: topics } },
    },
    options: { temperature: 0, num_ctx: 2048, num_predict: 32, num_thread: 2 },
  });
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Only a completed, constrained selection can leave this process. @param {unknown} data */
function selection(data) {
  if (!record(data) || data.model !== LOCAL_MODEL || data.done !== true || data.done_reason !== 'stop' ||
      'error' in data || 'tool_calls' in data || !record(data.message) || data.message.role !== 'assistant' ||
      'tool_calls' in data.message || typeof data.message.content !== 'string') return null;
  // Match the entire tiny schema, including rejecting duplicate keys and prose.
  const id = /^\s*\{\s*"topic"\s*:\s*"([a-z]+)"\s*\}\s*$/u.exec(data.message.content)?.[1];
  return id && topics.includes(id) ? id : null;
}

/** @param {number} queryIndex @param {string} model @returns {Promise<string>} */
export async function generateTopic(queryIndex, model) {
  if (model !== LOCAL_MODEL || !Number.isSafeInteger(queryIndex) || queryIndex < 0 || queryIndex >= reviewedQueries.length) {
    throw new Error('Unsupported local inference task.');
  }
  const body = requestBody(reviewedQueries[queryIndex].question);
  try {
    // A one-shot direct HTTP connection avoids environment proxies and redirect following.
    const response = await new Promise(/** @param {(r: http.IncomingMessage) => void} resolve */ (resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port: 11434, path: '/api/chat', method: 'POST', agent: false,
        signal: AbortSignal.timeout(60_000),
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
      }, resolve);
      req.on('error', reject);
      req.end(body);
    });
    try {
      if (response.statusCode !== 200 || !/^application\/json(?:;|$)/i.test(response.headers['content-type'] ?? '') ||
          response.headers['content-encoding'] || Number(response.headers['content-length']) > limit) throw new Error();
      /** @type {Buffer[]} */
      const chunks = [];
      let bytes = 0;
      for await (const chunk of response) {
        bytes += chunk.length;
        if (bytes > limit) throw new Error();
        chunks.push(chunk);
      }
      if (!response.complete) throw new Error();
      const id = selection(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
      if (id) return id;
    } finally { response.destroy(); }
  } catch {
    // Never propagate transport errors, prompts, model output or logs.
  }
  throw new Error('Local inference unavailable or invalid.');
}
