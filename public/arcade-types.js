/** @typedef {{seed:number,relaxed:boolean,duet?:boolean,actions:number[],act:(value:number)=>boolean,note:(hz:number,seconds?:number)=>void,t:(key:string)=>string}} ArcadeContext */
/** @typedef {{version:1,game:string,seed:number,relaxed:boolean,actions:number[]}} Round */
/** @typedef {{done:boolean,won:boolean,score:number,stats:Record<string,number>}} Outcome */
/** @typedef {Round & Outcome} VerifiedRound */
export {};
/** @typedef {'games'|'scores'|'passport'|{game:string}} ArcadeView */
/** @typedef {{userId:string,score:number,won:boolean,at:string,stats:Record<string,number>}} Rank */
/** @typedef {{rows:Rank[],userId:string|null}} Rankings */
/** @typedef {{
 *  id: string,
 *  ranks: (game:string, period:string, friends?:string[])=>Promise<Rankings>,
 *  publish: (round:Round)=>Promise<void>,
 *  withdraw: (game:string)=>Promise<void>,
 *  save: (round:Round)=>Promise<void>,
 *  restore: (game:string)=>Promise<Round|null>,
 *  erase: (game:string)=>Promise<void>
 * }} Account */
/** @typedef {{
 * youth?: boolean,
 * t?: (key:string)=>string,
 * book?: import('./arcade-progress.js').Book,
 * persist?: () => boolean,
 * account?: Account,
 * publicBoard?: (game:string, period:string)=>Promise<Rankings>,
 * mainScores?: () => void,
 * classic?: (game:string) => void,
 * handoff?: (game:string, duet:boolean) => void,
 * invite?: (game:string, seed?:number) => void,
 * invited?: {game:string, seed:number, pass:boolean},
 * friends?: Set<string>,
 * }} ArcadeOptions */
