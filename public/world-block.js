// An application record in a Cosmos block. The board and both drawings are public if exported.
// These functions never read the active game, storage, a signer or a network.
import { createWorld, endState, fromDigits, MAX_LEVEL, place, placeContinued, sizes } from './life.js';
import { replayWork, KEEPING } from './consensus.js';

/** @typedef {{version:1,parent:string,level:number,small:string,big:string,color:number,generations:number,ending:string,end:string,id:string}} WorldBlock */
/** @param {Omit<WorldBlock,'id'>} block */
export async function blockId({parent,level,small,big,color,generations,ending,end}) {
  const bytes = new TextEncoder().encode(['pip-world-v1',parent,level,small,big,color,generations,ending,end].join('\n'));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}

/** The parent must come from the already replayed history. A caller cannot inject a different parent board.
 * @param {WorldBlock|null} parent @param {string} small @param {string} big @param {number} color
 * @returns {Promise<Readonly<WorldBlock>>} */
export async function solveWorld(parent,small,big,color) {
  const level = parent ? parent.level + 1 : 0;
  if (!Number.isInteger(level) || level > MAX_LEVEL || level < 0 || ![1,2,3].includes(color)) throw Error('Unsupported world.');
  const s = sizes(level);
  if (typeof small !== 'string' || typeof big !== 'string' || small.length !== s.small**2 ||
      big.length !== s.big**2 || !/^[01]+$/.test(small) || !/^[01]+$/.test(big)) throw Error('Invalid drawings.');
  const start = parent ? placeContinued(fromDigits(parent.end),fromDigits(small),fromDigits(big),level,color)
    : place(fromDigits(small),fromDigits(big),color);
  const run = createWorld(start,s.board,s.cap).finish();
  const body = {version: /** @type {const} */ (1), parent:parent?.id || '',level,small,big,color,generations:run.gen,
    ending:String(run.ending),end:endState(run)};
  return Object.freeze({...body,id:await blockId(body)});
}

/** Validate one ordered batch without modifying previous state, including siblings. Only use previously returned state.
 * @param {WorldBlock[]} batch @param {ReadonlyMap<string,Readonly<WorldBlock>>} [history] */
export async function replayBatch(batch,history=new Map()) {
  if (!Array.isArray(batch) || !batch.length) throw Error('A batch needs at least one world.');
  const additions = new Map(/** @type {[string,Readonly<WorldBlock>][]} */ ([]));
  let work = 0;
  for (const claim of batch) {
    if (!claim || claim.version !== 1 || typeof claim.parent !== 'string' ||
        !Number.isInteger(claim.level) || claim.level < 0 || claim.level > MAX_LEVEL) throw Error('Unsupported record.');
    const parent = additions.get(claim.parent) || history.get(claim.parent) || null;
    if ((claim.parent && !parent) || (parent ? parent.level + 1 : 0) !== claim.level) throw Error('Missing or inconsistent parent.');
    work += replayWork(claim.level);
    if (work > KEEPING.blockWork) throw Error('Block work limit exceeded.');
    const actual = await solveWorld(parent,claim.small,claim.big,claim.color);
    if (Object.keys(claim).length !== Object.keys(actual).length ||
      (/** @type {(keyof WorldBlock)[]} */ (Object.keys(actual))).some(k=>claim[k] !== actual[k])) throw Error('World replay mismatch.');
    if (history.has(actual.id) || additions.has(actual.id)) throw Error('Duplicate world.');
    additions.set(actual.id,actual);
  }
  return {history:new Map([...history,...additions]),work};
}

/** Public, reproducible boards only. The game and operator lab can independently rebuild these examples.
 * @param {number} level @param {number} seed */
export function lessonDrawings(level,seed) {
  const s = sizes(level);
  let state = seed + level * 1009;
  /** @param {number} size */
  function sketch(size) {
    return Array.from({length:size*size}, () => {
      state = (Math.imul(1664525,state) + 1013904223) >>> 0;
      return state < 0x48000000 ? '1' : '0';
    }).join('');
  }
  return {small:sketch(s.small),big:sketch(s.big)};
}

/** @param {number} [seed] */
export async function lessonChain(seed=42) {
  /** @type {WorldBlock[]} */
  const worlds = [];
  for(let level=0;level<=MAX_LEVEL;level++){
    const {small,big}=lessonDrawings(level,seed);
    worlds.push(await solveWorld(worlds.at(-1) || null,small,big,level+1));
  }
  return worlds;
}
