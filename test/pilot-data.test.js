import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from '../server/server.js';
import { readPublicRound,pilotOverview } from '../server/pilot-overview.js';
import { budget, isReport, isCount, workPreview, exampleCells, EXAMPLE, DAY } from '../public/pilot-data.js';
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

test('adult overview returns a proposal, never a live balance or a chain command',async t=>{
  const game=createServer({dbPath:':memory:',pipWriter:null,pipChat:null});
  await new Promise(resolve=>game.listen(0,'127.0.0.1',resolve));
  t.after(()=>game.close());
  const path='http://127.0.0.1:'+game.address().port+'/api/dao/v1/overview';
  const response=await fetch(path);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),pilotOverview());
  assert.equal(pilotOverview().treasury.project,'9333333600000');
  assert.equal(pilotOverview().executable,false);
  assert.equal((await fetch(path+'?who=me')).status,400);
  for (const site of ['https://malign.me','https://malign.tech','https://shop.gameoflife.digital']){
    const denied=await fetch(path,{headers:{origin:site}});
    assert.ok([403,404].includes(denied.status));
  }
});
