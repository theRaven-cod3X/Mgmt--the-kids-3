//! The Senate and the common life together with the rest of the DAO, on a rehearsal chain of our own where a Charter
//! day is a minute: the founding term, the first elections under seal, what senators do, recall and censure, the
//! emergency pause, grants, honours, the Games, the citizens' panel and sleeping members. The chain's own record of
//! games and validators is played by `Chain`.

use anyhow::bail;
use bls12_381::hash_to_curve::{ExpandMsgXmd, HashToCurve};
use bls12_381::{G1Affine, G1Projective, G2Affine, G2Projective, Scalar};
use cosmwasm_std::{coin, to_json_binary, Addr, Api, Binary, BlockInfo, CustomQuery, Decimal, Empty, Querier, Storage, Timestamp, Uint128};
use cw_multi_test::{App, AppResponse, BasicAppBuilder, ContractWrapper, CosmosRouter, Executor, Module};
use dao_common::life::{seal, CivicRules, Grant, Honour, SenateRules};
use dao_common::msg::assembly::{self, Choice, ProposalResponse, Status};
use dao_common::msg::chain::{Game, Growers, Licence, Question};
use dao_common::msg::civic::{self, Ended, Event, GamesResponse, GrantStage, HonourResponse};
use dao_common::msg::jury::{self, Beacon, CaseResponse, Matter};
use dao_common::msg::senate::{self, ElectionResponse, OfficeResponse, Outcome, Paper, SeatResponse, Stage, Stance};
use dao_common::msg::{members, timelock};
use dao_common::{Action, Kind, Verdict};
use serde::{Deserialize, Serialize};
use sha2_old::{Digest, Sha256};
use std::cell::RefCell;
use std::rc::Rc;

const DAY: u64 = 60;
const START: u64 = 1_800_000_000;
/// The founding term: 130 days, as in a practice chain.
const FOUNDING: u64 = 130 * DAY;
const DENOM: &str = "udukat";
const TIMELOCK: &str = "contract0";
const MEMBERS: &str = "contract1";
const ASSEMBLY: &str = "contract2";
const JURY: &str = "contract3";
const SENATE: &str = "contract4";
const CIVIC: &str = "contract5";

fn a(s: &str) -> Addr {
    Addr::unchecked(s)
}
fn key() -> Scalar {
    Scalar::from(20_270_425)
}
fn sign(round: u64) -> Binary {
    let message = Sha256::digest(&round.to_be_bytes());
    let point = <G1Projective as HashToCurve<ExpandMsgXmd<Sha256>>>::hash_to_curve(&message, b"BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_");
    G1Affine::from(point * key()).to_compressed().to_vec().into()
}
fn why<T>(r: anyhow::Result<T>) -> String {
    r.err().expect("refused").root_cause().to_string()
}
fn salt() -> String {
    "5a".repeat(32)
}

/// What tools/dukat-chain answers.
#[derive(Default)]
struct Record {
    games: Vec<(String, Game)>,
    keepers: Vec<String>,
    licences: Vec<(String, Licence)>,
}
struct Chain(Rc<RefCell<Record>>);

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(transparent)]
struct Ask(Question);
impl CustomQuery for Ask {}
impl schemars::JsonSchema for Ask {
    fn schema_name() -> String {
        "Ask".into()
    }
    fn json_schema(g: &mut schemars::gen::SchemaGenerator) -> schemars::schema::Schema {
        String::json_schema(g)
    }
}

impl Module for Chain {
    type ExecT = Empty;
    type QueryT = Ask;
    type SudoT = Empty;
    fn execute<E, Q: CustomQuery>(&self, _: &dyn Api, _: &mut dyn Storage, _: &dyn CosmosRouter<ExecC = E, QueryC = Q>, _: &BlockInfo, _: Addr, _: Empty) -> anyhow::Result<AppResponse> {
        bail!("nothing")
    }
    fn sudo<E, Q: CustomQuery>(&self, _: &dyn Api, _: &mut dyn Storage, _: &dyn CosmosRouter<ExecC = E, QueryC = Q>, _: &BlockInfo, _: Empty) -> anyhow::Result<AppResponse> {
        bail!("nothing")
    }
    fn query(&self, _: &dyn Api, _: &dyn Storage, _: &dyn Querier, _: &BlockInfo, q: Ask) -> anyhow::Result<Binary> {
        let r = self.0.borrow();
        let game = |id: &str| r.games.iter().find(|(w, _)| w == id).map(|(_, g)| g.clone());
        Ok(match q.0 {
            Question::World(id) => to_json_binary(&game(&id).is_some())?,
            Question::Game(id) => to_json_binary(&game(&id))?,
            Question::Growers { world, from, to } => {
                let mine: Vec<&Game> = r.games.iter().map(|(_, g)| g).filter(|g| g.root == world && g.at >= from && g.at < to).collect();
                let mut members: Vec<String> = mine.iter().map(|g| g.by.clone()).collect();
                members.sort();
                members.dedup();
                let max = |f: fn(&Game) -> u64| mine.iter().map(|g| f(g)).max().unwrap_or(0);
                to_json_binary(&Growers { members, generations: max(|g| g.generations), last: max(|g| g.at) })?
            }
            Question::Played(who) => to_json_binary(&r.games.iter().filter(|(_, g)| g.by == who).map(|(_, g)| g.at).max().unwrap_or(0))?,
            Question::Keeps(who) => to_json_binary(&r.keepers.contains(&who))?,
            Question::Licence(who) => to_json_binary(&r.licences.iter().find(|(w, _)| *w == who).map(|(_, l)| l.clone()))?,
        })
    }
}

type Bank = cw_multi_test::BankKeeper;
type OurApp = App<Bank, cosmwasm_std::testing::MockApi, cosmwasm_std::testing::MockStorage, Chain, cw_multi_test::WasmKeeper<Empty, Ask>>;

struct Dao {
    app: OurApp,
    record: Rc<RefCell<Record>>,
}

fn grown(count: usize) -> Dao {
    let record = Rc::new(RefCell::new(Record::default()));
    let mut app: OurApp = BasicAppBuilder::<Empty, Ask>::new_custom().with_custom(Chain(record.clone())).build(|router, _, store| {
        router.bank.init_balance(store, &a(TIMELOCK), vec![coin(9_000_000_000_000, DENOM)]).unwrap();
    });
    app.update_block(|b| {
        b.time = Timestamp::from_seconds(START);
        b.chain_id = "dukat-workshop-test".into();
    });
    macro_rules! begin {
        ($c:ident, $msg:expr) => {{
            let code = app.store_code(Box::new(ContractWrapper::new_with_empty($c::execute, $c::instantiate, $c::query)));
            app.instantiate_contract(code, a("m00"), &$msg, &[], stringify!($c), Some(TIMELOCK.to_string())).unwrap()
        }};
    }
    let s = |x: &str| Some(x.to_string());
    let until = Some(START + FOUNDING);
    begin!(dao_timelock, timelock::InstantiateMsg {
        assembly: ASSEMBLY.into(), members: MEMBERS.into(), token: None, vesting: None, jury: s(JURY), senate: s(SENATE), civic: s(CIVIC), rules: None, rehearsal: true,
    });
    begin!(dao_members, members::InstantiateMsg {
        timelock: TIMELOCK.into(), founder: "m00".into(), initial: (0..count).map(|n| format!("m{n:02}")).collect(), registrar: s("server"), daily_cap: 50,
        maturity_days: None, jury: s(JURY), carried: vec![], founding_until: until, senate: s(SENATE),
        chambers: [ASSEMBLY, JURY, SENATE, CIVIC].map(String::from).to_vec(), rehearsal: true,
    });
    begin!(dao_assembly, assembly::InstantiateMsg {
        members: MEMBERS.into(), timelock: TIMELOCK.into(), founder: "m00".into(), rules: None, founding_until: until, jury: s(JURY), senate: s(SENATE), civic: s(CIVIC), rehearsal: true,
    });
    let public_key = G2Affine::from(G2Projective::generator() * key()).to_compressed().to_vec().into();
    begin!(dao_jury, jury::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), civic: s(CIVIC), rules: None, kinds: None,
        beacon: Some(Beacon { public_key, genesis: 1_700_000_000, period: 3 }), facts: vec![], rehearsal: true,
    });
    begin!(dao_senate, senate::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), jury: JURY.into(), founder: "m00".into(), rules: None,
        founding_until: until, carried: None, rehearsal: true,
    });
    let last = begin!(dao_civic, civic::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), jury: JURY.into(), senate: SENATE.into(), founder: "m00".into(),
        denom: DENOM.into(), rules: None, honours: vec![], rehearsal: true,
    });
    assert_eq!(last.as_str(), CIVIC);
    Dao { app, record }
}

impl Dao {
    fn now(&self) -> u64 {
        self.app.block_info().time.seconds()
    }
    fn wait(&mut self, seconds: u64) {
        self.app.update_block(|b| b.time = b.time.plus_seconds(seconds));
    }
    fn until(&mut self, at: u64) {
        assert!(at >= self.now(), "the clock runs forward");
        self.app.update_block(|b| b.time = Timestamp::from_seconds(at));
    }
    fn senate(&mut self, by: &str, msg: senate::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(SENATE), &msg, &[])
    }
    fn civic(&mut self, by: &str, msg: civic::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(CIVIC), &msg, &[])
    }
    fn assembly(&mut self, by: &str, msg: assembly::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(ASSEMBLY), &msg, &[])
    }
    fn members(&mut self, by: &str, msg: members::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(MEMBERS), &msg, &[])
    }
    fn jury(&mut self, by: &str, msg: jury::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(JURY), &msg, &[])
    }
    fn ask<T: serde::de::DeserializeOwned>(&self, whom: &str, q: &impl Serialize) -> T {
        self.app.wrap().query_wasm_smart(whom, q).unwrap()
    }
    fn election(&self, id: u32) -> ElectionResponse {
        self.ask(SENATE, &senate::QueryMsg::Election { id })
    }
    fn office(&self, who: &str) -> OfficeResponse {
        self.ask(SENATE, &senate::QueryMsg::Office { addr: who.into() })
    }
    fn holder(&self, seat: u8) -> Option<String> {
        let all: Vec<SeatResponse> = self.ask(SENATE, &senate::QueryMsg::Seats { term: None });
        assert_eq!(all.len(), 27);
        all[seat as usize - 1].holder.clone().filter(|h| h.left.is_none()).map(|h| h.addr)
    }
    fn stand(&mut self, election: u32, who: &str, seat: u8) -> anyhow::Result<AppResponse> {
        self.senate(who, senate::ExecuteMsg::Stand { election, seat, name: who.to_uppercase(), statement: "I will listen.".into(), link: None })
    }
    fn endorse(&mut self, election: u32, candidate: &str, by: &[&str]) {
        for b in by {
            self.senate(b, senate::ExecuteMsg::Endorse { election, candidate: candidate.into() }).unwrap();
        }
    }
    fn seal(&mut self, election: u32, stage: u8, who: &str, ballot: &str) -> anyhow::Result<AppResponse> {
        let hash = seal("election", election.into(), stage, who, ballot, &salt());
        self.senate(who, senate::ExecuteMsg::Seal { election, hash })
    }
    fn open(&mut self, election: u32, who: &str, ballot: &str) -> anyhow::Result<AppResponse> {
        self.senate(who, senate::ExecuteMsg::Open { election, ballot: ballot.into(), salt: salt() })
    }
    /// A whole stage: everyone seals, the vote closes, everyone opens.
    fn poll(&mut self, election: u32, stage: u8, papers: &[(&str, &str)]) {
        for (who, ballot) in papers {
            self.seal(election, stage, who, ballot).unwrap();
        }
        let e = self.election(election);
        self.until(if stage == 1 { e.votes_end } else { e.runoff_ends });
        for (who, ballot) in papers {
            self.open(election, who, ballot).unwrap();
        }
        self.until(if stage == 1 { e.opened_by } else { e.runoff_opened_by });
    }
    fn propose(&mut self, by: &str, kind: Kind, actions: Vec<Action>) -> anyhow::Result<u64> {
        self.assembly(by, assembly::ExecuteMsg::Propose { kind, title: "A decision".into(), summary: "Why.".into(), link: None, actions })?;
        let all: Vec<ProposalResponse> = self.ask(ASSEMBLY, &assembly::QueryMsg::Proposals { start_after: None, limit: Some(50) });
        Ok(all.last().unwrap().id)
    }
    fn proposal(&self, id: u64) -> ProposalResponse {
        self.ask(ASSEMBLY, &assembly::QueryMsg::Proposal { id })
    }
    /// Every member votes yes, or seals a yes and opens it.
    fn adopt(&mut self, id: u64, voters: usize) {
        for round in self.proposal(id).rounds {
            self.until(round.opens);
            for n in 0..voters {
                let who = format!("m{n:02}");
                let msg = if self.proposal(id).kind == Kind::Recall {
                    assembly::ExecuteMsg::Seal { id, hash: seal("proposal", id, 1, &who, "yes", &salt()) }
                } else {
                    assembly::ExecuteMsg::Vote { id, choice: Choice::Yes }
                };
                self.assembly(&who, msg).unwrap();
            }
            self.until(round.closes);
        }
        if self.proposal(id).status == Status::Opening {
            for n in 0..voters {
                self.assembly(&format!("m{n:02}"), assembly::ExecuteMsg::Open { id, choice: Choice::Yes, salt: salt() }).unwrap();
            }
        }
        assert_eq!(self.proposal(id).status, Status::Passed);
    }
    fn carry_out(&mut self, id: u64) -> anyhow::Result<AppResponse> {
        self.assembly("m00", assembly::ExecuteMsg::Queue { id })?;
        let all: Vec<timelock::QueuedResponse> = self.ask(TIMELOCK, &timelock::QueryMsg::List { start_after: None, limit: Some(100) });
        let q = all.last().unwrap();
        self.until(q.ready_at.max(self.now()));
        self.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id: q.id }, &[])
    }
    /// A jury: everyone drawn gives the same answer.
    fn judge(&mut self, by: &str, matter: Matter, answer: Verdict) -> CaseResponse {
        self.jury(by, jury::ExecuteMsg::Open { matter }).unwrap();
        let all: Vec<CaseResponse> = self.ask(JURY, &jury::QueryMsg::Cases { before: None, limit: Some(1) });
        let c = &all[0];
        self.until(c.round_at);
        self.jury("anyone", jury::ExecuteMsg::Draw { case: c.id, signature: sign(c.round) }).unwrap();
        let c: CaseResponse = self.ask(JURY, &jury::QueryMsg::Case { id: c.id });
        for j in &c.jurors {
            self.jury(&j.addr, jury::ExecuteMsg::Answer { case: c.id, answer, note: None }).unwrap();
        }
        self.jury("anyone", jury::ExecuteMsg::Close { case: c.id }).unwrap();
        self.ask(JURY, &jury::QueryMsg::Case { id: c.id })
    }
    fn honours(&self, who: &str) -> Vec<HonourResponse> {
        self.ask(CIVIC, &civic::QueryMsg::HonoursOf { addr: who.into() })
    }
    fn games(&self) -> GamesResponse {
        self.ask(CIVIC, &civic::QueryMsg::Games { term: None })
    }
    fn balance(&self, who: &str) -> u128 {
        self.app.wrap().query_balance(who, DENOM).unwrap().amount.u128()
    }
    /// Seats m01 to m`n` on seats 1 to n, unopposed, in the first election.
    fn first_senate(&mut self, n: usize) {
        let e = self.election(1);
        self.until(e.opens.max(self.now()));
        let everyone: Vec<String> = (0..12).map(|n| format!("m{n:02}")).collect();
        for s in 1..=n {
            let who = format!("m{s:02}");
            self.stand(1, &who, s as u8).unwrap();
            let by: Vec<&str> = everyone.iter().map(String::as_str).filter(|w| *w != who).take(10).collect();
            self.endorse(1, &who, &by);
        }
        self.until(e.closes);
        let paper = (1..=n).map(|s| format!("{s}={s}")).collect::<Vec<_>>().join(";");
        self.poll(1, 1, &[("m00", &paper), ("m11", &paper)]);
        self.senate("anyone", senate::ExecuteMsg::Count { election: 1 }).unwrap();
        self.until(e.takes_seat);
    }
}

#[test]
fn the_first_senate_is_elected_under_seal() {
    let mut d = grown(14);
    let c: senate::ConfigResponse = d.ask(SENATE, &senate::QueryMsg::Config {});
    assert_eq!((c.founding, c.term, c.seated, c.term_ends), (true, 0, 0, START + FOUNDING));
    let e = d.election(1);
    // the Charter's calendar: 120 and 60 days before, 21 days, a week each for opening, runoff and opening
    let day = |t: u64| (t - START) / DAY;
    assert_eq!([e.opens, e.closes, e.votes_end, e.opened_by, e.runoff_ends, e.runoff_opened_by, e.takes_seat].map(day), [10, 70, 91, 98, 105, 112, 130]);
    assert_eq!(e.stage, Stage::Soon);
    assert!(why(d.stand(1, "m01", 3)).contains("not open now"));

    d.until(e.opens);
    assert!(why(d.stand(1, "stranger", 3)).contains("Only members"));
    assert!(why(d.stand(1, "m01", 28)).contains("not up for election"));
    for (who, seat) in [("m01", 3), ("m02", 3), ("m03", 3), ("m04", 14), ("m05", 14), ("m06", 7)] {
        d.stand(1, who, seat).unwrap();
    }
    assert!(why(d.stand(1, "m01", 4)).contains("One person, one seat"));
    assert!(why(d.senate("m01", senate::ExecuteMsg::Endorse { election: 1, candidate: "m01".into() })).contains("Others endorse"));
    let ten = ["m00", "m07", "m08", "m09", "m10", "m11", "m12", "m13", "m06"];
    for who in ["m01", "m02", "m03", "m04", "m05"] {
        d.endorse(1, who, &ten);
    }
    d.endorse(1, "m01", &["m02"]);
    d.endorse(1, "m02", &["m01"]);
    d.endorse(1, "m03", &["m01"]);
    d.endorse(1, "m04", &["m01"]);
    d.endorse(1, "m05", &["m01"]);
    assert!(why(d.senate("m00", senate::ExecuteMsg::Endorse { election: 1, candidate: "m01".into() })).contains("One endorsement"));
    // m06 found nobody and stays off the paper

    d.until(e.closes);
    assert_eq!(d.election(1).stage, Stage::Voting { stage: 1 });
    assert!(why(d.senate("m06", senate::ExecuteMsg::StandDown { election: 1 })).contains("papers are out"));
    assert!(why(d.seal(1, 1, "stranger", "3=1")).contains("Your vote counts"));
    // seat 3: m01 on 3 of 4, seat 14: a tie of two on 2 of 4 each
    d.seal(1, 1, "m07", "3=2;14=5").unwrap(); // and changes their mind
    assert!(why(d.open(1, "m07", "3=2;14=5")).contains("after a vote has closed"));
    d.poll(1, 1, &[("m07", "3=1,2;14=4"), ("m08", "3=1;14=5"), ("m09", "3=1,3;14=4"), ("m10", "3=2;14=5;7=6")]);
    let e = d.election(1);
    assert_eq!((e.sealed, e.opened, &e.stage), ([4, 0], [4, 0], &Stage::Voting { stage: 2 }));
    let of = |e: &ElectionResponse, seat: u8| e.results[seat as usize - 1].clone();
    assert_eq!((of(&e, 3).ballots, of(&e, 3).outcome), (4, Outcome::Won { number: 1 }));
    assert_eq!((of(&e, 14).runoff, of(&e, 14).outcome), (vec![4, 5], Outcome::Open));
    assert_eq!(of(&e, 7).outcome, Outcome::Empty, "nobody endorsed m06");
    d.senate("anyone", senate::ExecuteMsg::Count { election: 1 }).unwrap();
    assert_eq!((d.office("m01").seat, d.office("m01").next), (None, Some(3)));

    // the runoff ties as well, and the beacon decides
    d.poll(1, 2, &[("m07", "14=4"), ("m08", "14=5"), ("m09", "14=4,5"), ("m10", "14=1")]);
    let e = d.election(1);
    assert_eq!((of(&e, 14).runoff_ballots, of(&e, 14).outcome), (2, Outcome::Tie { stage: 2 }));
    assert!(why(d.senate("anyone", senate::ExecuteMsg::Count { election: 1 })).contains("nothing new"));
    let lot = &e.lots[0];
    assert!(lot.round_at >= e.runoff_opened_by + 30, "nobody knew it while ballots could be held back");
    assert!(why(d.senate("anyone", senate::ExecuteMsg::Draw { election: 1, stage: 2, signature: sign(lot.round - 1) })).contains("not round"));
    d.senate("anyone", senate::ExecuteMsg::Draw { election: 1, stage: 2, signature: sign(lot.round) }).unwrap();
    d.senate("anyone", senate::ExecuteMsg::Count { election: 1 }).unwrap();
    assert_eq!(d.election(1).stage, Stage::Counted);
    assert_eq!(d.holder(3), None, "the old term is not over");
    d.until(e.takes_seat);
    assert_eq!(d.holder(3).as_deref(), Some("m01"));
    assert!(["m04", "m05"].contains(&d.holder(14).unwrap().as_str()));
    let c: senate::ConfigResponse = d.ask(SENATE, &senate::QueryMsg::Config {});
    assert_eq!((c.founding, c.term, c.seated), (false, 1, 2));
}

#[test]
fn a_ballot_opens_only_with_its_secret() {
    let mut d = grown(14);
    d.until(d.election(1).opens);
    d.stand(1, "m01", 3).unwrap();
    d.endorse(1, "m01", &["m00", "m02", "m03", "m04", "m05", "m06", "m07", "m08", "m09", "m10"]);
    d.until(d.election(1).closes);
    d.seal(1, 1, "m07", "3=1").unwrap();
    // a copied seal is worth nothing: the voter's address is inside
    let copied = seal("election", 1, 1, "m07", "3=1", &salt());
    d.senate("m08", senate::ExecuteMsg::Seal { election: 1, hash: copied }).unwrap();
    assert_eq!(d.election(1).candidates[0].approvals, 0, "nobody can follow the crowd");
    d.until(d.election(1).votes_end);
    assert!(why(d.seal(1, 1, "m09", "3=1")).contains("No vote is open"));
    assert!(why(d.open(1, "m08", "3=1")).contains("does not open"));
    assert!(why(d.open(1, "m07", "3=")).contains("does not open"));
    assert!(why(d.open(1, "m09", "3=1")).contains("no sealed ballot"));
    d.open(1, "m07", "3=1").unwrap();
    assert!(why(d.open(1, "m07", "3=1")).contains("open already"));
    d.until(d.election(1).opened_by);
    let r = d.election(1).results[2].clone();
    assert_eq!((r.ballots, r.outcome), (1, Outcome::Won { number: 1 }), "a ballot nobody opened does not count");
}

#[test]
fn senators_propose_advise_and_answer() {
    let mut d = grown(14);
    // the founding term: the Founder in the Senate's place
    let id = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    assert!(why(d.senate("m01", senate::ExecuteMsg::Position { proposal: id, stance: Stance::For, reasons: "Good.".into() })).contains("the Founder does this"));
    d.senate("m00", senate::ExecuteMsg::Position { proposal: id, stance: Stance::For, reasons: "Good.".into() }).unwrap();
    d.senate("m05", senate::ExecuteMsg::Petition { text: "More trees.".into(), link: None }).unwrap();
    assert!(why(d.senate("m05", senate::ExecuteMsg::Petition { text: "And birds.".into(), link: None })).contains("One at a time"));
    let p: Vec<senate::PetitionResponse> = d.ask(SENATE, &senate::QueryMsg::Petitions { before: None, limit: None });
    assert_eq!((p[0].due - p[0].at) / DAY, 30);
    d.senate("m00", senate::ExecuteMsg::Answer { petition: 1, text: "Yes.".into() }).unwrap();
    d.senate("m05", senate::ExecuteMsg::Petition { text: "And birds.".into(), link: None }).unwrap();
    assert!(!d.office("m01").steers && d.office("m00").steers);

    d.first_senate(3);
    assert!(d.office("m01").steers && !d.office("m00").steers);
    let mine = d.propose("m01", Kind::Ordinary, vec![]).unwrap();
    assert_eq!(d.proposal(mine).status, Status::Deliberation, "a senator's proposal goes straight to deliberation");
    let his = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    assert_eq!(d.proposal(his).status, Status::Initiative, "after the handover the Founder is a member like any other");

    let say = |stance, reasons: &str| senate::ExecuteMsg::Position { proposal: mine, stance, reasons: reasons.into() };
    d.senate("m01", say(Stance::For, "It helps.")).unwrap();
    assert!(why(d.senate("m02", say(Stance::Amended, "Shorter."))).contains("Suggest the other wording"));
    d.senate("m02", senate::ExecuteMsg::Suggest { proposal: mine, title: "A shorter one".into(), summary: "So.".into(), link: None, reasons: "Clear.".into() }).unwrap();
    d.senate("m02", say(Stance::Amended, "Shorter.")).unwrap();
    let opinion = |d: &Dao| -> senate::OpinionResponse { d.ask(SENATE, &senate::QueryMsg::Opinion { proposal: mine }) };
    assert_eq!(opinion(&d).opinion, None, "one each");
    d.senate("m03", say(Stance::Interest, "My own school.")).unwrap();
    assert!(why(d.senate("m03", senate::ExecuteMsg::Suggest { proposal: mine, title: "x".into(), summary: "".into(), link: None, reasons: "y".into() })).contains("stay out"));
    d.senate("m01", say(Stance::Amended, "No.")).unwrap_err();
    assert!(why(d.senate("m03", senate::ExecuteMsg::Accept { proposal: mine, by: "m02".into() })).contains("Only the proposer"));
    d.senate("m01", senate::ExecuteMsg::Accept { proposal: mine, by: "m02".into() }).unwrap();
    let p = d.proposal(mine);
    assert_eq!((p.title.as_str(), p.original.unwrap().title.as_str()), ("A shorter one", "A decision"));
    assert!(why(d.assembly("m01", assembly::ExecuteMsg::Amend { id: mine, by: "m01".into(), title: "x".into(), summary: "".into(), link: None })).contains("Only the Senate's contract"));
    d.until(d.proposal(mine).rounds[0].opens);
    assert!(why(d.senate("m01", say(Stance::For, "Late."))).contains("before its vote opens"), "no veto: the vote opens anyway");
    d.senate("m02", senate::ExecuteMsg::Publish { paper: Paper::Agenda, text: "Schools first.".into(), link: None }).unwrap();
    assert!(why(d.senate("m09", senate::ExecuteMsg::Publish { paper: Paper::Report, text: "x".into(), link: None })).contains("Only a senator"));
}

#[test]
fn recall_resignation_and_censure() {
    let mut d = grown(14);
    assert!(why(d.propose("m00", Kind::Recall, vec![Action::Censure {}])).contains("Nobody sits"));
    d.first_senate(3);
    let recall = Action::RecallSenator { seat: 2, senator: "m02".into() };
    assert!(why(d.propose("m01", Kind::Ordinary, vec![recall.clone()])).contains("by a recall"));
    assert!(why(d.propose("m01", Kind::Recall, vec![Action::RecallSenator { seat: 3, senator: "m02".into() }])).contains("does not hold that seat"));
    let id = d.propose("m01", Kind::Recall, vec![recall]).unwrap();
    d.until(d.proposal(id).rounds[0].opens);
    assert!(why(d.assembly("m04", assembly::ExecuteMsg::Vote { id, choice: Choice::No })).contains("secret ballot"));
    d.adopt(id, 5);
    assert_eq!(d.proposal(id).secret.unwrap().opened, 5);
    let before = d.now();
    d.carry_out(id).unwrap();
    assert_eq!(d.now(), before, "a recall takes effect at once");
    assert_eq!(d.holder(2), None);
    let by = d.election(1001);
    assert_eq!((by.occasion, by.seats.clone(), by.term), (senate::Occasion::EmptySeat, vec![2], 1));
    assert!(by.runoff_opened_by - by.opens <= 60 * DAY);
    assert!(why(d.stand(1001, "m01", 2)).contains("One person, one seat"));
    d.stand(1001, "m07", 2).unwrap();
    d.endorse(1001, "m07", &["m00", "m01", "m02", "m03", "m04", "m05", "m06", "m08", "m09", "m10"]);
    d.until(by.closes);
    d.poll(1001, 1, &[("m01", "2=1")]);
    // whoever keeps the chain sits down once they have stopped
    d.record.borrow_mut().keepers.push("m07".into());
    assert!(why(d.senate("anyone", senate::ExecuteMsg::Count { election: 1001 })).contains("nothing new"));
    d.record.borrow_mut().keepers.clear();
    d.senate("anyone", senate::ExecuteMsg::Count { election: 1001 }).unwrap();
    assert_eq!(d.holder(2).as_deref(), Some("m07"));

    d.senate("m03", senate::ExecuteMsg::Resign {}).unwrap();
    assert_eq!((d.holder(3), d.election(1002).seats), (None, vec![3]));
    assert!(why(d.senate("anyone", senate::ExecuteMsg::Release { seat: 1 })).contains("is a member"));
    d.members("m01", members::ExecuteMsg::Leave {}).unwrap();
    d.senate("anyone", senate::ExecuteMsg::Release { seat: 1 }).unwrap();
    assert_eq!(d.holder(1), None);

    let term_ends = d.ask::<senate::ConfigResponse>(SENATE, &senate::QueryMsg::Config {}).term_ends;
    let id = d.propose("m07", Kind::Recall, vec![Action::Censure {}]).unwrap();
    d.until(d.proposal(id).rounds[0].opens);
    for who in ["m00", "m04", "m05"] {
        d.assembly(who, assembly::ExecuteMsg::Seal { id, hash: seal("proposal", id, 1, who, "yes", &salt()) }).unwrap();
    }
    d.until(d.proposal(id).rounds[0].closes);
    assert_eq!(d.proposal(id).status, Status::Opening);
    assert!(why(d.assembly("m00", assembly::ExecuteMsg::Open { id, choice: Choice::No, salt: salt() })).contains("does not open"));
    for who in ["m00", "m04", "m05"] {
        d.assembly(who, assembly::ExecuteMsg::Open { id, choice: Choice::Yes, salt: salt() }).unwrap();
    }
    d.carry_out(id).unwrap();
    let c: senate::ConfigResponse = d.ask(SENATE, &senate::QueryMsg::Config {});
    assert_eq!((c.seated, c.term_ends), (0, term_ends), "the rhythm never shifts");
    let e: Vec<ElectionResponse> = d.ask(SENATE, &senate::QueryMsg::Elections { limit: None });
    let e = e.iter().find(|e| e.id == 1004).unwrap();
    assert_eq!((e.occasion, e.seats.len()), (senate::Occasion::Censure, 27));
}

#[test]
fn nobody_serves_three_terms_in_a_row() {
    let mut d = grown(14);
    d.first_senate(1);
    for term in [2, 3] {
        let e = d.election(term);
        d.until(e.opens);
        if term == 3 {
            assert!(why(d.stand(3, "m01", 5)).contains("more than 2 terms"));
            break;
        }
        d.stand(term, "m01", 1).unwrap();
        d.endorse(term, "m01", &["m00", "m02", "m03", "m04", "m05", "m06", "m07", "m08", "m09", "m10"]);
        d.until(e.closes);
        d.poll(term, 1, &[("m00", "1=1")]);
        d.senate("anyone", senate::ExecuteMsg::Count { election: term }).unwrap();
        assert!(why(d.civic("m01", civic::ExecuteMsg::Claim { honour: Honour::Senator, fact: "term:1".into() })).contains("does not show"));
        d.until(e.takes_seat);
        d.civic("m01", civic::ExecuteMsg::Claim { honour: Honour::Senator, fact: "term:1".into() }).unwrap();
        assert!(why(d.civic("m02", civic::ExecuteMsg::Claim { honour: Honour::Senator, fact: "term:1".into() })).contains("does not show"));
        assert_eq!(d.office("m01").seat, Some(1));
    }
}

#[test]
fn a_pause_ends_by_itself_and_stops_no_vote() {
    let mut d = grown(14);
    let paused = |d: &Dao| d.ask::<senate::PauseResponse>(SENATE, &senate::QueryMsg::Pause {}).paused;
    assert!(why(d.senate("m01", senate::ExecuteMsg::Pause { reason: "x".into() })).contains("the Founder does this"));
    d.senate("m00", senate::ExecuteMsg::Pause { reason: "An attack.".into() }).unwrap();
    assert!(paused(&d));
    assert!(why(d.members("server", members::ExecuteMsg::Register { addrs: vec!["new".into()] })).contains("paused"));
    d.members("m13", members::ExecuteMsg::Leave {}).unwrap();
    let id = d.propose("m00", Kind::Ordinary, vec![Action::RatifyPause { days: 30 }]).unwrap();
    d.wait(7 * DAY);
    assert!(!paused(&d), "it ends by itself");
    assert!(why(d.senate("m00", senate::ExecuteMsg::Pause { reason: "Again.".into() })).contains("the Assembly's"));
    d.adopt(id, 5);
    d.carry_out(id).unwrap();
    assert!(paused(&d));
    d.senate("m00", senate::ExecuteMsg::Lift {}).unwrap();
    assert!(!paused(&d));

    d.first_senate(3);
    for (who, now) in [("m01", false), ("m02", true)] {
        d.senate(who, senate::ExecuteMsg::Pause { reason: "A bug.".into() }).unwrap();
        assert_eq!(paused(&d), now, "two of three senators");
    }
    assert!(why(d.senate("m09", senate::ExecuteMsg::Lift {})).contains("Only a senator"));
    d.senate("m03", senate::ExecuteMsg::Lift {}).unwrap();
    assert!(paused(&d));
    d.senate("m01", senate::ExecuteMsg::Lift {}).unwrap();
    assert!(!paused(&d));
}

fn grant(to: &str, amount: u128) -> Grant {
    Grant { to: to.into(), amount: Uint128::new(amount), purpose: "A lesson about gliders".into() }
}

#[test]
fn grants_are_paid_in_two_halves() {
    let mut d = grown(14);
    let budget = 9_000_000_000_000u128 / 20 / 27;
    let quarter = budget / 4;
    let programme = |grants| vec![Action::Programme { seat: 14, grants }];
    for (grants, text) in [
        (vec![], "1 to 50 grants"),
        (vec![grant("m01", quarter + 1)], "at most"),
        (vec![grant("m00", 10)], "The Founder"),
        (vec![grant("stranger", 10)], "Grants go to members"),
        (vec![grant("m01", 10), grant("m01", 10)], "One grant per person"),
        (["m01", "m02", "m03", "m04", "m05"].map(|m| grant(m, quarter)).to_vec(), "larger than what is left"),
    ] {
        assert!(why(d.propose("m00", Kind::Ordinary, programme(grants))).contains(text), "{text}");
    }
    let id = d.propose("m00", Kind::Ordinary, programme(vec![grant("m01", 1001), grant("m02", 500), grant("m03", 500)])).unwrap();
    d.adopt(id, 5);
    d.carry_out(id).unwrap();
    assert_eq!((d.balance("m01"), d.balance("m02"), d.balance(CIVIC)), (500, 250, 501 + 250 + 250));
    let left = d.balance(TIMELOCK);

    assert!(why(d.civic("m02", civic::ExecuteMsg::Deliver { grant: 1, link: "https://example.org/a".into() })).contains("Whoever got the grant"));
    assert!(why(d.civic("anyone", civic::ExecuteMsg::Settle { grant: 1 })).contains("not published yet"));
    d.civic("m01", civic::ExecuteMsg::Deliver { grant: 1, link: "https://example.org/a".into() }).unwrap();
    d.civic("m02", civic::ExecuteMsg::Deliver { grant: 2, link: "https://example.org/b".into() }).unwrap();
    assert!(why(d.civic("anyone", civic::ExecuteMsg::Settle { grant: 1 })).contains("may object"));
    // a jury finds that the second work was not done
    let c = d.judge("m05", Matter::Grant { grant: 2 }, Verdict::False);
    assert!(!c.jurors.iter().any(|j| ["m02", "m05"].contains(&j.addr.as_str())), "nobody sits on their own case");
    assert_eq!((d.balance("m02"), d.balance(TIMELOCK)), (250, left + 250));
    d.wait(7 * DAY);
    d.civic("anyone", civic::ExecuteMsg::Settle { grant: 1 }).unwrap();
    assert_eq!(d.balance("m01"), 1001);
    assert!(why(d.civic("anyone", civic::ExecuteMsg::Settle { grant: 1 })).contains("is settled"));
    d.civic("m01", civic::ExecuteMsg::Claim { honour: Honour::Grantee, fact: "grant:1".into() }).unwrap();
    assert!(why(d.civic("m02", civic::ExecuteMsg::Claim { honour: Honour::Grantee, fact: "grant:2".into() })).contains("does not show"));
    d.wait(365 * DAY);
    d.civic("anyone", civic::ExecuteMsg::Settle { grant: 3 }).unwrap();
    assert_eq!((d.balance(TIMELOCK), d.balance(CIVIC)), (left + 500, 0), "work nobody published");
    let all: Vec<civic::GrantResponse> = d.ask(CIVIC, &civic::QueryMsg::Grants { before: None, limit: None });
    assert_eq!(all.into_iter().map(|g| g.stage).collect::<Vec<_>>(), [GrantStage::Returned, GrantStage::Returned, GrantStage::Paid]);
}

#[test]
fn a_senator_proposes_grants_for_their_own_field() {
    let mut d = grown(14);
    d.first_senate(2);
    let of = |seat| vec![Action::Programme { seat, grants: vec![grant("m09", 100)] }];
    let own = d.propose("m01", Kind::Ordinary, of(1)).unwrap();
    assert_eq!(d.proposal(own).status, Status::Deliberation);
    let other = d.propose("m01", Kind::Ordinary, of(2)).unwrap();
    assert_eq!(d.proposal(other).status, Status::Initiative, "for another field, like any member");
    let to = |who: &str| vec![Action::Programme { seat: 1, grants: vec![grant(who, 100)] }];
    assert!(why(d.propose("m01", Kind::Ordinary, to("m02"))).contains("A senator receives no grant"));
    d.propose("m01", Kind::Ordinary, to("m00")).unwrap();
}

#[test]
fn honours_rest_on_the_record() {
    let mut d = grown(14);
    assert_eq!(d.honours("m00")[0].honour, Honour::Founder);
    d.record.borrow_mut().games.push(("ab".repeat(32), Game { by: "m01".into(), at: START, level: 0, root: "ab".repeat(32), generations: 9, cells: 5, settled: true }));
    let myth = Matter::Fact { world: "ab".repeat(32), kind: "Myth".into(), value: "Icarus".into() };
    let c = d.judge("m05", myth, Verdict::True);
    let juror = c.jurors.iter().find(|j| j.answer.is_some()).unwrap().addr.clone();
    let claim = |honour, fact: &str| civic::ExecuteMsg::Claim { honour, fact: fact.into() };
    assert!(why(d.civic("m05", claim(Honour::Juror, "jury:1"))).contains("does not show"));
    assert!(why(d.civic(&juror, claim(Honour::Panelist, "panel:1"))).contains("does not show"));
    assert!(why(d.civic(&juror, claim(Honour::Translator, "Polish"))).contains("does not show"), "only the Assembly gives it");
    d.civic(&juror, claim(Honour::Juror, "jury:1")).unwrap();
    assert!(why(d.civic(&juror, claim(Honour::Juror, "jury:1"))).contains("once for each fact"));
    d.civic(&juror, civic::ExecuteMsg::Renounce { honour: Honour::Juror, fact: "jury:1".into() }).unwrap();
    assert_eq!(d.honours(&juror).last().unwrap().ended, Some(Ended::Renounced));

    let id = d.propose("m00", Kind::Ordinary, vec![Action::GiveHonour { to: "m04".into(), fact: "The game in Polish".into() }]).unwrap();
    d.adopt(id, 5);
    d.carry_out(id).unwrap();
    assert_eq!(d.honours("m04")[0].honour, Honour::Translator);
    let bridge = Matter::Honour { to: "m04".into(), honour: Honour::Translator, fact: "The game in Polish".into() };
    let c = d.judge("m05", bridge, Verdict::False);
    assert!(!c.jurors.iter().any(|j| j.addr == "m04"));
    assert_eq!(d.honours("m04")[0].ended, Some(Ended::Struck));
    let all: Vec<HonourResponse> = d.ask(CIVIC, &civic::QueryMsg::Honours { after: 0, limit: 10 });
    assert_eq!(all.len(), 3);
}

#[test]
fn the_watch_is_a_whole_term_without_a_lie() {
    let mut d = grown(14);
    let end = START + FOUNDING;
    assert!(why(d.civic("m03", civic::ExecuteMsg::Watch {})).contains("do not keep"));
    d.record.borrow_mut().keepers.push("m03".into());
    d.record.borrow_mut().licences.push(("m03".into(), Licence { until: end + 1000, revoked: false, lied: false }));
    d.civic("m03", civic::ExecuteMsg::Watch {}).unwrap();
    let claim = civic::ExecuteMsg::Claim { honour: Honour::Validator, fact: "term:0".into() };
    assert!(why(d.civic("m03", claim.clone())).contains("does not show"));
    d.until(end);
    d.record.borrow_mut().licences[0].1.lied = true;
    assert!(why(d.civic("m03", claim.clone())).contains("does not show"));
    d.record.borrow_mut().licences[0].1.lied = false;
    d.civic("m03", claim).unwrap();
}

#[test]
fn the_games_of_life() {
    let mut d = grown(14);
    let g = d.games();
    assert_eq!(((g.opens - START) / DAY, (g.closes - START) / DAY, g.on), (65, 95, false), "the middle of the term, for 30 days");
    let play = |d: &mut Dao, id: &str, by: &str, root: &str, level, generations, cells, settled| {
        let at = d.now();
        d.record.borrow_mut().games.push((id.into(), Game { by: by.into(), at, level, root: root.into(), generations, cells, settled }));
    };
    play(&mut d, "early", "m01", "early", 0, 900, 5, true);
    let enter = |event, world: &str| civic::ExecuteMsg::Enter { event, world: world.into() };
    assert!(why(d.civic("m01", enter(Event::LongLife, "early"))).contains("not on now"));
    let old = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    d.until(g.opens);
    assert!(why(d.propose("m00", Kind::Ordinary, vec![])).contains("no new proposal"));
    d.propose("m05", Kind::Ordinary, vec![]).unwrap(); // members' initiatives go on
    assert_ne!(d.proposal(old).status, Status::Stopped);

    play(&mut d, "w1", "m01", "w1", 0, 100, 9, true);
    play(&mut d, "w2", "m02", "w2", 0, 100, 7, true);
    play(&mut d, "w3", "m03", "w3", 0, 500, 7, false);
    play(&mut d, "w4", "m03", "w1", 1, 300, 7, true);
    play(&mut d, "w5", "m04", "w1", 1, 200, 7, true);
    assert!(why(d.civic("m01", enter(Event::LongLife, "early"))).contains("while the Games are on"));
    assert!(why(d.civic("m01", enter(Event::LongLife, "w2"))).contains("while the Games are on"));
    assert!(why(d.civic("m03", enter(Event::LongLife, "w3"))).contains("worlds that settle"));
    assert!(why(d.civic("m03", enter(Event::LongLife, "w4"))).contains("classic board"));
    d.civic("m01", enter(Event::LongLife, "w1")).unwrap();
    d.civic("m02", enter(Event::LongLife, "w2")).unwrap();
    assert!(why(d.civic("m05", enter(Event::SharedWorld, "w4"))).contains("helped to grow"));
    d.civic("m03", enter(Event::SharedWorld, "w4")).unwrap();
    d.civic("m02", enter(Event::SharedWorld, "w2")).unwrap();

    let squares = "0120".repeat(64);
    for who in ["m06", "m07", "m08"] {
        d.civic(who, civic::ExecuteMsg::Mosaic { title: "A garden".into(), squares: squares.clone() }).unwrap();
    }
    assert!(why(d.civic("m06", civic::ExecuteMsg::Mosaic { title: "Two".into(), squares })).contains("One mosaic"));
    let approve = |entries: &[u32]| civic::ExecuteMsg::Approve { entries: entries.to_vec() };
    assert!(why(d.civic("m06", approve(&[1]))).contains("your own"));
    d.civic("m09", approve(&[1, 2, 3])).unwrap();
    d.civic("m09", approve(&[1, 3])).unwrap();
    d.civic("m10", approve(&[2, 3])).unwrap();
    d.judge("m11", Matter::Mosaic { term: 0, entry: 3 }, Verdict::False);

    d.until(g.closes);
    let g = d.games();
    assert_eq!(g.long_life[0].by, "m02", "fewer starting cells win a tie");
    assert_eq!((g.shared_world[0].world.as_str(), &g.shared_world[0].members), ("w1", &["m01", "m03", "m04"].map(String::from).to_vec()));
    assert_eq!((g.best_mosaic, g.tie.is_some()), (None, true));
    let claim = |honour, fact: &str| civic::ExecuteMsg::Claim { honour, fact: fact.into() };
    assert!(why(d.civic("m06", claim(Honour::Wreath, "games:0:mosaic"))).contains("does not show"));
    d.civic("anyone", civic::ExecuteMsg::Draw { term: 0, signature: sign(g.tie.unwrap().0) }).unwrap();
    let winner = if d.games().best_mosaic == Some(1) { "m06" } else { "m07" };
    d.civic(winner, claim(Honour::Wreath, "games:0:mosaic")).unwrap();
    d.civic("m02", claim(Honour::Wreath, "games:0:long-life")).unwrap();
    d.civic("m04", claim(Honour::Wreath, "games:0:shared-world")).unwrap();
    d.civic("m04", claim(Honour::Player, "games:0")).unwrap();
    for (who, honour, fact) in [
        ("m01", Honour::Wreath, "games:0:long-life"),
        ("m02", Honour::Wreath, "games:0:shared-world"),
        ("m08", Honour::Wreath, "games:0:mosaic"),
        ("m08", Honour::Player, "games:0"),
        ("m09", Honour::Player, "games:0"),
        ("m02", Honour::Player, "games:0:long-life"),
    ] {
        assert!(why(d.civic(who, claim(honour, fact))).contains("does not show"), "{who} {fact}");
    }
    assert_eq!(d.balance("m02"), 0, "no dukáty for a win");
}

#[test]
fn a_citizens_panel_sits_between_two_votes() {
    let mut d = grown(14);
    let id = d.propose("m00", Kind::Charter, vec![]).unwrap();
    let panel = Matter::Panel { proposal: id };
    assert!(why(d.jury("m05", jury::ExecuteMsg::Open { matter: panel.clone() })).contains("between the two votes"));
    d.until(d.proposal(id).rounds[0].opens);
    for n in 0..5 {
        d.assembly(&format!("m{n:02}"), assembly::ExecuteMsg::Vote { id, choice: Choice::Yes }).unwrap();
    }
    d.until(d.proposal(id).rounds[0].closes);
    d.jury("m05", jury::ExecuteMsg::Open { matter: panel.clone() }).unwrap();
    assert!(why(d.jury("m06", jury::ExecuteMsg::Open { matter: panel })).contains("already has its panel"));
    let c: CaseResponse = d.ask(JURY, &jury::QueryMsg::Case { id: 1 });
    d.until(c.round_at);
    d.jury("anyone", jury::ExecuteMsg::Draw { case: 1, signature: sign(c.round) }).unwrap();
    let c: CaseResponse = d.ask(JURY, &jury::QueryMsg::Case { id: 1 });
    assert_eq!(c.seats, 12, "everyone who can sit, while there are fewer than 99");
    assert!(c.closes.unwrap() < d.proposal(id).rounds[1].opens);
    let say = |answer, note: Option<&str>| jury::ExecuteMsg::Answer { case: 1, answer, note: note.map(String::from) };
    d.jury(&c.jurors[0].addr, say(Verdict::True, Some("Keep it short."))).unwrap();
    d.jury(&c.jurors[1].addr, say(Verdict::True, None)).unwrap();
    d.jury(&c.jurors[2].addr, say(Verdict::False, None)).unwrap();
    assert!(why(d.jury("anyone", jury::ExecuteMsg::Close { case: 1 })).contains("still has time"));
    d.until(c.closes.unwrap());
    d.jury("anyone", jury::ExecuteMsg::Close { case: 1 }).unwrap();
    let c: CaseResponse = d.ask(JURY, &jury::QueryMsg::Case { id: 1 });
    assert_eq!(c.stage, jury::Stage::Decided { verdict: Verdict::True }, "it advises: most answers");
    assert_eq!(c.jurors[0].note.as_deref(), Some("Keep it short."));
    d.civic(&c.jurors[0].addr, civic::ExecuteMsg::Claim { honour: Honour::Panelist, fact: "panel:1".into() }).unwrap();
}

#[test]
fn sleeping_members_are_not_counted() {
    let mut d = grown(14);
    let counted = |d: &Dao| d.ask::<u64>(MEMBERS, &members::QueryMsg::Electorate { at: d.now() });
    let sleep = |who: &str| members::ExecuteMsg::Sleep { addrs: vec![who.into()] };
    assert!(why(d.members("anyone", sleep("m05"))).contains("less than a year"));
    d.wait(300 * DAY);
    d.members("m06", members::ExecuteMsg::Wake {}).unwrap();
    let at = d.now();
    d.record.borrow_mut().games.push(("w".into(), Game { by: "m07".into(), at, level: 0, root: "w".into(), generations: 1, cells: 1, settled: true }));
    d.wait(65 * DAY);
    for who in ["m05", "m08", "m09"] {
        d.members("anyone", sleep(who)).unwrap();
    }
    for who in ["m06", "m07"] {
        assert!(why(d.members("anyone", sleep(who))).contains("less than a year"), "{who} voted or played");
    }
    d.members("anyone", sleep("m05")).unwrap();
    assert_eq!(counted(&d), 11);
    let id = d.propose("m01", Kind::Ordinary, vec![]).unwrap();
    for who in ["m00", "m02", "m03", "m04", "m06", "m07", "m10", "m11", "m12"] {
        d.assembly(who, assembly::ExecuteMsg::Endorse { id }).unwrap();
    }
    d.until(d.proposal(id).rounds[0].opens);
    d.assembly("m01", assembly::ExecuteMsg::Vote { id, choice: Choice::Yes }).unwrap();
    assert_eq!(d.proposal(id).rounds[0].electorate, Some(11));
    d.assembly("m08", assembly::ExecuteMsg::Vote { id, choice: Choice::Yes }).unwrap();
    assert_eq!(d.proposal(id).rounds[0].electorate, Some(12), "voting wakes a member");
    assert_eq!(counted(&d), 12);
    d.members("m05", members::ExecuteMsg::Leave {}).unwrap();
    assert_eq!(counted(&d), 12, "asleep and gone counts once");
    assert_eq!(d.ask::<members::ConfigResponse>(MEMBERS, &members::QueryMsg::Config {}).asleep, 1);
}

#[test]
fn the_rules_move_only_inside_their_bounds() {
    let mut d = grown(14);
    let bad = SenateRules { voting_days: 50, ..SenateRules::charter() };
    assert!(why(d.propose("m00", Kind::Ordinary, vec![Action::SetSenateRules { rules: bad }])).contains("voting_days"));
    let bad = CivicRules { games_days: 90, ..CivicRules::charter() };
    assert!(why(d.propose("m00", Kind::Ordinary, vec![Action::SetCivicRules { rules: bad }])).contains("games_days"));
    let rules = SenateRules { endorsements: 5, ..SenateRules::charter() };
    let civic = CivicRules { fields_share: Decimal::percent(10), ..CivicRules::charter() };
    let id = d.propose("m00", Kind::Ordinary, vec![Action::SetSenateRules { rules: rules.clone() }, Action::SetCivicRules { rules: civic.clone() }]).unwrap();
    d.adopt(id, 5);
    d.carry_out(id).unwrap();
    assert_eq!(d.ask::<senate::ConfigResponse>(SENATE, &senate::QueryMsg::Config {}).rules, rules);
    assert_eq!(d.ask::<civic::ConfigResponse>(CIVIC, &civic::QueryMsg::Config {}).rules, civic);
    for msg in [senate::ExecuteMsg::Censure {}, senate::ExecuteMsg::Ratify { days: 1 }, senate::ExecuteMsg::UpdateRules { rules }] {
        assert!(why(d.senate("m00", msg)).contains("Only the timelock"));
    }
}

#[test]
fn a_new_chain_keeps_the_terms_the_seats_and_the_honours() {
    let mut d = grown(14);
    d.first_senate(2);
    d.senate("m02", senate::ExecuteMsg::Resign {}).unwrap();
    let carried: senate::Carried = d.ask(SENATE, &senate::QueryMsg::Carry {});
    let honours: Vec<HonourResponse> = d.ask(CIVIC, &civic::QueryMsg::Honours { after: 0, limit: 500 });
    let code = d.app.store_code(Box::new(ContractWrapper::new_with_empty(dao_senate::execute, dao_senate::instantiate, dao_senate::query)));
    let msg = senate::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), jury: JURY.into(), founder: "m00".into(), rules: None,
        founding_until: None, carried: Some(carried.clone()), rehearsal: true,
    };
    let next = d.app.instantiate_contract(code, a("m00"), &msg, &[], "senate", None).unwrap();
    assert_eq!(d.ask::<senate::Carried>(next.as_str(), &senate::QueryMsg::Carry {}), carried);
    assert_eq!(d.ask::<OfficeResponse>(next.as_str(), &senate::QueryMsg::Office { addr: "m01".into() }).seat, Some(1));
    let code = d.app.store_code(Box::new(ContractWrapper::new_with_empty(dao_civic::execute, dao_civic::instantiate, dao_civic::query)));
    let msg = civic::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), jury: JURY.into(), senate: next.to_string(), founder: "m00".into(),
        denom: DENOM.into(), rules: None, honours: honours.clone(), rehearsal: true,
    };
    let next = d.app.instantiate_contract(code, a("m00"), &msg, &[], "civic", None).unwrap();
    assert_eq!(d.ask::<Vec<HonourResponse>>(next.as_str(), &civic::QueryMsg::Honours { after: 0, limit: 500 }), honours);
}
