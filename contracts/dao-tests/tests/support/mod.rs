//! The six contracts together on a rehearsal chain of our own, for the tests beside this folder. The chain's own record
//! of games and validators is played by `Chain`.
#![allow(dead_code)]

use anyhow::bail;
use bls12_381::hash_to_curve::{ExpandMsgXmd, HashToCurve};
use bls12_381::{G1Affine, G1Projective, G2Affine, G2Projective, Scalar};
use cosmwasm_std::{coin, to_json_binary, Addr, Api, Binary, BlockInfo, CustomQuery, Empty, Querier, Storage, Timestamp};
use cw_multi_test::{App, AppResponse, BasicAppBuilder, ContractWrapper, CosmosRouter, Executor, Module};
use dao_common::life::seal;
use dao_common::msg::assembly::{self, Choice, ProposalResponse, Status};
use dao_common::msg::chain::{Game, Growers, Licence, Question};
use dao_common::msg::civic::{self, GamesResponse, HonourResponse};
use dao_common::msg::jury::{self, Beacon, CaseResponse, Matter};
use dao_common::msg::senate::{self, ElectionResponse, OfficeResponse, SeatResponse};
use dao_common::msg::{members, timelock};
use dao_common::{Action, Kind, Verdict};
use serde::{Deserialize, Serialize};
use sha2_old::{Digest, Sha256};
use std::cell::RefCell;
use std::rc::Rc;

pub const DAY: u64 = 60;
pub const START: u64 = 1_800_000_000;
/// The founding term: 130 days, as in a practice chain.
pub const FOUNDING: u64 = 130 * DAY;
pub const DENOM: &str = "udukat";
pub const TIMELOCK: &str = "contract0";
pub const MEMBERS: &str = "contract1";
pub const ASSEMBLY: &str = "contract2";
pub const JURY: &str = "contract3";
pub const SENATE: &str = "contract4";
pub const CIVIC: &str = "contract5";

pub fn a(s: &str) -> Addr {
    Addr::unchecked(s)
}
pub fn key() -> Scalar {
    Scalar::from(20_270_425)
}
pub fn sign(round: u64) -> Binary {
    let message = Sha256::digest(&round.to_be_bytes());
    let point = <G1Projective as HashToCurve<ExpandMsgXmd<Sha256>>>::hash_to_curve(&message, b"BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_");
    G1Affine::from(point * key()).to_compressed().to_vec().into()
}
pub fn why<T>(r: anyhow::Result<T>) -> String {
    r.err().expect("refused").root_cause().to_string()
}
pub fn salt() -> String {
    "5a".repeat(32)
}

/// What tools/dukat-chain answers.
#[derive(Default)]
pub struct Record {
    pub games: Vec<(String, Game)>,
    pub keepers: Vec<String>,
    pub licences: Vec<(String, Licence)>,
}
pub struct Chain(Rc<RefCell<Record>>);

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(transparent)]
pub struct Ask(Question);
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

pub type Bank = cw_multi_test::BankKeeper;
pub type OurApp = App<Bank, cosmwasm_std::testing::MockApi, cosmwasm_std::testing::MockStorage, Chain, cw_multi_test::WasmKeeper<Empty, Ask>>;

pub struct Dao {
    pub app: OurApp,
    pub record: Rc<RefCell<Record>>,
}

pub fn grown(count: usize) -> Dao {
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
        members: MEMBERS.into(), timelock: TIMELOCK.into(), founder: "m00".into(), rules: None, founding_until: until, jury: s(JURY), senate: s(SENATE), civic: s(CIVIC), teller: None, rehearsal: true,
    });
    let public_key = G2Affine::from(G2Projective::generator() * key()).to_compressed().to_vec().into();
    begin!(dao_jury, jury::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), civic: s(CIVIC), rules: None, kinds: None,
        beacon: Some(Beacon { public_key, genesis: 1_700_000_000, period: 3 }), facts: vec![], rehearsal: true,
    });
    begin!(dao_senate, senate::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), jury: JURY.into(), founder: "m00".into(), rules: None,
        founding_until: until, carried: None, teller: None, rehearsal: true,
    });
    let last = begin!(dao_civic, civic::InstantiateMsg {
        members: MEMBERS.into(), assembly: ASSEMBLY.into(), timelock: TIMELOCK.into(), jury: JURY.into(), senate: SENATE.into(), founder: "m00".into(),
        denom: DENOM.into(), rules: None, honours: vec![], rehearsal: true,
    });
    assert_eq!(last.as_str(), CIVIC);
    Dao { app, record }
}

impl Dao {
    pub fn now(&self) -> u64 {
        self.app.block_info().time.seconds()
    }
    pub fn wait(&mut self, seconds: u64) {
        self.app.update_block(|b| b.time = b.time.plus_seconds(seconds));
    }
    pub fn until(&mut self, at: u64) {
        assert!(at >= self.now(), "the clock runs forward");
        self.app.update_block(|b| b.time = Timestamp::from_seconds(at));
    }
    pub fn senate(&mut self, by: &str, msg: senate::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(SENATE), &msg, &[])
    }
    pub fn civic(&mut self, by: &str, msg: civic::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(CIVIC), &msg, &[])
    }
    pub fn assembly(&mut self, by: &str, msg: assembly::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(ASSEMBLY), &msg, &[])
    }
    pub fn members(&mut self, by: &str, msg: members::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(MEMBERS), &msg, &[])
    }
    pub fn jury(&mut self, by: &str, msg: jury::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(JURY), &msg, &[])
    }
    pub fn ask<T: serde::de::DeserializeOwned>(&self, whom: &str, q: &impl Serialize) -> T {
        self.app.wrap().query_wasm_smart(whom, q).unwrap()
    }
    pub fn election(&self, id: u32) -> ElectionResponse {
        self.ask(SENATE, &senate::QueryMsg::Election { id })
    }
    pub fn office(&self, who: &str) -> OfficeResponse {
        self.ask(SENATE, &senate::QueryMsg::Office { addr: who.into() })
    }
    pub fn holder(&self, seat: u8) -> Option<String> {
        let all: Vec<SeatResponse> = self.ask(SENATE, &senate::QueryMsg::Seats { term: None });
        assert_eq!(all.len(), 27);
        all[seat as usize - 1].holder.clone().filter(|h| h.left.is_none()).map(|h| h.addr)
    }
    pub fn stand(&mut self, election: u32, who: &str, seat: u8) -> anyhow::Result<AppResponse> {
        self.senate(who, senate::ExecuteMsg::Stand { election, seat, name: who.to_uppercase(), statement: "I will listen.".into(), link: None })
    }
    pub fn endorse(&mut self, election: u32, candidate: &str, by: &[&str]) {
        for b in by {
            self.senate(b, senate::ExecuteMsg::Endorse { election, candidate: candidate.into() }).unwrap();
        }
    }
    pub fn seal(&mut self, election: u32, stage: u8, who: &str, ballot: &str) -> anyhow::Result<AppResponse> {
        let hash = seal("election", election.into(), stage, who, ballot, &salt());
        self.senate(who, senate::ExecuteMsg::Seal { election, hash })
    }
    pub fn open(&mut self, election: u32, who: &str, ballot: &str) -> anyhow::Result<AppResponse> {
        self.senate(who, senate::ExecuteMsg::Open { election, ballot: ballot.into(), salt: salt() })
    }
    /// A whole stage: everyone seals, the vote closes, everyone opens.
    pub fn poll(&mut self, election: u32, stage: u8, papers: &[(&str, &str)]) {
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
    pub fn propose(&mut self, by: &str, kind: Kind, actions: Vec<Action>) -> anyhow::Result<u64> {
        self.assembly(by, assembly::ExecuteMsg::Propose { kind, title: "A decision".into(), summary: "Why.".into(), link: None, actions })?;
        let all: Vec<ProposalResponse> = self.ask(ASSEMBLY, &assembly::QueryMsg::Proposals { start_after: None, limit: Some(50) });
        Ok(all.last().unwrap().id)
    }
    pub fn proposal(&self, id: u64) -> ProposalResponse {
        self.ask(ASSEMBLY, &assembly::QueryMsg::Proposal { id })
    }
    /// Every member votes yes, or seals a yes and opens it.
    pub fn adopt(&mut self, id: u64, voters: usize) {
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
    pub fn carry_out(&mut self, id: u64) -> anyhow::Result<AppResponse> {
        self.assembly("m00", assembly::ExecuteMsg::Queue { id })?;
        let all: Vec<timelock::QueuedResponse> = self.ask(TIMELOCK, &timelock::QueryMsg::List { start_after: None, limit: Some(100) });
        let q = all.last().unwrap();
        self.until(q.ready_at.max(self.now()));
        self.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id: q.id }, &[])
    }
    /// A jury: everyone drawn gives the same answer.
    pub fn judge(&mut self, by: &str, matter: Matter, answer: Verdict) -> CaseResponse {
        self.jury(by, jury::ExecuteMsg::Open { matter }).unwrap();
        let all: Vec<CaseResponse> = self.ask(JURY, &jury::QueryMsg::Cases { before: None, limit: Some(1) });
        let c = &all[0];
        self.until(c.round_at);
        self.jury("anyone", jury::ExecuteMsg::Draw { case: c.id, signature: sign(c.round) }).unwrap();
        let c: CaseResponse = self.ask(JURY, &jury::QueryMsg::Case { id: c.id });
        let word = match answer {
            Verdict::True => "true",
            Verdict::False => "false",
            Verdict::Contested => "contested",
        };
        for j in c.jurors.iter().filter(|_| c.seal_until.is_some()) {
            self.jury(&j.addr, jury::ExecuteMsg::Seal { case: c.id, hash: seal("case", c.id, 1, &j.addr, word, &salt()) }).unwrap();
        }
        for j in &c.jurors {
            let msg = if c.seal_until.is_some() {
                jury::ExecuteMsg::OpenAnswer { case: c.id, answer, salt: salt() }
            } else {
                jury::ExecuteMsg::Answer { case: c.id, answer, note: None }
            };
            self.jury(&j.addr, msg).unwrap();
        }
        self.jury("anyone", jury::ExecuteMsg::Close { case: c.id }).unwrap();
        self.ask(JURY, &jury::QueryMsg::Case { id: c.id })
    }
    pub fn honours(&self, who: &str) -> Vec<HonourResponse> {
        self.ask(CIVIC, &civic::QueryMsg::HonoursOf { addr: who.into() })
    }
    pub fn games(&self) -> GamesResponse {
        self.ask(CIVIC, &civic::QueryMsg::Games { term: None })
    }
    pub fn balance(&self, who: &str) -> u128 {
        self.app.wrap().query_balance(who, DENOM).unwrap().amount.u128()
    }
    /// Seats m01 to m`n` on seats 1 to n, unopposed, in the first election.
    pub fn first_senate(&mut self, n: usize) {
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
