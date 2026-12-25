// Pip's own small service, reached from this computer only. It writes no question and no answer anywhere.
import http from 'node:http';
import { TOPICS, QUESTION_MAX, answerFrom, cleanQuestion } from './answer.js';

const BODY_MAX = 4096;

/** @param {ReturnType<typeof import('./model.js').localModel>} model @param {string} name the model's file and checksum */
export function pipServer(model, name) {
  return http.createServer(async (req, res) => {
    const reply = (/** @type {number} */ status, /** @type {unknown} */ body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(JSON.stringify(body));
    };
    try {
      // A web page open on this computer must not talk to Pip, also not under a name that points here.
      const port = req.socket.localPort;
      if (req.headers.origin !== undefined || ![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '')) return reply(403, { error: 'Only programs on this computer may ask.' });
      if (req.method === 'GET' && req.url === '/status') return reply(200, { model: await model.state(), name, answers: TOPICS.length });
      if (req.method !== 'POST' || req.url !== '/ask') return reply(404, { error: 'Not here.' });
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return reply(415, { error: 'Send JSON.' });
      /** @type {Buffer[]} */
      const parts = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        if (size > BODY_MAX) { res.setHeader('connection', 'close'); return reply(413, { error: 'That is too long.' }); }
        parts.push(part);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return reply(400, { error: 'Send JSON.' }); }
      const question = cleanQuestion(body?.question), language = typeof body?.language === 'string' ? body.language : 'en';
      if (!question || question.length > QUESTION_MAX) return reply(400, { error: `Ask in 1 to ${QUESTION_MAX} characters.` });
      const found = await answerFrom(question, language, model.pick);
      reply(200, { ...found, model: ['model', 'nothing', 'unsure'].includes(found.by) ? name : null });
    } catch {
      if (!res.headersSent) reply(500, { error: 'Pip could not answer.' }); else res.destroy();
    }
  });
}
