// Play three genuine local rounds with mixed team colours. Export never needs a server or a wallet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, fromDigits, mosaic, place, placeContinued, shrinkLevels, sizes } from '../public/life.js';
import { canExportWorld, exportWorld, WORLD_EXPORT_WORDS } from '../public/world-export.js';
import { lessonDrawings, replayBatch, solveWorld } from '../public/world-block.js';
import { inEveryLanguage } from '../public/i18n.js';

function playHistory() {
  let end = null;
  const games = [];
  for (let level=0; level<=2; level++) {
    const {small,big}=lessonDrawings(level,57);
    const color=[3,1,2][level], team=['blue','red','green'][level];
    const a=fromDigits(small), b=fromDigits(big);
    const start=end?placeContinued(end,a,b,level,color):place(a,b,color);
    const {board,cap}=sizes(level), run=createWorld(start,board,cap).finish();
    games.unshift({id:['L-AAAAAA','L-BBBBBB','L-CCCCCC'][level],level,small,big,team,
      parent:games[0]?.id??null,...(level?{parentPublic:games[0].shared}:{}),shared:level===0,
      at:'2026-01-02T03:04:05.000Z',size:board,guess:'lives',right:run.alive,
      generations:run.gen,levels:shrinkLevels(mosaic(run),board),deleteToken:'local-only'});
    end=run.board;
  }
  return {games,id:'fixture-player',gate:'ok',ageGroup:'25-44',pin:{},cryptoReady:true};
}
const playedHistory=playHistory();
const played=()=>structuredClone(playedHistory);
const current=()=>true;

test('all local ancestors export as canonical ordered replay claims without identifiers, forecasts or timestamps',async t=>{
  const p=played(), original=structuredClone(p);
  let requests=0;
  t.mock.method(globalThis,'fetch',async()=>{requests++;throw new Error('No requests');});
  const blocks=await exportWorld(p,p.games[0],current);
  assert.equal(requests,0);
  assert.deepEqual(p,original);
  assert.ok(blocks);
  assert.deepEqual(blocks.map(b=>b.color),[3,1,2]);
  assert.equal(blocks[0].parent,'');
  assert.equal(blocks[1].parent,blocks[0].id);
  assert.equal(blocks[2].parent,blocks[1].id);
  for (const [level,b] of blocks.entries()) {
    const g=p.games[2-level];
    assert.deepEqual(Object.keys(b).sort(),['big','color','end','ending','generations','id','level','parent','small','version']);
    assert.equal(b.small,g.small);assert.equal(b.big,g.big);assert.equal(b.generations,g.generations);
  }
  const wire=JSON.stringify(blocks);
  assert.doesNotMatch(wire,/fixture-player|local-only|L-AAAAAA|guess|wallet|2026-/);
  assert.equal((await replayBatch(JSON.parse(wire))).history.size,3);
  assert.deepEqual(await exportWorld(p,p.games[2],current),[blocks[0]]);
});

test('missing, foreign, ambiguous, skipped or unverifiable histories fail closed',async()=>{
  for (const change of [
    p=>p.games.pop(),p=>p.games.push({...p.games[2]}),p=>p.games[0].parent=p.games[2].id,
    p=>p.games[1].parent=p.games[0].id,p=>p.games[1].parentPublic=false,p=>delete p.games[1].parentPublic,
    p=>p.games[1].versus=true,p=>p.games[1].createdAt=p.games[1].at,p=>p.games[2].team='yellow',
    p=>delete p.games[2].team,p=>p.games[2].size=16,p=>p.games[2].small='',
    p=>p.games[1].big='0'.repeat(1024),p=>p.games[1].generations++,p=>p.games[0].right=!p.games[0].right,
    p=>p.games[0].levels='0'.repeat(1024),
  ]) {
    const p=played();change(p);
    assert.equal(await exportWorld(p,p.games[0],current),null,String(change));
  }
  const p=played();
  assert.equal(await exportWorld(p,{...p.games[0]},current),null,'an identically named remote record is not a local record');
  const g=p.games[2];
  g.team=null; // explicit pre-team colour from colorOf
  assert.deepEqual(await exportWorld(p,g,current),[await solveWorld(null,g.small,g.big,3)]);
});

test('the adult PIN and local wallet safety gate remain required, including while a digest is pending',async()=>{
  for (const change of [{pin:null},{gate:'young'},{ageGroup:'16-17'},{ageGroup:null},{cryptoReady:false},{cryptoReady:'yes'}]){
    const p={...played(),...change};
    assert.equal(canExportWorld(p,p.games[0]),false);
    assert.equal(await exportWorld(p,p.games[0],current),null);
  }
  for(const action of [p=>p.games.pop(),p=>p.games[0].team='red',p=>p.games[2].id='L-XXXXXX',p=>p.pin=null]){
    const p=played();
    const pending=exportWorld(p,p.games[0],current);
    action(p);
    assert.equal(await pending,null);
  }
  const p=played();
  let unlocked=true;
  const pending=exportWorld(p,p.games[0],()=>unlocked);
  unlocked=false;
  assert.equal(await pending,null);
});

test('every reading language covers the replay export and its local-only disclosure',()=>{
  for(const text of Object.values(WORLD_EXPORT_WORDS)) assert.equal(Object.values(inEveryLanguage(text)).filter(Boolean).length,35);
});
