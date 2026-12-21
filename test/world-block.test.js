import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonChain, lessonDrawings, solveWorld, replayBatch, blockId } from '../public/world-block.js';
import { proveGame } from '../public/consensus.js';
import { createRun, endState, fromDigits } from '../public/life.js';

const worlds=await lessonChain();
const [root,child,tip]=worlds;
test('the game, validation model and SDK share a fixed three-world transcript',async()=>{
  const {history,work}=await replayBatch(worlds);
  assert.equal(history.size,3);
  assert.equal(work,1_794_048);
  assert.equal(root.parent,'');
  assert.equal(endState(createRun(fromDigits(root.small),fromDigits(root.big),root.color).finish()),root.end);
  assert.equal(tip.id,'9f4204dd1f92c805f7166cdf3ca7aafaf6cbb52be06822f0959cd6cdaabb4f1d');
  for(const [i,w] of worlds.entries()){
    if(i>0) assert.equal(w.parent,worlds[i-1].id);
    assert.equal(w.end.length, (32<<i)**2);
    const v=proveGame({...w,parentEnd:worlds[i-1]?.end,claimed:{alive:w.ending!=='empty',generations:w.generations}});
    assert.equal(v.ok,true);
    assert.equal(v.ending,w.ending);
    assert.equal(Object.isFrozen(w),true);
  }
  assert.equal((await replayBatch([tip],(await replayBatch([root,child])).history)).history.size,3);
  await assert.rejects(replayBatch([root],history),/Duplicate/);
});

test('reject a stale or invented parent, forged resolution, duplicate work and unplanned identity fields',async()=>{
  for(const patch of [{small:'1'}, {big:'x'.repeat(256)}, {color:4}, {level:3}, {id:'x'}, {player:'example'},
    {generations:root.generations-1},{ending:'still'},{parent:tip.id},{end:child.end}]){
    await assert.rejects(replayBatch([{...root,...patch}]));
  }
  await assert.rejects(replayBatch([child]),/parent/);
  const tampered={...child,end:'0'.repeat(child.end.length)};
  tampered.id=await blockId(tampered);
  const {history}=await replayBatch([root]);
  await assert.rejects(replayBatch([child,tampered],history),/mismatch/);
  assert.equal(history.size,1);
  await assert.rejects(replayBatch([root,root]),/Duplicate/);
  await assert.rejects(solveWorld(tip,'','',1),/Unsupported/);
  await assert.rejects(replayBatch([]));
});

test('sibling continuations use parent state, not the most recently received end',async()=>{
  const other=lessonDrawings(1,7);
  const sibling=await solveWorld(root,other.small,other.big,3);
  const batch=await replayBatch([root,child,sibling,tip]);
  assert.equal(batch.history.size,4);
  assert.equal(sibling.parent,child.parent);
  assert.notEqual(sibling.id,child.id);
  const blank=await solveWorld(null,'0'.repeat(64),'0'.repeat(256),1);
  assert.equal(blank.ending,'empty');
  assert.equal(blank.generations,0);
  assert.equal((await replayBatch([blank])).history.size,1);
});
