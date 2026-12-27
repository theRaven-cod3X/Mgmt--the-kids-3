//! The five contracts together on a simulated chain: the genesis, a spend voted by the Assembly and carried out by the
//! timelock after the wait, the founding term's rules, the Charter's two votes, members joining late, and the bounds.
//! The token factory's messages are accepted but not run here, so the treasury's coins are put in place by hand.

use cosmwasm_std::{coin, to_json_binary, Addr, Decimal, Empty, Timestamp, Uint128};
use cw_multi_test::{App, AppBuilder, ContractWrapper, Executor, StargateAccepting};
use dao_common::msg::assembly::{self, Choice, ProposalResponse, Status};
use dao_common::msg::{members, timelock, token, vesting};
use dao_common::{Action, Kind, Pool, FOUNDING_START, HANDOVER, SEED};

const DAY: u64 = 86_400;
const TIMELOCK: &str = "contract0";
const MEMBERS: &str = "contract1";
const ASSEMBLY: &str = "contract2";
const VESTING: &str = "contract3";
const TOKEN: &str = "contract4";
const DUKT: &str = "factory/contract4/udukat";
const ONE: u128 = 1_000_000;

struct Dao {
    app: App<cw_multi_test::BankKeeper, cosmwasm_std::testing::MockApi, cosmwasm_std::testing::MockStorage, cw_multi_test::FailingModule<Empty, Empty, Empty>, cw_multi_test::WasmKeeper<Empty, Empty>, cw_multi_test::StakeKeeper, cw_multi_test::DistributionKeeper, cw_multi_test::IbcFailingModule, cw_multi_test::GovFailingModule, StargateAccepting>,
}

fn a(s: &str) -> Addr {
    Addr::unchecked(s)
}

impl Dao {
    fn new() -> Self {
        Self::with_members(vec!["founder".into(), "alice".into(), "bob".into()])
    }

    fn with_members(initial: Vec<String>) -> Self {
        let mut app = AppBuilder::default().with_stargate(StargateAccepting).build(|_, _, _| {});
        app.update_block(|b| b.time = Timestamp::from_seconds(FOUNDING_START + DAY));
        macro_rules! store {
            ($c:ident) => {
                app.store_code(Box::new(ContractWrapper::new($c::execute, $c::instantiate, $c::query)))
            };
        }
        let (tl, mb, asm, vs, tk) = (store!(dao_timelock), store!(dao_members), store!(dao_assembly), store!(dukat_vesting), store!(dukat_token));
        let founder = a("founder");
        let admin = Some(TIMELOCK.to_string());
        let t = app
            .instantiate_contract(tl, founder.clone(), &timelock::InstantiateMsg { assembly: ASSEMBLY.into(), members: MEMBERS.into(), token: Some(TOKEN.into()), vesting: Some(VESTING.into()), jury: None, senate: None, civic: None, rules: None, rehearsal: false }, &[], "timelock", admin.clone())
            .unwrap();
        assert_eq!(t.as_str(), TIMELOCK);
        app.instantiate_contract(
            mb,
            founder.clone(),
            &members::InstantiateMsg {
                timelock: TIMELOCK.into(),
                founder: "founder".into(),
                initial,
                registrar: Some("server".into()),
                daily_cap: 50,
                maturity_days: None,
                jury: None,
                carried: vec![],
                founding_until: None,
                senate: None,
                chambers: vec![],
                rehearsal: false,
            },
            &[],
            "members",
            admin.clone(),
        )
        .unwrap();
        app.instantiate_contract(asm, founder.clone(), &assembly::InstantiateMsg { members: MEMBERS.into(), timelock: TIMELOCK.into(), founder: "founder".into(), rules: None, founding_until: None, jury: None, senate: None, civic: None, teller: None, rehearsal: false }, &[], "assembly", admin.clone())
            .unwrap();
        app.instantiate_contract(vs, founder.clone(), &vesting::InstantiateMsg { token: TOKEN.into(), team: "team".into(), start: None, end: None, rehearsal: false }, &[], "vesting", admin.clone())
            .unwrap();
        let tok = app
            .instantiate_contract(tk, founder, &token::InstantiateMsg { timelock: TIMELOCK.into(), vesting: VESTING.into(), symbol: None, uri: None, inflation: None, rehearsal: false }, &[], "dukat", admin)
            .unwrap();
        assert_eq!(tok.as_str(), TOKEN);
        // what the token factory's mints would have done
        app.init_modules(|router, _, storage| {
            router.bank.init_balance(storage, &a(TIMELOCK), vec![coin(9_333_333_600_000, DUKT)]).unwrap();
            router.bank.init_balance(storage, &a(VESTING), vec![coin(2_333_333_400_000, DUKT)]).unwrap();
        });
        Dao { app }
    }

    fn wait(&mut self, days: u64) {
        self.app.update_block(|b| b.time = b.time.plus_seconds(days * DAY));
    }
    fn now(&self) -> u64 {
        self.app.block_info().time.seconds()
    }
    fn propose(&mut self, by: &str, kind: Kind, actions: Vec<Action>) -> anyhow::Result<u64> {
        let msg = assembly::ExecuteMsg::Propose { kind, title: "A grant for the guide".into(), summary: "Pays for the wiki's translations.".into(), link: None, actions };
        self.app.execute_contract(a(by), a(ASSEMBLY), &msg, &[])?;
        let list: Vec<ProposalResponse> = self.app.wrap().query_wasm_smart(ASSEMBLY, &assembly::QueryMsg::Proposals { start_after: None, limit: Some(50) })?;
        Ok(list.last().unwrap().id)
    }
    fn vote(&mut self, by: &str, id: u64, choice: Choice) -> anyhow::Result<()> {
        self.app.execute_contract(a(by), a(ASSEMBLY), &assembly::ExecuteMsg::Vote { id, choice }, &[]).map(|_| ())
    }
    fn proposal(&self, id: u64) -> ProposalResponse {
        self.app.wrap().query_wasm_smart(ASSEMBLY, &assembly::QueryMsg::Proposal { id }).unwrap()
    }
    fn queue(&mut self, by: &str, id: u64) -> anyhow::Result<()> {
        self.app.execute_contract(a(by), a(ASSEMBLY), &assembly::ExecuteMsg::Queue { id }, &[]).map(|_| ())
    }
    fn execute(&mut self, id: u64) -> anyhow::Result<()> {
        self.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id }, &[]).map(|_| ())
    }
    /// Takes one decision all the way, by the majority it needs.
    fn decide(&mut self, actions: Vec<Action>) -> anyhow::Result<cw_multi_test::AppResponse> {
        let needs: timelock::NeedsResponse = self.app.wrap().query_wasm_smart(TIMELOCK, &timelock::QueryMsg::Needs { actions: actions.clone() })?;
        let id = self.propose("founder", needs.kind, actions)?;
        self.wait(21);
        for round in 0..self.proposal(id).rounds.len() {
            self.wait(if round > 0 { 30 } else { 0 });
            self.vote("alice", id, Choice::Yes)?;
            self.vote("bob", id, Choice::Yes)?;
            self.wait(14);
        }
        self.queue("founder", id)?;
        self.wait(14);
        let all: Vec<timelock::QueuedResponse> = self.app.wrap().query_wasm_smart(TIMELOCK, &timelock::QueryMsg::List { start_after: None, limit: Some(100) })?;
        self.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id: all.last().unwrap().id }, &[])
    }
    fn balance(&self, who: &str) -> u128 {
        self.app.wrap().query_balance(who, DUKT).unwrap().amount.u128()
    }
}

fn spend(to: &str, dukaty: u128) -> Action {
    Action::Spend { to: to.into(), amount: coin(dukaty * ONE, DUKT) }
}

#[test]
fn a_spend_goes_through_vote_wait_and_timelock() {
    let mut d = Dao::new();
    let id = d.propose("founder", Kind::Ordinary, vec![spend("grantee", 1_000)]).unwrap();
    assert_eq!(d.proposal(id).status, Status::Deliberation);
    assert!(d.vote("alice", id, Choice::Yes).is_err(), "no voting during deliberation");
    d.wait(21);
    assert_eq!(d.proposal(id).status, Status::Voting { round: 1 });
    d.vote("founder", id, Choice::Yes).unwrap();
    d.vote("alice", id, Choice::Yes).unwrap();
    d.vote("bob", id, Choice::No).unwrap();
    assert!(d.vote("bob", id, Choice::Yes).is_err(), "one ballot, final");
    assert!(d.vote("mallory", id, Choice::Yes).is_err(), "members only");
    assert!(d.queue("founder", id).is_err(), "not before the count");
    d.wait(14);
    assert_eq!(d.proposal(id).status, Status::Passed);
    assert!(d.queue("alice", id).is_err(), "in the founding term the Founder carries it out");
    d.queue("founder", id).unwrap();
    assert!(d.queue("founder", id).is_err(), "once");
    assert!(d.execute(1).is_err(), "a spend waits seven days");
    d.wait(6);
    assert!(d.execute(1).is_err());
    d.wait(1);
    d.execute(1).unwrap();
    assert_eq!(d.balance("grantee"), 1_000 * ONE);
    assert!(d.execute(1).is_err(), "once");
}

#[test]
fn nobody_but_the_assembly_reaches_the_timelock() {
    let mut d = Dao::new();
    let q = timelock::ExecuteMsg::Queue { proposal_id: 9, kind: Kind::Ordinary, counted_at: 0, actions: vec![spend("founder", 1)], urgent: false };
    assert!(d.app.execute_contract(a("founder"), a(TIMELOCK), &q, &[]).is_err());
    // the member list and the coin refuse everyone but the timelock
    let m = members::ExecuteMsg::UpdateMembers { add: vec!["sybil".into()], remove: vec![] };
    assert!(d.app.execute_contract(a("founder"), a(MEMBERS), &m, &[]).is_err());
    let t = token::ExecuteMsg::SetInflation { rate: Decimal::percent(5) };
    assert!(d.app.execute_contract(a("founder"), a(TOKEN), &t, &[]).is_err());
}

#[test]
fn a_lost_founder_key_stops_no_decision() {
    let mut d = Dao::new();
    let id = d.propose("founder", Kind::Ordinary, vec![spend("grantee", 1_000)]).unwrap();
    d.wait(21);
    d.vote("alice", id, Choice::Yes).unwrap();
    d.vote("bob", id, Choice::Yes).unwrap();
    d.wait(14 + 13);
    assert!(d.queue("alice", id).is_err(), "the Founder has 14 days");
    d.wait(1);
    assert!(d.queue("mallory", id).is_err(), "members only");
    d.queue("alice", id).unwrap();
    assert!(d.queue("founder", id).is_err(), "once");
    d.wait(6);
    assert!(d.execute(1).is_err(), "the timelock waits as long as ever");
    d.wait(1);
    d.execute(1).unwrap();
    assert_eq!(d.balance("grantee"), 1_000 * ONE);

    // What the Assembly refused, nobody hands over, however long ago.
    let no = d.propose("founder", Kind::Ordinary, vec![spend("grantee", 1_000)]).unwrap();
    d.wait(21);
    d.vote("alice", no, Choice::No).unwrap();
    d.wait(14 + 14);
    assert!(d.queue("alice", no).is_err());
}

#[test]
fn the_bounds_refuse_before_any_vote() {
    let mut d = Dao::new();
    // over 5% of the treasury is decided like a change to the Charter
    assert!(d.propose("founder", Kind::Ordinary, vec![spend("grantee", 500_000)]).is_err());
    // over a fifth of the treasury in one year: never
    assert!(d.propose("founder", Kind::Charter, vec![spend("grantee", 1_900_000)]).is_err());
    assert!(d.propose("founder", Kind::Ordinary, vec![Action::SetInflation { rate: Decimal::percent(6) }]).is_err());
    assert!(d.propose("founder", Kind::Ordinary, vec![Action::Execute { contract: MEMBERS.into(), msg: to_json_binary(&members::ExecuteMsg::Leave {}).unwrap(), funds: vec![] }]).is_err());
    assert!(d.propose("founder", Kind::Recall, vec![Action::SetMaturity { days: 10 }]).is_err());
    assert!(d.propose("founder", Kind::Ordinary, vec![Action::ApproveCode { checksum: "ABC".into() }]).is_err());
}

#[test]
fn a_charter_spend_needs_two_thirds_twice() {
    let mut d = Dao::new();
    let id = d.propose("founder", Kind::Charter, vec![spend("bridge-fund", 500_000)]).unwrap();
    assert_eq!(d.proposal(id).rounds.len(), 2);
    d.wait(21);
    for m in ["founder", "alice", "bob"] {
        d.vote(m, id, Choice::Yes).unwrap();
    }
    d.wait(14);
    assert_eq!(d.proposal(id).status, Status::Gap);
    assert!(d.queue("founder", id).is_err());
    d.wait(30);
    assert_eq!(d.proposal(id).status, Status::Voting { round: 2 });
    d.vote("founder", id, Choice::Yes).unwrap();
    d.vote("alice", id, Choice::Yes).unwrap();
    d.vote("bob", id, Choice::No).unwrap();
    d.wait(14);
    assert_eq!(d.proposal(id).status, Status::Passed, "two of three is two thirds");
    d.queue("founder", id).unwrap();
    d.wait(13);
    assert!(d.execute(1).is_err(), "the Charter's wait is 14 days");
    d.wait(1);
    d.execute(1).unwrap();
    assert_eq!(d.balance("bridge-fund"), 500_000 * ONE);
}

#[test]
fn too_few_voters_or_too_few_yes_and_it_fails() {
    let mut d = Dao::new();
    let id = d.propose("founder", Kind::Ordinary, vec![spend("grantee", 10)]).unwrap();
    d.wait(21);
    d.vote("founder", id, Choice::Yes).unwrap();
    d.vote("alice", id, Choice::No).unwrap();
    d.wait(14);
    assert_eq!(d.proposal(id).status, Status::Rejected, "half is not more than half");
    assert!(d.queue("founder", id).is_err());
}

#[test]
fn new_members_wait_and_initiatives_need_endorsers() {
    let mut d = Dao::new();
    // the Assembly adds carol; her vote counts only in votes that open 30 days after she joined
    let id = d.propose("founder", Kind::Ordinary, vec![Action::UpdateMembers { add: vec!["carol".into()], remove: vec![] }]).unwrap();
    d.wait(21);
    for m in ["founder", "alice", "bob"] {
        d.vote(m, id, Choice::Yes).unwrap();
    }
    d.wait(14);
    d.queue("founder", id).unwrap();
    d.wait(3);
    d.execute(1).unwrap();
    let joined = d.now();
    let w: members::MemberResponse = d.app.wrap().query_wasm_smart(MEMBERS, &members::QueryMsg::Member { addr: "carol".into(), at_height: None }).unwrap();
    assert_eq!(w.weight, Some(1));
    let second = d.propose("founder", Kind::Ordinary, vec![spend("grantee", 5)]).unwrap();
    d.wait(21);
    assert!(d.vote("carol", second, Choice::Yes).is_err(), "joined 21 days before the vote opened");
    assert!(d.propose("carol", Kind::Ordinary, vec![]).is_err(), "not yet a member whose vote counts");
    d.wait(30);
    assert!(d.now() >= joined + 30 * DAY);
    let init = d.propose("carol", Kind::Ordinary, vec![]).unwrap();
    let p = d.proposal(init);
    assert_eq!(p.status, Status::Initiative);
    assert_eq!(p.endorsements_needed, 10, "never fewer than ten");
    d.app.execute_contract(a("alice"), a(ASSEMBLY), &assembly::ExecuteMsg::Endorse { id: init }, &[]).unwrap();
    assert!(d.app.execute_contract(a("alice"), a(ASSEMBLY), &assembly::ExecuteMsg::Endorse { id: init }, &[]).is_err());
}

#[test]
fn initiatives_count_every_member_but_turnout_counts_only_voters() {
    let mut members = vec!["founder".into()];
    members.extend((1..1000).map(|i| format!("voter{i}")));
    let mut d = Dao::with_members(members);
    let first = d.propose("voter1", Kind::Ordinary, vec![]).unwrap();
    let join = members::ExecuteMsg::Register { addrs: vec!["newcomer".into()] };
    d.app.execute_contract(a("server"), a(MEMBERS), &join, &[]).unwrap();

    let id = d.propose("voter1", Kind::Ordinary, vec![]).unwrap();
    assert_eq!(d.proposal(first).endorsements_needed, 10, "the opening count stays fixed");
    assert_eq!(d.proposal(id).endorsements_needed, 11, "1% of all 1,001 members");
    let endorse = assembly::ExecuteMsg::Endorse { id };
    assert!(d.app.execute_contract(a("newcomer"), a(ASSEMBLY), &endorse, &[]).is_err());
    for i in 2..=10 {
        d.app.execute_contract(a(&format!("voter{i}")), a(ASSEMBLY), &endorse, &[]).unwrap();
    }
    assert_eq!(d.proposal(id).status, Status::Initiative);
    d.app.execute_contract(a("voter11"), a(ASSEMBLY), &endorse, &[]).unwrap();
    assert_eq!(d.proposal(id).status, Status::Deliberation);
    d.wait(21);
    d.vote("voter1", id, Choice::Yes).unwrap();
    assert_eq!(d.proposal(id).rounds[0].electorate, Some(1_000));
    assert!(d.vote("newcomer", id, Choice::Yes).is_err());
}

#[test]
fn after_the_handover_the_founder_proposes_like_any_member() {
    let mut d = Dao::new();
    d.app.update_block(|b| b.time = Timestamp::from_seconds(HANDOVER + DAY));
    let id = d.propose("founder", Kind::Ordinary, vec![spend("grantee", 1)]).unwrap();
    assert_eq!(d.proposal(id).status, Status::Initiative, "no longer straight to deliberation");
}

#[test]
fn migrate_only_to_code_the_assembly_approved() {
    let mut d = Dao::new();
    let code = d.app.store_code(Box::new(ContractWrapper::new(dao_members::execute, dao_members::instantiate, dao_members::query)));
    let info = d.app.wrap().query_wasm_code_info(code).unwrap();
    let approve = Action::ApproveCode { checksum: info.checksum.to_hex() };
    let move_on = Action::Migrate { contract: MEMBERS.into(), code_id: code, msg: to_json_binary(&Empty {}).unwrap() };
    for action in [&approve, &move_on] {
        assert!(d.propose("founder", Kind::Ordinary, vec![action.clone()]).is_err(), "new code needs two thirds, twice");
    }
    let err = d.decide(vec![move_on]).unwrap_err();
    assert!(format!("{err:?}").contains("approved by vote"), "{err:?}");

    // a new contract is started the same way: only approved code, with the timelock as its admin
    let init = members::InstantiateMsg { timelock: TIMELOCK.into(), founder: "founder".into(), initial: vec![], registrar: None, daily_cap: 0, maturity_days: None, jury: None, carried: vec![], founding_until: None, senate: None, chambers: vec![], rehearsal: false };
    let begin = Action::Instantiate { code_id: code, label: "guests".into(), msg: to_json_binary(&init).unwrap() };
    let first = d.decide(vec![begin.clone()]);
    assert!(format!("{:?}", first.unwrap_err()).contains("approved by vote"));
    d.decide(vec![approve]).unwrap();
    let made = d.decide(vec![begin]).unwrap();
    let at = made.events.iter().find(|e| e.ty == "instantiate").unwrap().attributes[0].value.clone();
    let info = d.app.wrap().query_wasm_contract_info(at).unwrap();
    assert_eq!(info.admin.as_deref(), Some(TIMELOCK));
}

#[test]
fn the_teams_share_opens_by_the_charters_calendar() {
    let mut d = Dao::new();
    let claim = vesting::ExecuteMsg::Claim { pool: "team".into() };
    assert!(d.app.execute_contract(a("founder"), a(VESTING), &claim, &[]).is_err(), "only the team's address");
    // the contract is made one day after 25 April 2027; 100 days later the seed and 101 of the other 1,096 days are open
    d.wait(100);
    d.app.execute_contract(a("team"), a(VESTING), &claim, &[]).unwrap();
    let rest = Uint128::new(2_333_333_400_000 - SEED);
    assert_eq!(Uint128::new(d.balance("team")), Uint128::new(SEED) + rest.multiply_ratio(101u64, (HANDOVER - FOUNDING_START) / DAY));
}

#[test]
fn licences_reserve_and_training_live_on_our_own_chain() {
    let mut d = Dao::new();
    let operator = format!("dukatvaloper1{}", "q".repeat(38));
    let grant = |until| Action::GrantLicence { operator: operator.clone(), until };
    let recall = || Action::RevokeLicence { operator: operator.clone() };
    let fund = |pool, amount| Action::FundPool { pool, amount: coin(amount, "udukat") };
    let task = |trainers_needed| Action::PostTask { id: "faq-1".into(), reward: Uint128::new(ONE), spec_hash: "a1".repeat(32), auditor: "alice".into(), trainers_needed };
    let why = |d: &Dao, kind, action: Action| -> String {
        let answer: Option<String> = d.app.wrap().query_wasm_smart(TIMELOCK, &timelock::QueryMsg::CheckActions { kind, actions: vec![action] }).unwrap();
        answer.unwrap_or_default()
    };
    let upgrade = |name: &str| Action::Upgrade { name: name.into(), program: "ab".repeat(32) };
    let later = d.now() + 1_000 * DAY;
    for action in [grant(later), fund(Pool::Training, 1), task(2), Action::CancelTask { id: "faq-1".into() }, Action::StakeTreasury { amount: Uint128::zero() }, upgrade("v2")] {
        assert!(why(&d, Kind::Ordinary, action).contains("our own chain"), "Neutron has none of these");
    }
    assert!(why(&d, Kind::Recall, recall()).contains("our own chain"));

    d.app.update_block(|b| b.chain_id = "dukat-workshop-1".into());
    d.app.init_modules(|router, _, storage| router.bank.init_balance(storage, &a(TIMELOCK), vec![coin(1_000 * ONE, "udukat")]).unwrap());
    assert_eq!(why(&d, Kind::Ordinary, grant(later)), "");
    assert!(why(&d, Kind::Ordinary, grant(d.now())).contains("future"));
    assert!(why(&d, Kind::Ordinary, Action::GrantLicence { operator: "alice".into(), until: later }).contains("operator address"));
    assert_eq!(why(&d, Kind::Recall, recall()), "");
    assert!(why(&d, Kind::Ordinary, recall()).contains("two thirds"));
    assert!(why(&d, Kind::Recall, grant(later)).contains("removes a person"));
    assert_eq!(why(&d, Kind::Ordinary, task(2)), "");
    assert!(why(&d, Kind::Ordinary, task(1)).contains("2 to 9"));
    assert!(why(&d, Kind::Ordinary, Action::FundPool { pool: Pool::Training, amount: coin(1, DUKT) }).contains("hold dukáty"));

    // 5% of 1,000 may be staked by an ordinary vote; everything may be taken back
    let stake = |amount| Action::StakeTreasury { amount: Uint128::new(amount) };
    assert_eq!(why(&d, Kind::Ordinary, stake(50 * ONE)), "");
    assert_eq!(why(&d, Kind::Ordinary, stake(0)), "");
    assert!(why(&d, Kind::Ordinary, stake(50 * ONE + 1)).contains("change to the Charter"));
    assert_eq!(why(&d, Kind::Charter, stake(500 * ONE)), "");

    // a new version of the program has a plain name and an exact checksum
    assert!(why(&d, Kind::Ordinary, upgrade("v2")).contains("New code"));
    assert_eq!(why(&d, Kind::Charter, upgrade("v2")), "");
    assert!(why(&d, Kind::Ordinary, upgrade("V 2")).contains("up to 30"));
    assert!(why(&d, Kind::Ordinary, Action::Upgrade { name: "v2".into(), program: "ab".into() }).contains("SHA-256"));

    // 3% of 1,000 may go to the reserve in a year, in however many parts
    assert!(why(&d, Kind::Ordinary, fund(Pool::Validators, 30 * ONE + 1)).contains("At most 3%"));
    assert_eq!(why(&d, Kind::Ordinary, fund(Pool::Training, 40 * ONE)), "");
    let id = d.propose("founder", Kind::Ordinary, vec![fund(Pool::Validators, 20 * ONE)]).unwrap();
    d.wait(21);
    d.vote("alice", id, Choice::Yes).unwrap();
    d.wait(14);
    d.queue("founder", id).unwrap();
    d.wait(6);
    assert!(d.execute(1).is_err(), "it is a spend: seven days");
    d.wait(1);
    d.execute(1).unwrap();
    assert_eq!(why(&d, Kind::Ordinary, fund(Pool::Validators, 10 * ONE)), "");
    assert!(why(&d, Kind::Ordinary, fund(Pool::Validators, 10 * ONE + 1)).contains("At most 3%"));
    d.wait(365);
    assert_eq!(why(&d, Kind::Ordinary, fund(Pool::Validators, 30 * ONE)), "", "a new year");
}
