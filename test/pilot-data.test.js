import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from '../server/server.js';
import { readPublicRound,pilotOverview } from '../server/pilot-overview.js';
import { KEEP_MS } from '../server/ballot-audit.js';
import { formatDukat } from '../public/economy.js';
import { budget, isReport, isCount, reviewEndsAt, countEvidence, treasuryComparison, reportEvidence, workPreview, exampleCells, EXAMPLE, DAY, REVIEW_MS } from '../public/pilot-data.js';
import { PILOT } from '../public/treasury-pilot.js';

test('calendar, grant cap and authority remain independent from the displayed signer count',()=>{
  assert.equal(budget('1','0',NaN,'member'),null);
  for(const amount of ['1e6','0','-1','1.0000001','99999999','', '1,200.3']){
    assert.equal(budget(amount,'0',EXAMPLE,'author'),null);
  }
  assert.equal(budget('1','0',EXAMPLE,'author').reason,'handover');
  assert.equal(budget('1','0',PILOT.handover-DAY,'author').reason,'handover');
  assert.equal(budget('1','0',PILOT.handover,'author').reason,'eligible');
  assert.equal(budget('10','0',PILOT.handover,'senator').reason,'senator');
  assert.equal(budget('5000','0',EXAMPLE,'member').reason,'amount');
  assert.equal(budget('1','1866666.72',EXAMPLE,'project').reason,'ceiling');
  assert.equal(budget('466666.68','0',EXAMPLE,'project').kind,'ordinary');
  assert.equal(budget('466666,680001','0',EXAMPLE,'project').kind,'charter');
});

test('one grant preview uses a fixed denominator and the full batch consumes both pools',()=>{
  assert.deepEqual(workPreview(1,'100'),{points:1332,total:3108,reviewPoints:111,estimate:133200n,over:false});
  assert.equal(workPreview(0,'99').total,0);
  assert.equal(workPreview(321,'12000').over,true);
  for(const count of [322,-1,1.3,1e10]) assert.equal(workPreview(count,'1'),null);
  assert.equal(workPreview(2,'99999'),null);
  assert.deepEqual(exampleCells(0),exampleCells(32));
});

const reviewed={schema:'pip-pool-summary/v1',status:'verified', mode:'complementary',round:'1'.repeat(64),generation:132,
  world:'cae13449a37b71a2478639fe3fe9a312616dbbcef748cfca3b9c453b1da85290',operators:4,artifact:'3'.repeat(64),evaluation:{baseLoss:4,candidateLoss:3,tokens:324},
  beeps:{earned:3108,transferable:false},grant:{previewOnly:true},live:false};

test('a pinned publication contains strictly bounded aggregates, never the private operator packet',t=>{
  const dir=mkdtempSync(join(tmpdir(),'public-round-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'report.json');
  function publish(data){
    const bytes=JSON.stringify(data);
    writeFileSync(path,bytes);
    return readPublicRound(path,createHash('sha256').update(bytes).digest('hex'));
  }
  assert.deepEqual(publish(reviewed),reviewed);
  assert.equal(readPublicRound(path,'0'.repeat(64)),null);
  assert.equal(readPublicRound(path,undefined),null);
  for (const change of [{wallet:'member'},{live:true},{grant:{previewOnly:false}},
    {beeps:{earned:3109,transferable:false}},{evaluation:{...reviewed.evaluation,inputs:[]}},
    {world:'example'},{operators:5},{world:'2'.repeat(64)},{generation:131},
    {evaluation:{...reviewed.evaluation,tokens:325}},{evaluation:{...reviewed.evaluation,candidateLoss:4}},{beeps:{earned:0,transferable:false}}]){
    const value={...reviewed,...change};
    assert.equal(isReport(value),false);
    assert.equal(publish(value),null);
  }
});

test('public advisory results require enough distinct receipts and a coherent count',()=>{
  const value={proposal:{id:'example',round:1,title:'Example',summary:'Practice',opensAt:'2027-01-01T00:00:00.000Z',
    closesAt:'2027-01-15T00:00:00.000Z'},totals:{yes:2,no:1,abstain:2},receipts:['1','2','3','4','5'].map(x=>x.repeat(64))};
  assert.ok(isCount(value));
  assert.equal(isCount({...value,address:'member'}),false);
  assert.equal(isCount({...value,receipts:value.receipts.slice(1),totals:{yes:1,no:1,abstain:2}}),false);
  assert.equal(isCount({...value,receipts:Array(5).fill('a'.repeat(64))}),false);
  assert.equal(isCount({...value,totals:{yes:3,no:2,abstain:1}}),false);
});

test('reviewEndsAt derives exact 30-day UTC deadlines from canonical closing instants only',()=>{
  assert.equal(REVIEW_MS,KEEP_MS);
  assert.equal(reviewEndsAt('2026-12-09T12:00:00.000Z'),'2027-01-08T12:00:00.000Z');
  assert.equal(reviewEndsAt('2027-01-24T09:00:00.000Z'),'2027-02-23T09:00:00.000Z');
  assert.equal(reviewEndsAt('2028-02-01T00:00:00.000Z'),'2028-03-02T00:00:00.000Z');
  for (const bad of ['not-a-date','','2026-12-09','2026-12-09T12:00:00Z','2026-12-09T12:00:00+00:00',
    '2026-02-31T00:00:00.000Z','9999-12-20T00:00:00.000Z',null,undefined,0,Date.UTC(2026,11,9)]){
    assert.equal(reviewEndsAt(bad),null,String(bad));
  }
});

test('countEvidence evaluates validity, closing time, proposal, totals and receipt in contract order',()=>{
  const proposal={id:'caption-replay',round:2,title:'Replay a caption',summary:'Repeat the last caption?',
    opensAt:'2026-11-25T12:00:00.000Z',closesAt:'2026-12-09T12:00:00.000Z'};
  const totals={yes:2,no:1,abstain:2};
  const marks=['1','2','3','4','5','6'].map(n=>n.repeat(64));
  const count={proposal,totals,receipts:marks.slice(0,5)};
  const expected={proposal,totals,receipt:marks[2]};
  const closeMs=Date.parse(proposal.closesAt);
  const afterMs=closeMs+DAY;

  // Public, local search and member outcomes
  assert.equal(countEvidence(count,{},afterMs),'published');
  assert.equal(countEvidence(count,{},closeMs),'published');
  assert.equal(countEvidence(count,{proposal,totals},afterMs),'published');
  assert.equal(countEvidence(count,{receipt:marks[0]},afterMs),'included');
  assert.equal(countEvidence(count,{receipt:marks[5]},afterMs),'missing');
  assert.equal(countEvidence(count,expected,afterMs),'included');
  assert.equal(countEvidence(count,{...expected,receipt:marks[5]},afterMs),'missing');

  // Exact closing boundary
  assert.equal(countEvidence(count,{},closeMs-1),'early');
  // Early takes precedence over different-round, different-totals and missing receipt
  assert.equal(countEvidence({...count,proposal:{...proposal,round:3},totals:{yes:1,no:2,abstain:2}},
    {...expected,receipt:marks[5]},closeMs-1),'early');

  // All six proposal fields checked before totals and receipt
  for (const [field,value] of Object.entries({id:'other',round:3,title:'Other',summary:'Other?',
    opensAt:'2026-11-25T12:01:00.000Z',closesAt:'2026-12-09T12:01:00.000Z'})){
    assert.equal(countEvidence(count,{proposal:{...proposal,[field]:value},totals:{yes:1,no:2,abstain:2},receipt:marks[5]},
      afterMs),'different-round',field);
  }

  // Different totals checked before missing receipt
  assert.equal(countEvidence({...count,totals:{yes:1,no:2,abstain:2}},{...expected,receipt:marks[5]},afterMs),'different-totals');

  // Invalid count, clock or context always takes precedence over early and comparison checks
  for (const badCount of [null,undefined,{...count,receipts:marks.slice(0,4),totals:{yes:2,no:1,abstain:1}},
    {...count,receipts:[marks[0],...marks.slice(0,4)]},{...count,receipts:marks.slice(0,5).reverse()},
    {...count,totals:{yes:3,no:1,abstain:2}},{...count,extra:true}]){
    assert.equal(countEvidence(badCount,{},closeMs-1),'invalid');
  }
  for (const badClock of [NaN,Infinity,-1,1.5,'2026-12-20',null,undefined,Date.UTC(10000,0)]){
    assert.equal(countEvidence(count,{},badClock),'invalid');
  }
  for (const badExpected of [null,undefined,[],new Date(),{extra:true},{proposal:null},{proposal:{...proposal,id:''}},
    {totals:null},{totals:{yes:2,no:1}},{totals:{yes:-1,no:3,abstain:3}},{receipt:''},{receipt:'short'},
    {receipt:'A'.repeat(64)},{receipt:null},{receipt:undefined}]){
    assert.equal(countEvidence(count,badExpected,closeMs-1),'invalid');
  }
});

test('treasuryComparison derives exact micro-dukát alternatives totaling one supply',()=>{
  const cmp=treasuryComparison();
  assert.deepEqual(cmp,{
    supply:11666667000000n,
    draftTreasury:5950000170000n,
    draftFounder:5716666830000n,
    pilotProject:9333333600000n,
    pilotTeam:2333333400000n,
    projectDelta:3383333430000n,
  });
  assert.equal(cmp.draftTreasury+cmp.draftFounder,cmp.supply);
  assert.equal(cmp.pilotProject+cmp.pilotTeam,cmp.supply);
  assert.equal(cmp.supply*29n,cmp.projectDelta*100n);
  assert.equal(formatDukat(cmp.supply),'11,666,667 DUKT');
  assert.equal(formatDukat(cmp.draftTreasury),'5,950,000.17 DUKT');
  assert.equal(formatDukat(cmp.draftFounder),'5,716,666.83 DUKT');
  assert.equal(formatDukat(cmp.pilotProject),'9,333,333.6 DUKT');
  assert.equal(formatDukat(cmp.pilotTeam),'2,333,333.4 DUKT');
  assert.equal(formatDukat(cmp.projectDelta),'3,383,333.43 DUKT');
});

test('reportEvidence strictly separates reviewed snapshots, explicit absence and invalid envelopes',()=>{
  const base=pilotOverview();
  const withReport=value=>({...base,validators:{...base.validators,lastApprovedReport:value}});
  assert.equal(reportEvidence(base),'absent');
  assert.equal(reportEvidence(withReport(reviewed)),'reviewed');
  assert.equal(reportEvidence(withReport({...reviewed,mode:'replicated',operators:10})),'reviewed');
  const omitted={...base,validators:{...base.validators}};
  delete omitted.validators.lastApprovedReport;
  for (const bad of [null,undefined,[],{...base,extra:true},{...base,version:2},{...base,status:'adopted'},
    {...base,executable:true},{...base,treasury:{...base.treasury,team:'0'}},
    {...base,treasury:{...base.treasury,inflationBps:500}},{...base,treasury:{...base.treasury,unit:'dkt'}},
    {...base,grants:{...base.grants,exampleOnly:false}},{...base,grants:{...base.grants,perGrant:'1'}},
    {...base,validators:{...base.validators,transferable:true}},{...base,validators:{...base.validators,pointsPerMonth:1}},
    omitted,withReport(undefined),withReport({...reviewed,live:true}),withReport({...reviewed,debug:true}),
    withReport({...reviewed,beeps:{earned:3109,transferable:false}}),withReport({...reviewed,grant:{previewOnly:false}})]){
    assert.equal(reportEvidence(bad),'invalid');
  }
});

test('adult overview returns a proposal, never a live balance or a chain command',async t=>{
  const game=createServer({dbPath:':memory:',pipWriter:null,pipChat:null});
  await new Promise(resolve=>game.listen(0,'127.0.0.1',resolve));
  t.after(()=>game.close());
  const path='http://127.0.0.1:'+game.address().port+'/api/dao/v1/overview';
  const response=await fetch(path);
  assert.equal(response.status,200);
  const body=await response.json();
  assert.deepEqual(body,pilotOverview());
  assert.equal(reportEvidence(body),'absent');
  assert.equal(pilotOverview().treasury.project,'9333333600000');
  assert.equal(pilotOverview().executable,false);
  assert.equal((await fetch(path+'?who=me')).status,400);
  for (const site of ['https://malign.me','https://malign.tech','https://shop.gameoflife.digital']){
    const denied=await fetch(path,{headers:{origin:site}});
    assert.ok([403,404].includes(denied.status));
  }
});
