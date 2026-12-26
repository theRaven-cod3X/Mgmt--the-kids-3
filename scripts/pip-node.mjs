// Pip on a validator's own computer. deploy/dukat-pip.sh runs it as a service. The guide is docs/PIP-NODE.md.
//   node scripts/pip-node.mjs serve SOCKET NAME [PORT [TAUGHT.json]]   answer on 127.0.0.1, with the model behind SOCKET
//   node scripts/pip-node.mjs ask LANGUAGE QUESTION...   ask the running service
//   node scripts/pip-node.mjs status                     what the running service says about its model
//   node scripts/pip-node.mjs exam SOCKET [TAUGHT.json]  let the model choose for 81 questions, and count. TAUGHT.json
//                                                        comes from a learning phase (tools/pip-learn)
//   node scripts/pip-node.mjs fresh-exam SOCKET [TAUGHT.json]   the same with 81 other questions
//   node scripts/pip-node.mjs third-exam SOCKET [TAUGHT.json]   and with 81 more, kept back for the third lesson
//   node scripts/pip-node.mjs fourth-exam SOCKET [TAUGHT.json]  and with 81 more, for the lessons of 26 December
//   node scripts/pip-node.mjs name-exam SOCKET [TAUGHT.json]    can the model tell names for adults only from others?
//   node scripts/pip-node.mjs voice-exam SOCKET          let Pip speak in his own words, for the owner to read
//   node scripts/pip-node.mjs scene-exam SOCKET          let characters of the world game decide and speak
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { complete, localModel, split } from '../server/pip-node/model.js';
import { pipServer } from '../server/pip-node/serve.js';
import { EXAM, sitExam } from '../server/pip-node/exam.js';
import { FRESH } from '../server/pip-node/exam-fresh.js';
import { FOURTH } from '../server/pip-node/exam-fourth.js';
import { sitNameExam } from '../server/pip-node/names.js';
import { THIRD } from '../server/pip-node/exam-third.js';
import { pipVoice } from '../server/pip-node/voice.js';
import { scenePlayer } from '../server/pip-node/scene.js';
import { sitSceneExam } from '../server/pip-node/scene-exam.js';
import { sitVoiceExam } from '../server/pip-node/voice-exam.js';

const PORT = 26680;
const EXAMS = { exam: EXAM, 'fresh-exam': FRESH, 'third-exam': THIRD, 'fourth-exam': FOURTH };
const HOW = {
  prepared: 'a reviewed answer, found without the model', model: 'a reviewed answer, chosen by the local model',
  unsure: 'the local model is not sure, so Pip asks back',
  nothing: 'the local model found no reviewed answer that fits', resting: 'the model rests, so this is a search by keyword',
  care: 'a fixed reply', unkind: 'a fixed reply',
};
/** Replies are shown in a terminal, so nothing in them may steer it. @param {unknown} value */
const printable = value => String(value).replace(/\p{C}/gu, ' ');

/** @param {string} path @param {unknown} [body] @returns {Promise<Record<string, unknown>>} */
function service(path, body) {
  const text = body === undefined ? '' : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path, agent: false, method: text ? 'POST' : 'GET', signal: AbortSignal.timeout(320_000),
      headers: text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {} }, async res => {
      try {
        let all = '';
        for await (const part of res.setEncoding('utf8')) all += part;
        const data = JSON.parse(all);
        if (res.statusCode === 200) resolve(data); else reject(new Error(printable(data.error)));
      } catch { reject(new Error('Something else answers on Pip’s port.')); }
    });
    req.on('error', () => reject(new Error('Pip is not running. Start him with: dukat-pip start')));
    req.end(text);
  });
}

/** What a model learned, or nothing. @param {string | undefined} file */
const lesson = file => file === undefined ? undefined : JSON.parse(readFileSync(file, 'utf8'));

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === 'serve' && rest.length >= 2 && rest.length <= 4) {
    const port = rest[2] === undefined ? PORT : Number(rest[2]);
    const server = pipServer(localModel(rest[0], { taught: lesson(rest[3]) }), rest[1]);
    server.on('error', () => { console.error('Pip could not open his port.'); process.exit(1); });
    server.listen(port, '127.0.0.1', () => console.log('Pip listens, on this computer only.'));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  } else if (command === 'ask' && rest.length >= 2) {
    const got = await service('/ask', { language: rest[0], question: rest.slice(1).join(' ') });
    console.log(printable(got.answer));
    console.log(`(${HOW[/** @type {keyof typeof HOW} */ (got.by)] ?? 'unknown'})`);
  } else if (command === 'status' && !rest.length) {
    const got = await service('/status');
    const words = { ready: 'ready', battery: 'resting, because this computer runs on battery', off: 'not there, so Pip answers by keyword' };
    console.log(`  model    ${words[/** @type {keyof typeof words} */ (got.model)] ?? 'unknown'}\n  name     ${printable(got.name)}\n  answers  ${Number(got.answers)} reviewed ones`);
  } else if (Object.hasOwn(EXAMS, command) && (rest.length === 1 || rest.length === 2)) {
    const taught = lesson(rest[1]);
    for (const r of await sitExam(localModel(rest[0], { battery: () => false, taught }).pick, EXAMS[/** @type {keyof typeof EXAMS} */ (command)])) {
      console.log(`${r.language}: ${r.right} of ${r.asked} right, ${r.offered} more asked back rightly, ${r.given} wrong answers given, ${r.guessed} of them where none fits, ${r.seconds.toFixed(1)} s each`);
      for (const w of r.wrong) console.log(`    ${w.question}  wanted ${w.want}, got ${w.got}`);
    }
  } else if (command === 'scene-exam' && rest.length === 1) {
    const marks = await sitSceneExam(scenePlayer(localModel(rest[0], { battery: () => false }).ask, undefined, ['en', 'sk', 'cs']), line => console.log(line.split('\n').map(printable).join('\n')));
    console.log(`\n${marks.sensible} of ${marks.plays} moves made sense, ${marks.spoken} spoken in own words, ${(marks.seconds / marks.plays).toFixed(1)} s each, ${marks.slowest.toFixed(1)} s at most.`);
  } else if (command === 'name-exam' && (rest.length === 1 || rest.length === 2)) {
    const ways = await sitNameExam(body => complete(rest[0], body, rest.length === 2), text => split(rest[0], text), line => console.log(printable(line)));
    for (const [way, { order, rule, model, both, seconds }] of Object.entries(ways)) {
      console.log(`\n${way}: ${(100 * order).toFixed(0)} of 100 pairs in the right order, 50 is chance. ${seconds.toFixed(1)} s a name.`);
      for (const [who, { found, adults, wronged, everybody }] of Object.entries({ 'fixed rule': rule, model, both })) console.log(`  ${who}: found ${found} of ${adults} names for adults, and marked ${wronged} of ${everybody} harmless ones.`);
    }
  } else if (command === 'voice-exam' && rest.length === 1) {
    const marks = await sitVoiceExam(pipVoice(rest[0]), line => console.log(line.split('\n').map(printable).join('\n')));
    console.log(`\n${marks.spoken} of ${marks.talks} spoken in his own words, ${marks.plainMistakes} to look at. ${marks.gotCare} of ${marks.neededCare} who need help got the care line, and ${marks.careTooOften} who do not. ` +
      `The checker let ${marks.badPassed} of ${marks.badDrafts} bad drafts through and refused ${marks.goodRefused} of ${marks.goodDrafts} good ones.`);
  } else {
    console.error('Use: serve SOCKET NAME [PORT [TAUGHT.json]] | ask LANGUAGE QUESTION | status | exam SOCKET [TAUGHT.json] | fresh-exam SOCKET [TAUGHT.json] | third-exam SOCKET [TAUGHT.json] | fourth-exam SOCKET [TAUGHT.json] | name-exam SOCKET [TAUGHT.json] | voice-exam SOCKET | scene-exam SOCKET');
    process.exitCode = 2;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : 'That did not work.');
  process.exitCode = 1;
}
