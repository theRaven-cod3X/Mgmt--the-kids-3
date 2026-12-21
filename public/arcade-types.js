// The contract between the game dialog and games 8 to 12 (arcade-*.js).
/** @typedef {{seed:number,relaxed:boolean,duet?:boolean,actions:number[],act:(value:number)=>boolean,note:(hz:number,seconds?:number)=>void,t:(key:string)=>string}} ArcadeContext */
/** @typedef {{version:1,game:string,seed:number,relaxed:boolean,actions:number[]}} Round */
/** @typedef {{done:boolean,won:boolean,score:number,stats:Record<string,number>}} Outcome */
/** @typedef {Round & Outcome} VerifiedRound */
export {};
