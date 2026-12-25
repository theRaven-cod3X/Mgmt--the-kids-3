// Pip's own small service, reached from this computer only. It writes no question and no answer anywhere.
import http from 'node:http';
import { newsAnswer, newsMenus, sampleAnswer, SAMPLE_JOBS } from './sample.js';
import { readScene, scenePlayer } from './scene.js';
import { TOPICS, QUESTION_MAX, answerFrom, cleanQuestion } from './answer.js';

const BODY_MAX = 8192;

/** @param {ReturnType<typeof import('./model.js').localModel>} model @param {string} name the model's file and checksum */
export function pipServer(model, name) {
  const play = scenePlayer(model.ask);
  // How long requests waited today (UTC), for the validator's daily report. Only seconds, and nothing on the disk.
  const waited = { day: 0, answer: 0, characters: 0 };
  const count = (/** @type {'answer' | 'characters'} */ job, /** @type {number} */ since) => { today()[job] += (performance.now() - since) / 1000; };
  const today = () => {
    const day = Math.floor(Date.now() / 86_400_000);
    if (waited.day !== day) Object.assign(waited, { day, answer: 0, characters: 0 });
    return waited;
  };
  return http.createServer(async (req, res) => {
    const reply = (/** @type {number} */ status, /** @type {unknown} */ body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(JSON.stringify(body));
    };
    try {
      // A web page open on this computer must not talk to Pip, also not under a name that points here.
      const port = req.socket.localPort;
      if (req.headers.origin !== undefined || ![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '')) return reply(403, { error: 'Only programs on this computer may ask.' });
      if (req.method === 'GET' && req.url === '/status') {
        const { day, answer, characters } = today();
        return reply(200, { model: await model.state(), name, answers: TOPICS.length, waited: { day, answer: Math.ceil(answer), characters: Math.ceil(characters) } });
      }
      if (req.method !== 'POST' || !['/ask', '/scene', '/sample'].includes(req.url ?? '')) return reply(404, { error: 'Not here.' });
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
      if (req.url === '/sample') { // the chain's question of the day, for dukat-wallet work
        const story = body?.job === 'story' && newsMenus(body.menus);
        if (!story && !SAMPLE_JOBS.includes(body?.job) || typeof body.seed !== 'string' || !/^[0-9a-f]{64}$/.test(body.seed)) return reply(400, { error: 'That is not a question of the day.' });
        try { return reply(200, { answer: await (story ? newsAnswer(model.ask, body.seed, body.menus) : sampleAnswer(model.ask, body.job, body.seed)) }); } catch { return reply(503, { error: 'The model rests or is busy.' }); }
      }
      if (req.url === '/scene') {
        const scene = readScene(body);
        if (!scene) return reply(400, { error: 'That is not a scene.' });
        // Without a move from the model, the game goes on by its own fixed rule. A model taught to pick Pip's answers has
        // not shown yet that it can play a character.
        if (model.taught) return reply(503, { error: 'This model plays no characters yet.' });
        let played;
        const since = performance.now();
        try { played = await play(scene); } catch { return reply(503, { error: 'The model rests or is busy.' }); } finally { count('characters', since); }
        return reply(200, { move: played.move, words: played.words });
      }
      const question = cleanQuestion(body?.question), language = typeof body?.language === 'string' ? body.language : 'en';
      if (!question || question.length > QUESTION_MAX) return reply(400, { error: `Ask in 1 to ${QUESTION_MAX} characters.` });
      const since = performance.now();
      const found = await answerFrom(question, language, model.pick);
      count('answer', since);
      reply(200, { ...found, model: ['model', 'nothing', 'unsure'].includes(found.by) ? name : null });
    } catch {
      if (!res.headersSent) reply(500, { error: 'Pip could not answer.' }); else res.destroy();
    }
  });
}
