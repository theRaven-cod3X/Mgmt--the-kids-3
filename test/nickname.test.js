// Nicknames: the shared rules, the server's check (with ChatGPT when switched on), and approvals for public names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adultName, checkNickname, rudeText, safeNickname, suggestNickname } from '../public/nickname.js';
import { handleFor, leaderboardHandle, safePlayerNumber } from '../public/handle.js';
import { createNicknameAi, createNicknameGate, nicknamePrompt } from '../server/nickname.js';
import { NAMES } from '../server/pip-node/exam-names.js';
import { createServer } from '../server/server.js';

test('the rules block rude, disguised and pretend names, and let friendly or made-up ones through', () => {
  for (const name of ['fuck', 'F u c k', 'fuuuuck', 'f.u.c.k', 'Fvck', 'sh1t', 'B1tch', 'kurva', 'kokot', 'píča', 'hovno', 'Arschloch', 'hijo de puta', 'Сука', 'хуй', 'putain', 'cazzo', 'ass', 'nazi', '1488', 'kys', '傻逼', '씨발', 'madarchod', 'S E X', 'N1gg3r']) {
    assert.equal(checkNickname(name).reason, 'rude', name);
  }
  for (const name of ['Beep', 'Pip', 'admin', 'Beep Official', 'PIP the Bot LLM', 'PIPtheBotLLM', 'PIP-the-Bot-LLM',
    'R.P.T.P', 'rptp', 'R. P. T. P.', 'R.P.T.P 🙏❤️', 'ＲＰＴＰ', 'RTPP', 'Violet Night', 'Violent Night', 'Silent Night X']) assert.equal(checkNickname(name).reason, 'reserved', name);
  for (const name of ['Robin', 'Ada Lovelace', 'Cassandra', 'Sussex Fan', 'Peacock', 'Scunthorpe', 'Therapist Tom', 'Grasshopper', 'Arsenal', 'Matsushita', 'Picasso', 'Merdeka', 'Suka Kucing', 'Nazir', 'xQ7vTz9', 'Kočka Míša', 'Пётр', '王小明', 'さくら', '김민준', 'राहुल']) {
    assert.equal(checkNickname(name).ok, true, name);
  }
  assert.equal(checkNickname('x').reason, 'short');
  assert.deepEqual(checkNickname('  '), { ok: true, name: '', reason: null }, 'no nickname is fine: it stays private');
  assert.equal(checkNickname('Ada‮\u0000 ').name, 'Ada', 'hidden and direction-changing characters are dropped');
  for (let i = 0; i < 50; i++) assert.equal(checkNickname(suggestNickname()).ok, true);
});

test('names of worlds for drugs and stripping are for adults, and harmless ones that sound alike are not', () => {
  for (const name of ['Cocaine Coast', 'C0caine Coast', 'C o c a i n e', 'Kokaínový breh', 'Heroinhafen', 'Heroïnebaai', 'Strip Club Island', 'Nahé striptérky', 'Meztelen sztriptíz', 'Героиновый залив', 'Героїнова затока', 'Κοκαΐνη',
    'ساحل الكوكايين', 'חוף הקוקאין', 'جزیره ماری\u200cجوانا', 'कोकीन तट', 'কোকেন উপকূল', 'Đảo Cần Sa', 'หาดโคเคน', '可卡因海岸', 'コカイン海岸', '코카인 해안', 'Kurva hora']) assert.ok(adultName(name), name);
  for (const name of ['Heroine Harbour', 'Isla de la Heroína', 'Остров героини', 'Bare Hill', 'Strip Mine', 'Coconut Bay', 'Mleczna Droga', 'Huumorisaari', 'Phasis River', 'Hydrogen Lake', 'नाग द्वीप', 'नंगा पर्वत', 'ヌードル島', 'Can Sa', 'Bangi', '']) assert.ok(!adultName(name), name);
  for (const { everybody } of Object.values(NAMES)) for (const name of everybody) assert.ok(!adultName(name), name);
  assert.ok(checkNickname('Cocoa').ok && !rudeText('Is heroine a drug?') && !rudeText('What is cannabis?'), 'nicknames and questions keep their own rule');
});

test('the gate signs approvals, and asks ChatGPT once per name when it is switched on', async () => {
  const plain = createNicknameGate({ secret: 's' });
  const ok = await plain.check(' Ada  Lovelace ');
  assert.deepEqual([ok.ok, ok.name, ok.checkedBy], [true, 'Ada Lovelace', 'rules']);
  assert.equal(plain.approved('Ada Lovelace', ok.token), 'Ada Lovelace');
  assert.equal(plain.approved('Ada Lovelaces', ok.token), null, 'an approval is for one name');
  assert.equal(plain.approved('Ada Lovelace', ok.token.slice(1) + 'x'), null);
  assert.equal(createNicknameGate({ secret: 'other' }).approved('Ada Lovelace', ok.token), null, 'and from this server only');
  const rude = await plain.check('kurva');
  assert.equal(rude.ok, false);
  assert.equal(checkNickname(rude.suggestion).ok, true, 'a friendly suggestion comes with the refusal');
  assert.equal((await plain.check('')).reason, 'empty');

  const asked = [];
  const ai = async (name) => { asked.push(name); if (name === 'Sneaky Word') return { ok: false, suggestion: 'Sunny Star' }; if (name === 'Odd One') return { ok: false, suggestion: 'kurva' }; if (name === 'Boom') throw new Error('down'); return { ok: true }; };
  const gate = createNicknameGate({ ai, secret: 's' });
  assert.deepEqual(await gate.check('Sneaky Word'), { ok: false, reason: 'rude', suggestion: 'Sunny Star', checkedBy: 'ai' });
  for (const name of ['R.P.T.P', 'pipthebotllm']) {
    assert.equal((await gate.check(name)).reason, 'reserved');
    assert.ok(!asked.includes(name), 'reserved names stay local');
  }
  await gate.check('Sneaky Word');
  assert.equal(asked.filter((n) => n === 'Sneaky Word').length, 1, 'ChatGPT is asked once per name');
  const odd = await gate.check('Odd One');
  assert.notEqual(odd.suggestion, 'kurva', "a suggestion that fails the rules is replaced");
  assert.equal((await gate.check('Boom')).checkedBy, 'rules', 'when ChatGPT fails, the rules decide');
  assert.equal((await gate.check('kokot')).reason, 'rude');
  assert.equal(asked.includes('kokot'), false, 'the rules answer first, without asking ChatGPT');
});

test('contact details never reach the nickname reviewer or receive public approvals', async () => {
  const reviewed = [];
  const gate = createNicknameGate({ ai: async name => { reviewed.push(name); return { ok: true, suggestion: null }; } });
  for (const text of [
    'owl@example.test', 'owl＠example.test', 'owl﹫example.test', 'owl[at]example',
    'www.example.test', 'https://x.test', 'owl' + 'x'.repeat(20) + '@x.test',
    '+000 000-0000', '۱۲٣-٤٥٦-٧٨٩', '１２３４５６７', '000.000.000',
    '1234abcd1234abcd', '0xaaaaaaaaaaaaaaa', 'cosmos1aaaaaaaaaaa',
  ]) {
    assert.equal(checkNickname(text).reason, 'contact');
    assert.equal(safeNickname(text), null);
    const r = await gate.check(text);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'contact');
    assert.equal(r.name, undefined);
    assert.equal(r.token, undefined);
    assert.ok(safeNickname(r.suggestion));
  }
  assert.deepEqual(reviewed, []);
  const { token } = await gate.check('Amber Fern');
  assert.equal(gate.approved('Amber Fern', token), 'Amber Fern');
  assert.equal(gate.approved('Amber\u200b Fern', token), null, 'noncanonical alias cannot reuse an approval');
});

test('public aliases exclude malformed legacy nicknames and player numbers', () => {
  const tag = '1234abcd1234abcd';
  for (const name of [undefined, '', null, {}, ['Finch'], 'Olive  Owl', 'Owl\u200b', 'X'.repeat(21), 'Admin']) {
    assert.equal(safeNickname(name), null);
  }
  for (const number of [undefined, null, {}, ['2_000001'], 'x@example.test', '1_1111111']) {
    assert.equal(safePlayerNumber(number), null);
    assert.equal(leaderboardHandle(tag, number, null), handleFor(tag));
  }
  assert.equal(leaderboardHandle(tag, '2_000001', safeNickname('Amber Fern')), 'AmberFern_2_000001');
  assert.equal(leaderboardHandle(tag, '2_000001', null), handleFor(tag).split(' ').slice(0, 2).join('') + '_2_000001');
});

test('the ChatGPT call sends only the nickname and asks for JSON', async () => {
  assert.equal(createNicknameAi({ apiKey: '', model: '' }), null);
  let sent;
  const judge = createNicknameAi({ apiKey: 'k', model: 'm', fetchImpl: async (url, options) => { sent = { url, body: JSON.parse(options.body) }; return { ok: true, json: async () => ({ choices: [{ message: { content: '{"ok": false, "suggestion": "Kind Owl"}' } }] }) }; } });
  assert.deepEqual(await judge('Whatever'), { ok: false, suggestion: 'Kind Owl' });
  assert.equal(sent.url, 'https://api.openai.com/v1/chat/completions');
  assert.deepEqual(sent.body.response_format, { type: 'json_object' });
  assert.equal(sent.body.messages[1].content, '{"nickname":"Whatever"}');
  assert.match(nicknamePrompt('x')[0].content, /18 and over/);
});

test('a public name is kept only with its approval', async () => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}/api`;
  const block = '11000000' + '11000000' + '0'.repeat(48);
  const play = (extra) => fetch(`${base}/mosaics`, { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'lives', public: true, ...extra }) }).then((r) => r.json());
  try {
    assert.equal((await play({ name: 'Ada' })).name, null, 'no approval, no name');
    const approval = await (await fetch(`${base}/nickname/check`, { method: 'POST', body: JSON.stringify({ name: 'Ada' }) })).json();
    assert.equal((await play({ name: 'Ada', nameToken: approval.token })).name, 'Ada');
    assert.equal((await play({ name: 'Bea', nameToken: approval.token })).name, null);
    const refused = await (await fetch(`${base}/nickname/check`, { method: 'POST', body: JSON.stringify({ name: 'Admin' }) })).json();
    assert.deepEqual([refused.ok, refused.reason, typeof refused.suggestion], [false, 'reserved', 'string']);
  } finally { server.close(); }
});
