// Generate only reproducible public fixtures. The operator lab cannot receive game/account exports here.
import { lessonChain, replayBatch } from '../public/world-block.js';
import { sizes } from '../public/life.js';

const mode = process.argv[2] || '--demo';
if (!['--demo','--fixtures','--lesson'].includes(mode) || process.argv.length > 3) throw Error('Use --demo, --fixtures or --lesson.');
if (mode === '--lesson') {
  // Independent seeds across splits. Preserve every continuation in the same split as its root.
  const lesson = [];
  for (const seed of [42,43,44,45,46,47,48,49,50,51]) {
    const chain = await lessonChain(seed);
    await replayBatch(chain);
    lesson.push({seed,split:seed < 50 ? 'train' : 'evaluation',chain});
  }
  console.log(JSON.stringify({version:1,source:'pip-synthetic-worlds',lesson}));
} else {
  const chain = await lessonChain();
  const {work}=await replayBatch(chain);
  if (mode === '--fixtures') console.log(JSON.stringify(chain));
  else console.log(JSON.stringify({rehearsal:true,work,worlds:chain.map(({id,parent,level,generations,ending}) =>
    ({id,parent,size:sizes(level).board,generations,ending}))},null,2));
}
