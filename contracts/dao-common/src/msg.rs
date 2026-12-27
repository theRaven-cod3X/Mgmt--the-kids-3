//! Every message the DAO's contracts answer. Kept here so each contract can call the others by these types alone.

pub mod members {
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::Binary;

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
        /// The juries, who may end a membership a person holds twice.
        pub jury: Option<String>,
        /// Members of the chain before, in the order they joined there. They keep the time they have waited.
        #[serde(default)]
        pub carried: Vec<CarriedMember>,
        /// When the founding term ends. Fixed by the Charter, except in rehearsal.
        #[serde(default)]
        pub founding_until: Option<u64>,
        /// The Senate, whose emergency pause also stops the registrar.
        #[serde(default)]
        pub senate: Option<String>,
        /// The DAO's contracts that tell when a member took part: whoever does is awake.
        #[serde(default)]
        pub chambers: Vec<String>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub struct CarriedMember {
        pub addr: String,
        /// 0 for founding members.
        pub joined_at: u64,
        pub by_registrar: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// The timelock only. `remove` must be empty: a vote ends nobody's membership.
        UpdateMembers { add: Vec<String>, remove: Vec<String> },
        /// The timelock only.
        SetRegistrar { registrar: Option<String>, daily_cap: u32 },
        /// The timelock only. Days before a new member's vote counts, 0 to 90.
        SetMaturity { days: u64 },
        /// The registrar: adds members (weight 1), at most `daily_cap` a day, not while paused.
        Register { addrs: Vec<String> },
        /// The registrar, not while paused: gives notice to members it added itself (a player erased their account), at
        /// most 1% of the members a day. Their membership goes on for seven days, and they can object.
        Unregister { addrs: Vec<String> },
        /// Anyone, not while paused: ends the memberships whose notice nobody answered in time.
        CarryOut { addrs: Vec<String> },
        /// Any member, with or without a notice: "I stay." From then on only they, or a jury, end their membership.
        Stay {},
        /// The juries only: memberships one person held beside their own.
        End { addrs: Vec<String> },
        /// Any member, at any time, paused or not: the right to leave.
        Leave {},
        /// The DAO's own contracts: these members voted, endorsed, answered or played.
        Active { addr: String },
        /// A member who wants to be counted again, without a vote or a game.
        Wake {},
        /// Anyone: these members have neither voted nor played for a year. No quorum counts them until they do. They
        /// keep every right.
        Sleep { addrs: Vec<String> },
        /// The Founder, in the founding term: stops the registrar for 7 days at most, and not again for 30 days. Only
        /// where there is no Senate: its emergency pause stops the registrar too, and there is one pause, not two.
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
        #[returns(ActivityResponse)]
        Activity { addr: String },
        /// How many had joined by then whose vote counted at `at`, with those who left since. This number never
        /// changes, so nobody can turn a lot by leaving.
        #[returns(u64)]
        JoinedFor { at: u64 },
        /// Draws up to `seats` of today's members among the first `among` who joined, without those in `except`.
        #[returns(Vec<String>)]
        Lot { seed: Binary, among: u64, seats: u32, except: Vec<String> },
        /// What moves to a new chain, in the order of joining. `next` continues the list.
        #[returns(CarryResponse)]
        Carry { after: u64, limit: u32 },
        /// Members the registrar gave notice to.
        #[returns(Vec<Notice>)]
        Notices { start_after: Option<String>, limit: Option<u32> },
    }

    #[cw_serde]
    pub struct Notice {
        pub addr: String,
        /// From when the membership can be ended, unless the member said "I stay" before.
        pub ends_from: u64,
    }

    #[cw_serde]
    pub struct CarryResponse {
        pub members: Vec<CarriedMember>,
        pub next: Option<u64>,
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
        /// Members no quorum counts now.
        #[serde(default, skip_serializing_if = "is_zero")]
        pub asleep: u64,
    }
    fn is_zero(n: &u64) -> bool {
        *n == 0
    }
    #[cw_serde]
    pub struct ActivityResponse {
        pub asleep: bool,
        /// When they last voted or played, as far as this contract was told.
        pub last: u64,
        /// From when anyone may say that they sleep.
        pub sleeps_from: u64,
    }
    #[cw_serde]
    pub struct MemberInfo {
        /// 0 for founding members.
        pub joined_at: u64,
        pub by_registrar: bool,
        /// The registrar gave notice: from this moment anyone may end the membership, unless the member objects.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub ends_from: Option<u64>,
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
        /// The juries, who may stop a proposal that would break a promise of the Charter.
        pub jury: Option<String>,
        /// The Senate. With one, senators propose after the handover, and recalls are secret ballots.
        #[serde(default)]
        pub senate: Option<String>,
        /// The common life, which says when the Games' truce holds.
        #[serde(default)]
        pub civic: Option<String>,
        /// The part of the chain that opens sealed ballots without saying whose they are (tools/dukat-chain/ballot). With one,
        /// a seal is a number that only a proof opens, and nobody opens their own ballot in their own name.
        #[serde(default)]
        pub teller: Option<String>,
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
        /// The juries only: a member claims that this proposal would break a promise. It waits for the verdict.
        Hold { id: u64 },
        /// The juries only: the claim is true, false or contested. None: no jury was drawn or heard.
        Reviewed { id: u64, verdict: Option<crate::Verdict> },
        /// The juries only: a member says that this new code cannot wait. Once for each proposal, before its vote. The
        /// proposal goes on meanwhile.
        AskUrgent { id: u64 },
        /// The juries only: may it take the short way? It is one vote then, open at once for seven days, with the
        /// Charter's quorum and two thirds.
        Urgent { id: u64, granted: bool },
        /// A sealed ballot on a recall or a censure, while the vote is open. A member may seal another one over it.
        Seal { id: u64, hash: String },
        /// Opens one's sealed ballot once the vote has closed. `salt` is the secret of the seal.
        Open { id: u64, choice: Choice, salt: String },
        /// The teller only: a proof has opened one of the sealed ballots. `once` is a number that each ballot has once.
        OpenHidden { id: u64, once: String, choice: Choice },
        /// The Senate only: the proposer took a senator's wording. The actions stay as they were proposed.
        Amend { id: u64, by: String, title: String, summary: String, link: Option<String> },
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
        /// The seal of a member's ballot on a recall, while it is not open.
        #[returns(Option<String>)]
        Sealed { id: u64, voter: String },
        /// Every member's seal once a secret vote has closed, by address. From then on they stay as they are.
        #[returns(Vec<(String, String)>)]
        ClosedSeals { id: u64, start_after: Option<String>, limit: Option<u32> },
        /// Was a ballot with this number opened?
        #[returns(bool)]
        Opened { id: u64, once: String },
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
        pub senate: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub civic: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub teller: Option<String>,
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
        /// A secret vote has closed, and its ballots are being opened.
        Opening,
        /// Between a charter change's two votes.
        Gap,
        Passed,
        Rejected,
        Queued,
        /// A jury considers whether it would break a promise of the Charter, Part I. Nothing moves meanwhile.
        Review,
        /// A jury found that it would.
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
        /// A vote that a contested review set aside. It is voted again, as a change to the Charter.
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        pub set_aside: Vec<Round>,
        /// A jury agreed that this new code cannot wait: one vote, and a short wait after it.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        pub urgent: bool,
        /// The rules this proposal is voted by: those in force when its deliberation began.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub rules: Option<VoteRules>,
        /// A secret vote: ballots handed in, and ballots opened so far.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub secret: Option<Secret>,
        /// The text as it was proposed, if the proposer took a senator's wording since.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub original: Option<Wording>,
    }
    #[cw_serde]
    pub struct Secret {
        pub sealed: u64,
        pub opened: u64,
        /// The last moment to open a ballot.
        pub until: u64,
    }
    #[cw_serde]
    pub struct Wording {
        pub title: String,
        pub summary: String,
        pub link: Option<String>,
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
        pub jury: Option<String>,
        #[serde(default)]
        pub senate: Option<String>,
        #[serde(default)]
        pub civic: Option<String>,
        pub rules: Option<TimelockRules>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// The Assembly only: an adopted proposal's actions, counted at `counted_at`.
        Queue {
            proposal_id: u64,
            kind: Kind,
            counted_at: u64,
            actions: Vec<Action>,
            /// New code that a jury found urgent: it waits like an ordinary decision.
            #[serde(default)]
            urgent: bool,
        },
        /// The Assembly only: a jury reviews a decision that still waits. It is not carried out before the verdict.
        Hold { proposal_id: u64 },
        /// The Assembly only: after the verdict, go on or drop it.
        Settle { proposal_id: u64, go_on: bool },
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
        /// Which vote do these actions need today, and why?
        #[returns(NeedsResponse)]
        Needs { actions: Vec<Action> },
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
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub jury: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub senate: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub civic: Option<String>,
        pub rules: TimelockRules,
        pub approved_code: Vec<String>,
        pub day_secs: u64,
        pub started: u64,
    }
    #[cw_serde]
    pub struct NeedsResponse {
        pub kind: Kind,
        /// One sentence for people, when it is more than an ordinary vote.
        pub why: Option<String>,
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
        /// A jury reviews it.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        pub held: bool,
        /// Dropped after a review. It is never carried out.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        pub dropped: bool,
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
    use crate::life::Honour;
    use crate::{JuryRules, Verdict};
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::{Binary, Uint128};

    #[cw_serde]
    pub struct InstantiateMsg {
        pub members: String,
        pub assembly: String,
        pub timelock: String,
        /// The common life, whose grants, honours and mosaics a jury may judge.
        #[serde(default)]
        pub civic: Option<String>,
        pub rules: Option<JuryRules>,
        /// The kinds of facts. Pattern, Myth and Epoch unless told otherwise.
        pub kinds: Option<Vec<String>>,
        /// Where the lot comes from. The League of Entropy's "quicknet" unless told otherwise.
        pub beacon: Option<Beacon>,
        /// Verdicts from the chain before, in their order.
        #[serde(default)]
        pub facts: Vec<Fact>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    /// Public randomness: many independent organisations sign the number of each round together, so nobody knows a
    /// round before its time (drand, scheme bls-unchained-g1-rfc9380).
    #[cw_serde]
    pub struct Beacon {
        pub public_key: Binary,
        /// When round 1 came, in Unix seconds, and the seconds between two rounds.
        pub genesis: u64,
        pub period: u64,
    }

    /// What a jury decides.
    #[cw_serde]
    pub enum Matter {
        /// Is this true of the world? For example the kind "Myth" with the value "Icarus".
        Fact { world: String, kind: String, value: String },
        /// Would this proposal break a promise of the Charter, Part I? `reason` names the promise.
        Review { proposal: u64, reason: String },
        /// Does one person hold all these memberships? If so, only `keep` stays. No reason is written here: it would
        /// be about a person.
        Double { keep: String, extra: Vec<String> },
        /// The citizens' panel: 99 members study a change to the Charter between its two votes, and advise. True means
        /// that they recommend it.
        Panel { proposal: u64 },
        /// Was this grant's work done and published?
        Grant { grant: u64 },
        /// Did what this honour was given for really happen?
        Honour { to: String, honour: Honour, fact: String },
        /// Is this new code so urgent that it cannot wait for two votes? `reason` says what would happen meanwhile, without
        /// the details that would help an attacker.
        Urgent { proposal: u64, reason: String },
        /// Does this mosaic keep the rules for what is written about worlds (Part VIII)?
        Mosaic { term: u32, entry: u32 },
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// Any member whose vote counts. One open case at a time for each member.
        Open { matter: Matter },
        /// Anyone, once the case's round of the beacon is out: seats the jury by lot.
        Draw { case: u64, signature: Binary },
        /// A juror's sealed answer: `life::seal` of ("case", the case, the draw, the juror, the answer, the salt), where
        /// the answer is true, false or contested. A juror may seal another one over it until the opening begins.
        Seal { case: u64, hash: String },
        /// Opens one's sealed answer, once the time to seal is over or everyone has sealed. Then it is final.
        OpenAnswer { case: u64, answer: Verdict, salt: String },
        /// The answer of a citizens' panel's member, which is public at once and final. Contested here means "in
        /// between". `note` is a sentence of advice.
        Answer {
            case: u64,
            answer: Verdict,
            #[serde(default)]
            note: Option<String>,
        },
        /// Anyone, once the time is over or the outcome is certain.
        Close { case: u64 },
        /// A juror takes the pay that waits for them, as far as the juries' purse holds it. The rest stays owed.
        ClaimPay {},
        /// Anyone, once the proposal's round of the beacon is out: draws the member who carries its lantern. See `lantern`
        /// in dao-jury.
        Light { proposal: u64, signature: Binary },
        /// The member with the lantern: the best case against the proposal, 1 to 2,000 letters. Another text may take its
        /// place until the vote opens. After that the first one is final.
        Against { proposal: u64, text: String },
        /// The timelock only.
        SetRules { rules: JuryRules },
        /// The timelock only.
        SetKinds { kinds: Vec<String> },
        /// The timelock only: the Assembly's verdict on a fact a jury decided, after an appeal.
        SetVerdict { world: String, kind: String, value: String, verdict: Verdict },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        #[returns(CaseResponse)]
        Case { id: u64 },
        /// The seal of a juror's answer, while it is not open.
        #[returns(Option<String>)]
        Sealed { case: u64, juror: String },
        /// Newest first.
        #[returns(Vec<CaseResponse>)]
        Cases { before: Option<u64>, limit: Option<u32> },
        /// Everything ever decided about a world, oldest first. The last verdict on a fact counts.
        #[returns(Vec<Fact>)]
        World { world: String },
        /// Every verdict on facts, oldest first, for a new chain. `after` is how many to pass over.
        #[returns(Vec<Fact>)]
        Facts { after: u64, limit: u32 },
        /// The first round of the beacon at this moment or later.
        #[returns(RoundResponse)]
        RoundFrom { at: u64 },
        /// What waits for this juror, and what the juries' purse holds and owes.
        #[returns(PayResponse)]
        Pay { addr: String },
        /// The case against a proposal, and who writes it. None before its deliberation begins.
        #[returns(Option<LanternResponse>)]
        Lantern { proposal: u64 },
        /// The public randomness of a round, for another contract's lot. An error if the signature is not that round's.
        #[returns(Binary)]
        Randomness { round: u64, signature: Binary },
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub members: String,
        pub assembly: String,
        pub timelock: String,
        pub rules: JuryRules,
        pub kinds: Vec<String>,
        pub beacon: Beacon,
        pub day_secs: u64,
    }

    #[cw_serde]
    pub struct PayResponse {
        /// Owed to this address, in udukat.
        pub owed: Uint128,
        /// Owed to all jurors together.
        pub owed_to_all: Uint128,
        /// What the contract holds to pay them with. Only a vote of the Assembly fills it.
        pub purse: Uint128,
    }

    #[cw_serde]
    pub struct RoundResponse {
        pub round: u64,
        pub at: u64,
    }

    /// The lantern of a proposal: one member, drawn by lot, writes the best case against it. It stops nothing.
    #[cw_serde]
    pub struct LanternResponse {
        /// The round of the beacon that draws the member. It is set by the moment deliberation began, so nobody chooses it.
        pub round: u64,
        pub round_at: u64,
        /// The member who carries it. None until somebody brings the round.
        pub bearer: Option<String>,
        pub text: Option<String>,
        pub written: Option<u64>,
        /// The time to draw, or to write a first text, is not over.
        pub open: bool,
        /// Until when a text can still be replaced: the vote opens then.
        pub final_from: u64,
    }

    #[cw_serde]
    pub enum Stage {
        /// Waiting for the round of the beacon, and for somebody to bring it.
        Lot,
        /// The jurors seal their answers. A panel's members give theirs.
        Open,
        /// The jurors open their sealed answers.
        Opening,
        /// Time is over or every answer is open: anyone may close it. If too few answered, that draws a second jury once.
        Ready,
        /// No verdict: nobody was drawn, or two juries in a row stayed silent.
        Lapsed,
        Decided { verdict: Verdict },
    }

    #[cw_serde]
    pub struct CaseResponse {
        pub id: u64,
        pub matter: Matter,
        pub by: String,
        pub opened: u64,
        /// The round of the beacon that seats this jury, and when it comes.
        pub round: u64,
        pub round_at: u64,
        /// Drawn among the first so many who joined.
        pub among: u64,
        pub closes: Option<u64>,
        /// Until when the jurors seal their answers. A panel seals nothing.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub seal_until: Option<u64>,
        /// Answers handed in under seal.
        #[serde(default)]
        pub sealed: u32,
        /// The first jury stayed silent, and this is the second one.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        pub redrawn: bool,
        pub seats: u32,
        pub needed: u32,
        #[serde(rename = "true")]
        pub yes: u32,
        #[serde(rename = "false")]
        pub no: u32,
        pub between: u32,
        /// What each juror who answers is paid when the case closes with a verdict, in udukat.
        pub pay: Uint128,
        pub stage: Stage,
        pub jurors: Vec<Juror>,
    }
    #[cw_serde]
    pub struct Juror {
        pub addr: String,
        pub answer: Option<Verdict>,
        /// Handed in an answer that is still sealed.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        pub sealed: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub note: Option<String>,
    }

    #[cw_serde]
    pub struct Fact {
        pub world: String,
        pub kind: String,
        pub value: String,
        pub verdict: Verdict,
        pub at: u64,
        /// The Assembly decided this on appeal.
        #[serde(default)]
        pub by_assembly: bool,
    }
}

pub mod senate {
    use crate::life::{SenateRules, Terms};
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::Binary;

    #[cw_serde]
    pub struct InstantiateMsg {
        pub members: String,
        pub assembly: String,
        pub timelock: String,
        pub jury: String,
        pub founder: String,
        pub rules: Option<SenateRules>,
        /// When the founding term ends. Fixed by the Charter, except in rehearsal.
        pub founding_until: Option<u64>,
        /// The chain before: its terms go on, and whoever sat keeps the seat.
        #[serde(default)]
        pub carried: Option<Carried>,
        /// The part of the chain that opens sealed ballots without saying whose they are (tools/dukat-chain/ballot). With one,
        /// a seal is a number that only a proof opens, and nobody opens their own ballot in their own name.
        #[serde(default)]
        pub teller: Option<String>,
        #[serde(default)]
        pub rehearsal: bool,
    }
    #[cw_serde]
    pub struct Carried {
        pub started: u64,
        pub founding_until: u64,
        pub seats: Vec<CarriedSeat>,
    }
    #[cw_serde]
    pub struct CarriedSeat {
        pub term: u32,
        pub seat: u8,
        pub holder: Holder,
    }

    #[cw_serde]
    pub struct Holder {
        pub addr: String,
        pub name: String,
        pub from: u64,
        /// When they left before the term ended.
        pub left: Option<u64>,
    }

    /// A senator's position on a proposal, with reasons. The Founder's in the founding term is the Senate's opinion.
    #[cw_serde]
    #[derive(Copy, Eq)]
    pub enum Stance {
        For,
        Against,
        /// For it, with the wording this senator suggested.
        Amended,
        /// A conflict of interest: this senator stays out.
        Interest,
    }

    #[cw_serde]
    #[derive(Copy, Eq)]
    pub enum Paper {
        Agenda,
        Report,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        /// A member stands for one seat in this election, while nominations are open.
        Stand { election: u32, seat: u8, name: String, statement: String, link: Option<String> },
        StandDown { election: u32 },
        /// A member whose vote counts backs a candidate, not themselves. As many candidates as they like.
        Endorse { election: u32, candidate: String },
        /// The seal of one paper for all seats: life::seal("election", election, stage, voter, ballot, salt). The ballot
        /// names seats and the numbers of the candidates approved, such as "3=1,4;14=". A member may seal another over
        /// it while the vote is open.
        Seal { election: u32, hash: String },
        Open { election: u32, ballot: String, salt: String },
        /// The teller only: a proof has opened one of the sealed ballots. `once` is a number that each ballot has once.
        OpenHidden { election: u32, stage: u8, once: String, ballot: String },
        /// Anyone brings the beacon's round that breaks a tie.
        Draw { election: u32, stage: u8, signature: Binary },
        /// Anyone, once the count is final: the winners get their seats.
        Count { election: u32 },

        /// Senators, and the Founder in the founding term, while a proposal is in deliberation.
        Position { proposal: u64, stance: Stance, reasons: String },
        /// Another wording for a proposal. Its proposer may take it.
        Suggest { proposal: u64, title: String, summary: String, link: Option<String>, reasons: String },
        /// The proposer takes the wording this senator suggested.
        Accept { proposal: u64, by: String },
        /// Any member, one open petition at a time.
        Petition { text: String, link: Option<String> },
        /// A senator, or the Founder in the founding term.
        Answer { petition: u64, text: String },
        /// The Senate's agenda, or its report at the end of a term.
        Publish { paper: Paper, text: String, link: Option<String> },

        /// The Founder in the founding term; later each senator who says so, until two thirds of the Senate do.
        Pause { reason: String },
        /// The same people, more than half of them. A pause never covers this.
        Lift {},
        Resign {},
        /// Anyone: this senator is no member any more.
        Release { seat: u8 },

        // The timelock only, carrying out what the Assembly decided.
        UpdateRules { rules: SenateRules },
        Recall { seat: u8, senator: String },
        Censure {},
        Ratify { days: u64 },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        /// All 27 seats in a term, this one unless told otherwise.
        #[returns(Vec<SeatResponse>)]
        Seats { term: Option<u32> },
        #[returns(OfficeResponse)]
        Office { addr: String },
        /// Did this member serve the whole of a term that has ended?
        #[returns(bool)]
        Served { addr: String, term: u32 },
        /// Elections under way and the last ones, newest first.
        #[returns(Vec<ElectionResponse>)]
        Elections { limit: Option<u32> },
        #[returns(ElectionResponse)]
        Election { id: u32 },
        #[returns(BallotResponse)]
        Ballot { election: u32, voter: String },
        /// Every member's seal once the vote has closed, by address. From then on they stay as they are.
        #[returns(Vec<(String, String)>)]
        ClosedSeals { election: u32, stage: u8, start_after: Option<String>, limit: Option<u32> },
        /// Was a ballot with this number opened?
        #[returns(bool)]
        Opened { election: u32, stage: u8, once: String },
        #[returns(bool)]
        Endorsed { election: u32, candidate: String, member: String },
        #[returns(OpinionResponse)]
        Opinion { proposal: u64 },
        /// Newest first.
        #[returns(Vec<PetitionResponse>)]
        Petitions { before: Option<u64>, limit: Option<u32> },
        #[returns(Vec<PaperResponse>)]
        Papers { before: Option<u64>, limit: Option<u32> },
        #[returns(PauseResponse)]
        Pause {},
        #[returns(Carried)]
        Carry {},
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub founder: String,
        pub founding: bool,
        pub terms: Terms,
        pub term: u32,
        pub term_starts: u64,
        pub term_ends: u64,
        pub seated: u32,
        pub rules: SenateRules,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub teller: Option<String>,
    }
    #[cw_serde]
    pub struct SeatResponse {
        pub seat: u8,
        pub holder: Option<Holder>,
    }
    #[cw_serde]
    pub struct OfficeResponse {
        /// The seat held now, and the one won for the next term.
        pub seat: Option<u8>,
        pub next: Option<u8>,
        /// May steer now: a senator, or the Founder in the founding term.
        pub steers: bool,
    }

    #[cw_serde]
    #[derive(Copy, Eq)]
    pub enum Occasion {
        Term,
        EmptySeat,
        Censure,
    }
    #[cw_serde]
    pub enum Stage {
        Soon,
        Nominations,
        Voting { stage: u8 },
        Opening { stage: u8 },
        /// Over. `Count` seats the winners.
        Ready,
        Counted,
    }
    #[cw_serde]
    pub struct ElectionResponse {
        pub id: u32,
        pub occasion: Occasion,
        pub term: u32,
        pub seats: Vec<u8>,
        pub opens: u64,
        pub closes: u64,
        pub votes_end: u64,
        pub opened_by: u64,
        pub runoff_ends: u64,
        pub runoff_opened_by: u64,
        /// When the winners sit down. 0: as soon as they are counted.
        pub takes_seat: u64,
        pub stage: Stage,
        pub candidates: Vec<CandidateResponse>,
        pub results: Vec<SeatResult>,
        /// Ballots handed in and opened: the first vote, then the runoff.
        pub sealed: [u64; 2],
        pub opened: [u64; 2],
        /// The rounds of the beacon that break ties, if there is one to break.
        pub lots: Vec<LotResponse>,
    }
    #[cw_serde]
    pub struct LotResponse {
        pub stage: u8,
        pub round: u64,
        pub round_at: u64,
        pub drawn: bool,
    }
    #[cw_serde]
    pub struct CandidateResponse {
        pub number: u32,
        pub addr: String,
        pub seat: u8,
        pub name: String,
        pub statement: String,
        pub link: Option<String>,
        pub endorsements: u64,
        pub needed: u64,
        pub stood_down: bool,
        /// Counted from the ballots opened so far.
        pub approvals: u64,
        pub runoff_votes: u64,
    }
    #[cw_serde]
    pub struct SeatResult {
        pub seat: u8,
        /// Opened ballots that named this seat.
        pub ballots: u64,
        pub runoff_ballots: u64,
        /// The two in the runoff, by number.
        pub runoff: Vec<u32>,
        pub outcome: Outcome,
    }
    #[cw_serde]
    pub enum Outcome {
        /// The vote, the opening or the runoff is still going on.
        Open,
        /// A tie waits for the beacon.
        Tie { stage: u8 },
        Empty,
        Won { number: u32 },
    }
    #[cw_serde]
    pub struct BallotResponse {
        /// May this member vote in the stage that is open now, or was last?
        pub may: bool,
        pub seals: [Option<String>; 2],
        pub opened: [bool; 2],
    }

    #[cw_serde]
    pub struct OpinionResponse {
        /// The side that more than half of the positions took. A conflict of interest is no position.
        pub opinion: Option<Stance>,
        pub positions: Vec<PositionResponse>,
        pub suggestions: Vec<SuggestionResponse>,
    }
    #[cw_serde]
    pub struct PositionResponse {
        pub by: String,
        /// None: the Founder.
        pub seat: Option<u8>,
        pub stance: Stance,
        pub reasons: String,
        pub at: u64,
    }
    #[cw_serde]
    pub struct SuggestionResponse {
        pub by: String,
        pub seat: Option<u8>,
        pub title: String,
        pub summary: String,
        pub link: Option<String>,
        pub reasons: String,
        pub taken: bool,
    }
    #[cw_serde]
    pub struct PetitionResponse {
        pub id: u64,
        pub by: String,
        pub text: String,
        pub link: Option<String>,
        pub at: u64,
        pub due: u64,
        pub answer: Option<AnswerResponse>,
    }
    #[cw_serde]
    pub struct AnswerResponse {
        pub by: String,
        pub seat: Option<u8>,
        pub text: String,
        pub at: u64,
    }
    #[cw_serde]
    pub struct PaperResponse {
        pub id: u64,
        pub paper: Paper,
        pub term: u32,
        pub by: String,
        pub seat: Option<u8>,
        pub text: String,
        pub link: Option<String>,
        pub at: u64,
    }
    #[cw_serde]
    pub struct PauseResponse {
        pub paused: bool,
        pub until: u64,
        pub reason: String,
        /// The Assembly ratified it.
        pub ratified: bool,
        /// When the Senate may pause again by itself.
        pub next_from: u64,
        /// Senators who ask for a pause, or for its end, and how many it takes.
        pub asked: Vec<u8>,
        pub asked_reason: String,
        pub needed: u32,
    }
}

pub mod civic {
    use super::jury::Matter;
    use crate::life::{CivicRules, Grant, Honour};
    use crate::Verdict;
    use cosmwasm_schema::{cw_serde, QueryResponses};
    use cosmwasm_std::{Binary, Uint128};

    #[cw_serde]
    pub struct InstantiateMsg {
        pub members: String,
        pub assembly: String,
        pub timelock: String,
        pub jury: String,
        pub senate: String,
        pub founder: String,
        /// The coin that grants are paid in.
        pub denom: String,
        pub rules: Option<CivicRules>,
        /// Honours from the chain before.
        #[serde(default)]
        pub honours: Vec<HonourResponse>,
        #[serde(default)]
        pub rehearsal: bool,
    }

    #[cw_serde]
    #[derive(Copy, Eq)]
    pub enum Event {
        /// The classic game whose world takes the most generations to settle.
        LongLife,
        /// The world grown by the most different members during the Games.
        SharedWorld,
    }

    #[cw_serde]
    pub enum ExecuteMsg {
        // The timelock only.
        SetRules { rules: CivicRules },
        /// With the grants' coins. `year` and `treasury` are the timelock's year and what it held when that began.
        Programme { seat: u8, year: u64, treasury: Uint128, grants: Vec<Grant> },
        GiveHonour { to: String, fact: String },

        /// The member who got the grant: the work is published here.
        Deliver { grant: u64, link: String },
        /// Anyone: pays the second half once nobody objected for a week, or gives it back if no work came in a year.
        Settle { grant: u64 },

        /// A member takes an honour the record shows they earned. Nobody has to.
        Claim { honour: Honour, fact: String },
        /// The right to say no, also later.
        Renounce { honour: Honour, fact: String },
        /// A validator begins the watch, in the first 30 days of a term.
        Watch {},

        /// Enters a world the sender recorded, or helped to grow, while the Games are on. The better entry counts.
        Enter { event: Event, world: String },
        /// 16 by 16 squares, row by row: 0 is empty, 1 to 9 are colours.
        Mosaic { title: String, squares: String },
        /// The mosaics a member approves of, in place of the ones before.
        Approve { entries: Vec<u32> },
        /// Anyone brings the beacon's round that breaks a tie between mosaics.
        Draw { term: u32, signature: Binary },

        // The juries only.
        Ask { matter: Matter },
        Judged { matter: Matter, verdict: Option<Verdict> },
    }

    #[cw_serde]
    #[derive(QueryResponses)]
    pub enum QueryMsg {
        #[returns(ConfigResponse)]
        Config {},
        /// While the Games are on, the Senate opens no new proposal.
        #[returns(bool)]
        Truce {},
        /// What is wrong with this programme, or None.
        #[returns(Option<String>)]
        CheckProgramme { seat: u8, year: u64, treasury: Uint128, grants: Vec<Grant> },
        /// What a field was granted in a year, in all.
        #[returns(Uint128)]
        Granted { seat: u8, year: u64 },
        /// Newest first.
        #[returns(Vec<GrantResponse>)]
        Grants { before: Option<u64>, limit: Option<u32> },
        #[returns(Vec<HonourResponse>)]
        HonoursOf { addr: String },
        /// Every honour, for a new chain. `after` is how many to pass over.
        #[returns(Vec<HonourResponse>)]
        Honours { after: u64, limit: u32 },
        #[returns(GamesResponse)]
        Games { term: Option<u32> },
        #[returns(Vec<u32>)]
        Approvals { term: u32, addr: String },
        #[returns(bool)]
        Watching { term: u32, addr: String },
        /// Who a case is about, so they do not sit on its jury.
        #[returns(Vec<String>)]
        Concerned { matter: Matter },
    }

    #[cw_serde]
    pub struct ConfigResponse {
        pub rules: CivicRules,
        pub denom: String,
        pub day_secs: u64,
    }
    #[cw_serde]
    pub struct HonourResponse {
        pub to: String,
        pub honour: Honour,
        pub fact: String,
        pub at: u64,
        /// A jury found that it never happened, or the member said no. It stays in the record and counts for nothing.
        #[serde(default)]
        pub ended: Option<Ended>,
    }
    #[cw_serde]
    #[derive(Copy, Eq)]
    pub enum Ended {
        Struck,
        Renounced,
    }
    #[cw_serde]
    pub enum GrantStage {
        Working,
        /// Published. The second half follows at `objections_until` if nobody objects.
        Published,
        /// A jury looks at the work.
        Judged,
        Paid,
        /// The second half went back to the treasury.
        Returned,
    }
    #[cw_serde]
    pub struct GrantResponse {
        pub id: u64,
        pub seat: u8,
        pub year: u64,
        pub to: String,
        pub amount: Uint128,
        pub purpose: String,
        pub granted: u64,
        pub due: u64,
        pub link: Option<String>,
        pub objections_until: Option<u64>,
        pub stage: GrantStage,
    }
    #[cw_serde]
    pub struct GamesResponse {
        pub term: u32,
        pub opens: u64,
        pub closes: u64,
        pub on: bool,
        /// Best first. The first is the winner once the Games are over.
        pub long_life: Vec<LongLife>,
        pub shared_world: Vec<SharedWorld>,
        pub mosaics: Vec<MosaicEntry>,
        /// The mosaic that won, once the Games are over and a tie is drawn.
        pub best_mosaic: Option<u32>,
        /// Two or more lead: the round of the beacon that decides, and when it comes.
        pub tie: Option<(u64, u64)>,
    }
    #[cw_serde]
    pub struct LongLife {
        pub by: String,
        pub world: String,
        pub generations: u64,
        pub cells: u32,
        pub at: u64,
    }
    #[cw_serde]
    pub struct SharedWorld {
        pub world: String,
        pub members: Vec<String>,
        pub generations: u64,
        pub last: u64,
    }
    #[cw_serde]
    pub struct MosaicEntry {
        pub id: u32,
        pub by: String,
        pub title: String,
        pub squares: String,
        pub approvals: u64,
        pub struck: bool,
    }
}

/// What our own chain answers a contract that asks about its record (tools/dukat-chain/app/contracts.go).
pub mod chain {
    use cosmwasm_schema::cw_serde;
    use cosmwasm_std::{from_json, Deps, Env, StdError, StdResult};
    use serde::de::DeserializeOwned;

    #[cw_serde]
    pub enum Question {
        /// bool: does the chain have this world?
        World(String),
        /// Option<Game>
        Game(String),
        /// Growers
        Growers { world: String, from: u64, to: u64 },
        /// u64: when this address last recorded a game, 0 if never.
        Played(String),
        /// bool: does this address run a validator?
        Keeps(String),
        /// Option<Licence>
        Licence(String),
    }
    #[cw_serde]
    pub struct Game {
        pub by: String,
        pub at: u64,
        pub level: u32,
        /// The world this one goes back to, itself if it is the first.
        pub root: String,
        pub generations: u64,
        /// Cells drawn at the start.
        pub cells: u32,
        /// It came to rest or into a cycle, or died.
        pub settled: bool,
    }
    #[cw_serde]
    pub struct Growers {
        pub members: Vec<String>,
        pub generations: u64,
        pub last: u64,
    }
    #[cw_serde]
    pub struct Licence {
        pub until: u64,
        pub revoked: bool,
        pub lied: bool,
    }

    /// None anywhere but on our own chain.
    pub fn ask<T: DeserializeOwned>(deps: Deps, env: &Env, question: &Question) -> StdResult<Option<T>> {
        if !crate::is_home(&env.block.chain_id) {
            return Ok(None);
        }
        let mut q = br#"{"custom":"#.to_vec();
        q.extend(cosmwasm_std::to_json_vec(question)?);
        q.push(b'}');
        let answer = deps
            .querier
            .raw_query(&q)
            .into_result()
            .map_err(|e| StdError::generic_err(e.to_string()))?
            .into_result()
            .map_err(StdError::generic_err)?;
        from_json(answer).map(Some)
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
