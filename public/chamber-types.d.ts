// The chamber renders server decisions. Actor is private and is never part of a public DTO.
export type Actor = { id: string; handle: string; canVote: boolean; author: boolean };
export type Candidate = {
  ref: string; handle: string; mine: boolean; endorsements: number; endorsed: boolean;
  qualified: boolean; finalist: boolean; votes: number | null; finalVotes: number | null;
};
export type Contest = {
  holder: string | null; candidates: Candidate[]; voted: boolean; finalVoted: boolean;
  winner: string | null; pendingLot: boolean;
  byElection?: {term:number; opens:number; ballotAt:number; runoffAt:number; closes:number;
    phase: 'waiting'|'nominations'|'ballot'|'runoff'|'closed'};
};
export type ElectionView = {
  mySeat: string | null; myCandidacy: string | null; imperator: boolean;
  senate: {
    term: number; start: number; end: number;
    phase: 'waiting'|'nominations'|'ballot'|'runoff'|'closed';
    opens: number; ballotAt: number; runoffAt: number; closes: number;
    seats: Record<string, Contest>;
  };
  chair: Contest & {
    term: number; start: number; end: number;
    phase: 'waiting'|'nominations'|'ballot'|'senate'|'closed';
    opens: number; ballotAt: number; senateAt: number;
  };
};

export type Topic = 'reports'|'access'|'guide'|'music';
export type Reason = 'open'|'access'|'learn'|'culture';
export type Choice = 'yes'|'no'|'abstain';
export type Motion = {
  ref: string; topic: Topic; reason: Reason; proposer: string; created: number;
  signatures: number; needed: number; signed: boolean; stage: 'initiative'|'deliberation'|'voting'|'counted';
  opens: number|null; closes: number|null; passed: boolean|null; position: boolean; voted: boolean;
  opinions: {seat:string, handle:string, position:'for'|'against'|'recuse', reason:Reason}[];
  ballots: {handle:string, choice:Choice}[];
};
export type Desk = {
  at: number; genesis: number; rehearsal: boolean; members: number;
  me: null|{community:boolean; following:string[]; binding:string; author:boolean; address:string|null;
    member:null|{handle:string; joinedAt:number; playDays:number; canVote:boolean}};
  elections: ElectionView; motions: Motion[];
};
