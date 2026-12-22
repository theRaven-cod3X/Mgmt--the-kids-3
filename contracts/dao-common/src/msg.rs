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
        #[serde(default)]
        pub rehearsal: bool,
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
    use crate::{Action, Kind, VoteRules};
    use cosmwasm_schema::{cw_serde, QueryResponses};

    #[cw_serde]
    pub struct InstantiateMsg {
        pub members: String,
        pub timelock: String,
        pub founder: String,
        pub rules: Option<VoteRules>,
        /// When the founding term ends. Fixed by the Charter: 25 April 2030; only rehearsal may set another.
        pub founding_until: Option<u64>,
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
