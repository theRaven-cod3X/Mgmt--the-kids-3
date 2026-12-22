//! Every message the DAO's contracts answer. Kept here so each contract can call the others by these types alone.

pub mod members {
    use cosmwasm_schema::{cw_serde, QueryResponses};

    #[cw_serde]
    pub struct InstantiateMsg {
        /// The list's only admin: the timelock.
        pub timelock: String,
        /// May pause the registrar for 7 days during the founding term (the Charter, Part XII).
        pub founder: String,
        /// Founding members: their votes count from the first day.
        pub initial: Vec<String>,
        /// The game server's key: may only add members (weight 1), a few a day, and remove only those it added.
        pub registrar: Option<String>,
        pub daily_cap: u32,
        pub maturity_days: Option<u64>,
        /// Members of the chain before this one. Each keeps the day they joined, so nobody waits twice.
        #[serde(default)]
        pub carried: Vec<CarriedMember>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub struct CarriedMember {
        pub addr: String,
        /// 0 for founding members.
        pub joined_at: u64,
        #[serde(default)]
        pub by_registrar: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// The timelock only.
        UpdateMembers { add: Vec<String>, remove: Vec<String> },
        /// The timelock only.
        SetRegistrar { registrar: Option<String>, daily_cap: u32 },
        /// The timelock only. Days before a new member's vote counts, 0 to 90.
        SetMaturity { days: u64 },
        /// The registrar: adds members (weight 1), at most `daily_cap` a day, not while paused.
        Register { addrs: Vec<String> },
        /// The registrar: removes members it added itself (a player erased their account).
        Unregister { addrs: Vec<String> },
        /// Any member, at any time, paused or not: the right to leave.
        Leave {},
        /// The Founder, in the founding term: stops the registrar for 7 days at most.
        Pause {},
        Unpause {},
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        /// cw4: every member weighs 1.
        #[returns(MemberResponse)]
        Member { addr: String, at_height: Option<u64> },
        /// cw4.
        #[returns(MemberListResponse)]
        ListMembers { start_after: Option<String>, limit: Option<u32> },
        /// cw4: the number of members.
        #[returns(TotalWeightResponse)]
        TotalWeight { at_height: Option<u64> },
        #[returns(Option<MemberInfo>)]
        MemberInfo { addr: String },
        /// Members today whose vote counted at `at` (seconds): joined at least the maturity before it.
        #[returns(u64)]
        Electorate { at: u64 },
        /// Is `addr` a member whose vote counted at `at`?
        #[returns(bool)]
        MayVote { addr: String, at: u64 },
        /// Members whose vote counted at `at`, by address. `limit` is how many members it looks at (100 at most), and
        /// `last` is where to go on.
        #[returns(MaturedResponse)]
        Matured { at: u64, start_after: Option<String>, limit: Option<u32> },
    }

    #[cw_serde]
    pub struct MaturedResponse {
        pub members: Vec<String>,
        /// None once there is nobody left to look at.
        pub last: Option<String>,
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub timelock: String,
        pub founder: String,
        pub registrar: Option<String>,
        pub daily_cap: u32,
        pub maturity_days: u64,
        pub day_secs: u64,
        pub paused_until: Option<u64>,
        pub members: u64,
    }
    #[cw_serde]
    pub struct MemberInfo {
        /// 0 for founding members.
        pub joined_at: u64,
        pub by_registrar: bool,
    }
    #[cw_serde]
    pub struct MemberResponse {
        pub weight: Option<u64>,
    }
    #[cw_serde]
    pub struct Member {
        pub addr: String,
        pub weight: u64,
    }
    #[cw_serde]
    pub struct MemberListResponse {
        pub members: Vec<Member>,
    }
    #[cw_serde]
    pub struct TotalWeightResponse {
        pub weight: u64,
    }
}

pub mod assembly {
    use crate::{Action, Kind, Verdict, VoteRules};
    use cosmwasm_schema::{cw_serde, QueryResponses};

    #[cw_serde]
    pub struct InstantiateMsg {
        pub members: String,
        pub timelock: String,
        pub founder: String,
        pub rules: Option<VoteRules>,
        /// When the founding term ends. Fixed by the Charter: 25 April 2030; only rehearsal may set another.
        pub founding_until: Option<u64>,
        /// The juries' contract. None where there are no juries: then nobody can ask for a review.
        #[serde(default)]
        pub jury: Option<String>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    #[derive(Copy)]
    pub enum Choice {
        Yes,
        No,
        Abstain,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// In the founding term the Founder's proposal goes straight to deliberation. Any member whose vote counts
        /// may start an initiative: it becomes a proposal once enough members endorse it.
        Propose { kind: Kind, title: String, summary: String, link: Option<String>, actions: Vec<crate::Action> },
        Endorse { id: u64 },
        /// One ballot per member per round, final.
        Vote { id: u64, choice: Choice },
        /// Hands an adopted proposal to the timelock. In the founding term only the Founder; then anyone.
        Queue { id: u64 },
        /// The timelock only, inside the bounds.
        UpdateRules { rules: VoteRules },
        /// The juries' contract only: a review by lot has been called, and the proposal waits for it.
        Hold { id: u64, case: u64 },
        /// The juries' contract only: what the jury found.
        Settle { id: u64, verdict: Verdict },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        #[returns(ProposalResponse)]
        Proposal { id: u64 },
        #[returns(Vec<ProposalResponse>)]
        Proposals { start_after: Option<u64>, limit: Option<u32> },
        #[returns(Option<Choice>)]
        Ballot { id: u64, round: u8, voter: String },
        /// Handed over, and no review stands in the way? The timelock asks before it acts.
        #[returns(bool)]
        MayCarryOut { id: u64 },
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub members: String,
        pub timelock: String,
        pub founder: String,
        pub founding_until: u64,
        pub founding: bool,
        pub rules: VoteRules,
        pub day_secs: u64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub jury: Option<String>,
    }

    /// A review by lot (the Charter, Part V). There is at most one for each proposal.
    #[cw_serde]
    pub struct Review {
        pub case: u64,
        pub asked: u64,
        /// None while the jury sits.
        pub verdict: Option<Verdict>,
    }

    #[cw_serde]
    pub struct Round {
        pub opens: u64,
        pub closes: u64,
        /// Captured on the round's first ballot or count.
        pub electorate: Option<u64>,
        pub yes: u64,
        pub no: u64,
        pub abstain: u64,
    }

    #[cw_serde]
    pub enum Status {
        /// Waiting for endorsements.
        Initiative,
        /// The Senate's opinion time (the Founder's in the founding term): no veto, the vote opens anyway.
        Deliberation,
        Voting { round: u8 },
        /// Between a charter change's two votes.
        Gap,
        Passed,
        Rejected,
        Queued,
        /// Waiting for a jury's verdict.
        Review,
        /// A jury found that it breaks a promise of Part I. It goes no further.
        Stopped,
    }

    #[cw_serde]
    pub struct ProposalResponse {
        pub id: u64,
        pub kind: Kind,
        pub title: String,
        pub summary: String,
        pub link: Option<String>,
        pub actions: Vec<Action>,
        pub proposer: String,
        pub created: u64,
        pub endorsements: u64,
        pub endorsements_needed: u64,
        /// When deliberation began (None while an initiative).
        pub submitted: Option<u64>,
        pub rounds: Vec<Round>,
        pub status: Status,
        /// Handed to the timelock (its `list` shows the wait, by proposal_id).
        pub queued: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub review: Option<Review>,
        /// How many rounds, from the first, no longer count, because a jury sent the proposal back to be decided like
        /// a change to the Charter.
        #[serde(default, skip_serializing_if = "is_zero")]
        pub rounds_void: u8,
    }

    fn is_zero(n: &u8) -> bool {
        *n == 0
    }
}

pub mod timelock {
    use crate::{Action, Kind, TimelockRules};
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::Uint128;

    #[cw_serde]
    pub struct InstantiateMsg {
        pub assembly: String,
        pub members: String,
        /// The coin's contract and the team's locked share. None on our own chain, where the coin is the chain's own.
        pub token: Option<String>,
        pub vesting: Option<String>,
        pub rules: Option<TimelockRules>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// The Assembly only: an adopted proposal's actions, counted at `counted_at`.
        Queue { proposal_id: u64, kind: Kind, counted_at: u64, actions: Vec<Action> },
        /// Anyone, once the wait is over.
        Execute { id: u64 },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        #[returns(QueuedResponse)]
        Queued { id: u64 },
        #[returns(Vec<QueuedResponse>)]
        List { start_after: Option<u64>, limit: Option<u32> },
        /// Would these actions be accepted for a proposal of this kind? None when yes.
        #[returns(Option<String>)]
        CheckActions { kind: Kind, actions: Vec<Action> },
        #[returns(YearResponse)]
        Year { denom: String },
        /// Did the Assembly approve code with this checksum?
        #[returns(bool)]
        CodeApproved { checksum: String },
        /// Is this proposal in the queue and not carried out yet?
        #[returns(bool)]
        Waiting { proposal_id: u64 },
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub assembly: String,
        pub members: String,
        pub token: Option<String>,
        pub vesting: Option<String>,
        pub rules: TimelockRules,
        pub approved_code: Vec<String>,
        pub day_secs: u64,
        pub started: u64,
    }
    #[cw_serde]
    pub struct QueuedResponse {
        pub id: u64,
        pub proposal_id: u64,
        pub kind: Kind,
        pub actions: Vec<Action>,
        pub queued_at: u64,
        pub ready_at: u64,
        pub done: bool,
    }
    #[cw_serde]
    pub struct YearResponse {
        pub year: u64,
        pub start_balance: Uint128,
        pub spent: Uint128,
        pub ceiling: Uint128,
    }
}

pub mod jury {
    use crate::{JuryRules, Verdict};
    use cosmwasm_schema::{cw_serde, QueryResponses};

    #[cw_serde]
    pub struct InstantiateMsg {
        pub members: String,
        pub assembly: String,
        pub timelock: String,
        pub rules: Option<JuryRules>,
        /// Decided facts of the chain before this one.
        #[serde(default)]
        pub carried: Vec<CarriedFact>,
        /// A minute a day, and a jury of everybody when there are too few members to draw a full one.
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// Any member: this proposal would break a promise of the Charter's Part I (1 to 11). It waits for a jury.
        Claim { proposal: u64, promise: u8, reasons: String },
        /// Any member, one open fact at a time: a fact about a world the chain has replayed.
        ProposeFact { world: String, kind: String, value: String, reasons: String },
        /// Anyone, once the lot is known. Looks at up to `limit` members (100 at most); send it again until the case
        /// has its jury.
        Draw { case: u64, limit: Option<u32> },
        /// A juror of this case, once.
        Answer { case: u64, answer: Answer },
        /// Anyone, once the jury's days are over. A verdict nothing can change any more comes by itself.
        Count { case: u64 },
        /// The timelock only: the Assembly decided a fact itself. Its verdict goes on top, and the old ones stay.
        Overrule { fact: u64, verdict: Verdict },
        /// The timelock only.
        SetKinds { kinds: Vec<String> },
        /// The timelock only, inside the bounds. Juries that sit already keep their rules.
        SetRules { rules: JuryRules },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        #[returns(CaseResponse)]
        Case { id: u64 },
        /// The newest first.
        #[returns(Vec<CaseResponse>)]
        Cases { before: Option<u64>, limit: Option<u32> },
        #[returns(Option<Answer>)]
        AnswerOf { case: u64, juror: String },
        #[returns(FactResponse)]
        Fact { id: u64 },
        #[returns(Vec<FactResponse>)]
        Facts { start_after: Option<u64>, limit: Option<u32> },
        #[returns(Vec<FactResponse>)]
        FactsOf { world: String, start_after: Option<u64>, limit: Option<u32> },
    }

    #[cw_serde]
    #[derive(Copy)]
    pub enum Answer {
        True,
        False,
        /// Honestly in between.
        Between,
    }

    #[cw_serde]
    pub enum Subject {
        /// Would this proposal break a promise of Part I?
        Review { proposal: u64, promise: u8 },
        /// Is this fact true?
        Fact { fact: u64 },
    }

    #[cw_serde]
    pub enum Stage {
        /// Waiting for the blocks whose hashes decide the lot.
        Lot,
        /// The lot is known. Somebody has to send `draw`.
        Draw,
        /// The jury answers.
        Sitting,
        /// The days are over. Somebody has to send `count`.
        Count,
        Decided,
    }

    #[cw_serde]
    pub struct CaseResponse {
        pub id: u64,
        pub subject: Subject,
        pub by: String,
        pub reasons: String,
        pub opened: u64,
        pub stage: Stage,
        /// The hashes of these blocks decide the lot. All of them come after the case was opened.
        pub lot_first: u64,
        pub lot_last: u64,
        /// One bit from each of those blocks, in hex.
        pub seed: Option<String>,
        pub seats: u32,
        /// Answers that a verdict of true or false needs. Missing answers never lower it.
        pub needed: u32,
        pub jury: Vec<String>,
        pub closes: Option<u64>,
        pub yes: u32,
        pub no: u32,
        pub between: u32,
        pub verdict: Option<Verdict>,
    }

    #[cw_serde]
    pub struct FactVerdict {
        pub verdict: Verdict,
        pub at: u64,
        /// The Assembly decided it, not a jury.
        pub by_assembly: bool,
    }

    #[cw_serde]
    pub struct FactResponse {
        pub id: u64,
        pub world: String,
        pub kind: String,
        pub value: String,
        /// Every verdict, the oldest first. The last one counts. Empty while the first jury sits.
        pub verdicts: Vec<FactVerdict>,
    }

    #[cw_serde]
    pub struct CarriedFact {
        pub world: String,
        pub kind: String,
        pub value: String,
        pub verdicts: Vec<FactVerdict>,
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub members: String,
        pub assembly: String,
        pub timelock: String,
        pub rules: JuryRules,
        pub kinds: Vec<String>,
        pub day_secs: u64,
        pub rehearsal: bool,
    }
}

pub mod token {
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::{Decimal, Uint128};

    #[cw_serde]
    pub struct InstantiateMsg {
        /// Receives the treasury (80%) and is the only admin.
        pub timelock: String,
        /// Receives the team's 20%, locked.
        pub vesting: String,
        /// "DUKT" unless told otherwise.
        pub symbol: Option<String>,
        /// A link to the coin's picture or page (https://…), shown by wallets.
        pub uri: Option<String>,
        pub inflation: Option<cosmwasm_std::Decimal>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// The timelock only: 0% to 5%.
        SetInflation { rate: Decimal },
        /// The timelock only. None: no new dukáty are made.
        SetIssueRecipient { recipient: Option<String> },
        /// Anyone, after each year since genesis: makes that year's new dukáty for the recipient, if there is one.
        Issue {},
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(TokenResponse)]
        Token {},
    }

    #[cw_serde]
    pub struct TokenResponse {
        pub denom: String,
        pub symbol: String,
        pub supply: Uint128,
        pub genesis: u64,
        pub inflation: Decimal,
        pub issue_recipient: Option<String>,
        pub years_settled: u64,
        pub next_issue_at: u64,
        pub timelock: String,
        pub vesting: String,
    }
}

pub mod vesting {
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::Uint128;

    #[cw_serde]
    pub struct InstantiateMsg {
        /// The dukat-token contract; the coin is factory/<token>/udukat.
        pub token: String,
        /// The address the team's 20% opens to.
        pub team: String,
        /// Rehearsal only; otherwise 25 December 2026.
        pub start: Option<u64>,
        /// Rehearsal only; otherwise 25 April 2030, the handover.
        pub end: Option<u64>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// The pool's beneficiary takes what has vested so far.
        Claim { pool: String },
        /// The pool's beneficiary moves the pool to a new address of theirs (a new key).
        SetBeneficiary { pool: String, beneficiary: String },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(VestingResponse)]
        Pools {},
    }

    #[cw_serde]
    pub struct PoolResponse {
        pub name: String,
        pub beneficiary: String,
        pub total: Uint128,
        /// The part of the total that opens before the turn.
        pub seed: Uint128,
        pub vested: Uint128,
        pub claimed: Uint128,
    }
    #[cw_serde]
    pub struct VestingResponse {
        pub denom: String,
        pub start: u64,
        /// The seed ends and the rest begins: 25 April 2027.
        pub turn: u64,
        pub end: u64,
        pub day_secs: u64,
        pub pools: Vec<PoolResponse>,
    }
}
