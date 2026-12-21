// Advisory ballot client contracts. Synthetic browser replies, never a live wallet or endpoint.
import assert from 'node:assert/strict';
import test from 'node:test';
import { encode } from '../public/bech32.js';
import { api } from '../public/api.js';
import { ballotShapes, voteRequest, proofMatches } from '../public/ballot.js';
import { ballotMessage, ballotReceipt, BALLOT_MS } from '../public/ballot-words.js';
import { BALLOT_WORDS } from '../public/ballot-view.js';
import { countEvidence, reviewEndsAt } from '../public/pilot-data.js';
import { inEveryLanguage } from '../public/i18n.js';
import { signBallot } from '../public/wallet.js';

const address = encode('cosmos',Array(32).fill(3));
const now = Date.now(), iso = ms => new Date(ms).toISOString();
const proposal = {id:'test', round:2, title:'Test round', summary:'A test question?', opensAt:iso(now-1000), closesAt:iso(now+600000)};
const round = {enabled:true, proposal, phase:'open', eligible:true, receipt:null, totals:null};
const decision = {address, session:'fixture', provider:'leap', choice:'yes', consent:true, round};
const signed = {publicKey:Buffer.alloc(33,2).toString('base64'),signature:Buffer.alloc(64,3).toString('base64')};
const ticket = (p = proposal) => {
  const challenge = {nonce:'c'.repeat(32), issuedAt:iso(now), expiresAt:iso(Math.min(now + BALLOT_MS, Date.parse(p.closesAt)))};
  return {...challenge, message:ballotMessage({...challenge, address, proposal:p, choice:'yes'})};
};
const sign = async () => signed;
const proof = {message:ticket().message,...signed};
const receipt = await ballotReceipt(proof);
const service = {ballotChallenge:async () => ticket(), ballotCast:async () => ({receipt})};
const alive = () => true;
const signal = new AbortController().signal;

test('only an eligible, consented advisory choice opens a wallet and the returned receipt must match locally', async () => {
  const result = await voteRequest(decision, alive, signal, service, sign);
  assert.deepEqual(result, {state:'recorded', proof:{...proof,receipt}});
  assert.equal(await proofMatches(result.proof,address,proposal,receipt),true);
  assert.equal(await proofMatches(result.proof,address,{...proposal, round:3},receipt),false);
  assert.equal(await proofMatches(result.proof,encode('cosmos',Array(32).fill(1)),proposal,receipt),false);
  assert.equal(await proofMatches({...result.proof,signature:'x'},address,proposal,receipt),false);
  let prompts = 0;
  for (const change of [{consent:false},{session:''},{address:'custom'},{provider:'metamask'},{choice:'other'},
    ...[{eligible:false},{receipt},{phase:'closed'},{phase:'upcoming'}].map(fields=>({round:{...round,...fields}}))]) {
    const out = await voteRequest({...decision,...change},alive,signal,service,async()=>{ prompts++; return signed; });
    assert.equal(out.state,'not-sent');
  }
  assert.equal(prompts,0);
  assert.equal((await voteRequest(decision,alive,signal,{...service,ballotCast:async()=>({receipt:'0'.repeat(64)})},sign)).state,'unknown');
});

test('server text, time, closing boundary, cancellation and wallet switches cannot change a reviewed decision', async t => {
  let prompted = 0, casts = 0, time = now;
  t.mock.method(Date,'now',()=>time);
  const local = {...service,ballotCast: async()=>{casts++;return {receipt};}};
  for (const changed of [{nonce:'0'.repeat(32)},{message:ticket({...proposal,title:'Different'}).message},
    {message:ticket().message.replace('Choice: yes','Choice: no')},{issuedAt:iso(now-1000)},{expiresAt:iso(now+999999)}]) {
    const outcome = await voteRequest(decision,alive,signal,{...local,ballotChallenge:async()=>({...ticket(),...changed})},
      async()=>{prompted++;return signed;});
    assert.equal(outcome.state,'not-sent');
  }
  assert.equal(prompted,0);
  const ac = new AbortController();
  assert.equal((await voteRequest(decision,alive,ac.signal,local,async()=>{ac.abort(); return signed;})).state,'cancelled');
  let unlocked = true;
  assert.equal((await voteRequest(decision,()=>unlocked,signal,local,async()=>{unlocked=false;return signed;})).state,'cancelled');
  const short = {...proposal,closesAt:iso(now+2000)};
  const expired = await voteRequest({...decision, round:{...round,proposal:short}},alive,signal,
    {...local,ballotChallenge:async()=>ticket(short)},async()=>{time+=2000; return signed;});
  assert.equal(expired.state,'not-sent');
  assert.equal(casts,0);
  const previous = globalThis.window;
  let actual = address;
  globalThis.window = {leap:{getKey:async()=>({bech32Address:actual}),signArbitrary:async()=>{
    actual = 'changed';return {pub_key:{value:signed.publicKey},signature:signed.signature};
  }}};
  try { await assert.rejects(signBallot('leap',address,proof.message,alive),/Wallet changed/); }
  finally { if (previous) globalThis.window=previous; else delete globalThis.window; }
});

test('private POST bodies exclude extra properties and public result reads omit identity', async t => {
  const calls = [];
  const results = {proposal,totals:{yes:2,no:1,abstain:2},receipts:['1','2','3','4','5'].map(x=>x.repeat(64))};
  const answers = [round,ticket(),{receipt},{...proof,receipt},results];
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    calls.push({path,options});return Response.json(answers.shift());
  });
  const selected = {...proposal,choice:'yes',extra:'private'};
  await api.ballotStatus('fixture',address);
  await api.ballotChallenge('fixture',address,selected);
  await api.ballotCast('fixture',address,selected,{...signed,nonce:ticket().nonce,extra:'private'});
  await api.ballotProof('fixture',address);
  await api.ballotResults();
  for (const [i,{path,options}] of calls.entries()) {
    assert.ok(path.endsWith('/dao/v1/ballot/'+['status','challenge','cast','proof','results'][i]));
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    if (i===4) { assert.equal(options.headers.authorization,undefined); continue; }
    assert.equal(options.method,'POST');
    assert.equal(options.headers.authorization,'Bearer fixture');
    assert.deepEqual(JSON.parse(options.body),{adult:true,address,...(i===1||i===2?{id:'test',round:2,choice:'yes',disclosed:true}:{}),
      ...(i===2?{...signed,nonce:ticket().nonce}:{})});
  }
  assert.equal(ballotShapes.ballotStatus({...round,totals:results.totals}),false);
  assert.equal(ballotShapes.ballotResults({...results,receipts:results.receipts.slice().reverse()}),false);
  assert.equal(ballotShapes.ballotResults({...results,receipts:Array(5).fill(receipt)}),false);
  assert.equal(ballotShapes.ballotResults({...results,totals:{yes:2,no:0,abstain:2},receipts:results.receipts.slice(1)}),false);
  assert.equal(ballotShapes.ballotProof({...proof,receipt,address}),false);
});

test('all supported reading languages cover advisory decisions and private receipts', () => {
  for (const text of Object.values(BALLOT_WORDS)) {
    assert.equal(Object.values(inEveryLanguage(text)).filter(Boolean).length,35,text);
  }
});

test('the wallet view judges the public count with the shared helper, in the contract order', () => {
  const closed = {...proposal, opensAt:iso(now-2000000), closesAt:iso(now-1000)};
  const receipts = ['1','2','3','4','5'].map(x=>x.repeat(64));
  const totals = {yes:2,no:1,abstain:2};
  const count = {proposal:closed, totals, receipts};
  const mine = {proposal:closed, totals, receipt:receipts[2]};
  assert.equal(countEvidence({...count, receipts:receipts.slice(1)}, mine, now), 'invalid');
  assert.equal(countEvidence(count, mine, Date.parse(closed.closesAt) - 1), 'early');
  assert.equal(countEvidence({...count, proposal:{...closed, round:3}}, mine, now), 'different-round');
  assert.equal(countEvidence({...count, totals:{yes:1,no:2,abstain:2}}, mine, now), 'different-totals');
  assert.equal(countEvidence(count, {...mine, receipt:'f'.repeat(64)}, now), 'missing');
  assert.equal(countEvidence(count, mine, now), 'included');
  assert.equal(countEvidence(count, {proposal:closed, totals}, now), 'published');
  assert.equal(countEvidence(count, mine, NaN), 'invalid');
});

test('the private review ends exactly 30 days after closing, in UTC', () => {
  assert.equal(reviewEndsAt('2026-12-09T12:00:00.000Z'), '2027-01-08T12:00:00.000Z');
  assert.equal(reviewEndsAt('not a date'), null);
});
