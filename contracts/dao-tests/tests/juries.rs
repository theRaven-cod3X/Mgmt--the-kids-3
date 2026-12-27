//! Juries together with the Assembly, its timelock and the member list: the lot from the beacon, facts, reviews of
//! proposals before and after their vote, memberships held twice, and an appeal. The beacon here is our own, so the
//! tests can sign any round. dao-jury has a round of the real one.

use bls12_381::hash_to_curve::{ExpandMsgXmd, HashToCurve};
use bls12_381::{G1Affine, G1Projective, G2Affine, G2Projective, Scalar};
use cosmwasm_std::{coin, to_json_binary, Addr, Decimal, Timestamp, Uint128};
use cw_multi_test::{App, AppResponse, ContractWrapper, Executor};
use dao_common::msg::assembly::{self, Choice, ProposalResponse, Status};
use dao_common::msg::jury::{self, Beacon, CaseResponse, Fact, Matter, PayResponse, Stage};
use dao_common::life::seal;
use dao_common::msg::{members, timelock};
use dao_common::{Action, JuryRules, Kind, Verdict, FOUNDING_START};
use sha2_old::{Digest, Sha256};

const DAY: u64 = 86_400;
const TIMELOCK: &str = "contract0";
const MEMBERS: &str = "contract1";
const ASSEMBLY: &str = "contract2";
const JURY: &str = "contract3";

fn a(s: &str) -> Addr {
    Addr::unchecked(s)
}
fn secret() -> Scalar {
    Scalar::from(20_270_425)
}
/// A round, signed as drand's scheme bls-unchained-g1-rfc9380 does.
fn sign(round: u64) -> Vec<u8> {
    let message = Sha256::digest(&round.to_be_bytes());
    let point = <G1Projective as HashToCurve<ExpandMsgXmd<Sha256>>>::hash_to_curve(&message, b"BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_");
    G1Affine::from(point * secret()).to_compressed().to_vec()
}
fn world(n: u8) -> String {
    format!("{n:064x}")
}
fn why<T>(r: anyhow::Result<T>) -> String {
    r.err().expect("refused").root_cause().to_string()
}

struct Dao {
    app: App,
}

impl Dao {
    /// 40 members whose votes count: m00 is the Founder.
    fn new() -> Self {
        Self::with(40)
    }
    fn with(count: usize) -> Self {
        let mut app = App::default();
        app.update_block(|b| b.time = Timestamp::from_seconds(FOUNDING_START + DAY));
        macro_rules! begin {
            ($c:ident, $msg:expr) => {{
                let code = app.store_code(Box::new(ContractWrapper::new($c::execute, $c::instantiate, $c::query)));
                app.instantiate_contract(code, a("m00"), &$msg, &[], stringify!($c), Some(TIMELOCK.to_string())).unwrap()
            }};
        }
        let jury = Some(JURY.to_string());
        begin!(dao_timelock, timelock::InstantiateMsg { assembly: ASSEMBLY.into(), members: MEMBERS.into(), token: None, vesting: None, jury: jury.clone(), senate: None, civic: None, rules: None, rehearsal: false });
        begin!(dao_members, members::InstantiateMsg {
            timelock: TIMELOCK.into(),
            founder: "m00".into(),
            initial: (0..count).map(|n| format!("m{n:02}")).collect(),
            registrar: Some("server".into()),
            daily_cap: 50,
            maturity_days: None,
            jury: jury.clone(),
            carried: vec![],
            founding_until: None,
            senate: None,
            chambers: vec![],
            rehearsal: false,
        });
        begin!(dao_assembly, assembly::InstantiateMsg { members: MEMBERS.into(), timelock: TIMELOCK.into(), founder: "m00".into(), rules: None, founding_until: None, jury, senate: None, civic: None, teller: None, rehearsal: false });
        let key = G2Affine::from(G2Projective::generator() * secret()).to_compressed();
        let last = begin!(dao_jury, jury::InstantiateMsg {
            members: MEMBERS.into(),
            assembly: ASSEMBLY.into(),
            timelock: TIMELOCK.into(),
            civic: None,
            rules: None,
            kinds: None,
            beacon: Some(Beacon { public_key: key.to_vec().into(), genesis: 1_700_000_000, period: 3 }),
            facts: vec![],
            rehearsal: false,
        });
        assert_eq!(last.as_str(), JURY);
        Dao { app }
    }

    fn wait(&mut self, seconds: u64) {
        self.app.update_block(|b| b.time = b.time.plus_seconds(seconds));
    }
    fn now(&self) -> u64 {
        self.app.block_info().time.seconds()
    }
    fn jury(&mut self, by: &str, msg: jury::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(JURY), &msg, &[])
    }
    fn assembly(&mut self, by: &str, msg: assembly::ExecuteMsg) -> anyhow::Result<AppResponse> {
        self.app.execute_contract(a(by), a(ASSEMBLY), &msg, &[])
    }
    fn case(&self, id: u64) -> CaseResponse {
        self.app.wrap().query_wasm_smart(JURY, &jury::QueryMsg::Case { id }).unwrap()
    }
    fn open(&mut self, by: &str, matter: Matter) -> anyhow::Result<u64> {
        self.jury(by, jury::ExecuteMsg::Open { matter })?;
        let list: Vec<CaseResponse> = self.app.wrap().query_wasm_smart(JURY, &jury::QueryMsg::Cases { before: None, limit: Some(1) })?;
        Ok(list[0].id)
    }
    fn draw(&mut self, case: u64) -> Vec<String> {
        let c = self.case(case);
        self.wait(c.round_at.saturating_sub(self.now()));
        self.jury("anyone", jury::ExecuteMsg::Draw { case, signature: sign(c.round).into() }).unwrap();
        self.case(case).jurors.into_iter().map(|j| j.addr).collect()
    }
    fn seal(&mut self, case: u64, juror: &str, answer: Verdict) -> anyhow::Result<AppResponse> {
        let draw = 1 + u8::from(self.case(case).redrawn);
        self.jury(juror, jury::ExecuteMsg::Seal { case, hash: seal("case", case, draw, juror, word(answer), &salt()) })
    }
    fn open_answer(&mut self, case: u64, juror: &str, answer: Verdict) -> anyhow::Result<AppResponse> {
        self.jury(juror, jury::ExecuteMsg::OpenAnswer { case, answer, salt: salt() })
    }
    /// These jurors seal their answers, the time to seal passes, and they open them.
    fn answer(&mut self, case: u64, all: &[(&[String], Verdict)]) {
        for (jurors, answer) in all {
            for j in *jurors {
                self.seal(case, j, *answer).unwrap();
            }
        }
        let c = self.case(case);
        if c.stage == Stage::Open {
            self.wait(c.seal_until.unwrap() - self.now());
        }
        for (jurors, answer) in all {
            for j in *jurors {
                self.open_answer(case, j, *answer).unwrap();
            }
        }
    }
    fn close(&mut self, case: u64) -> Stage {
        self.jury("anyone", jury::ExecuteMsg::Close { case }).unwrap();
        self.case(case).stage
    }
    /// A whole case: `yes` jurors say true, `no` say false, the others nothing.
    fn verdict(&mut self, case: u64, yes: usize, no: usize) -> Stage {
        let jurors = self.draw(case);
        self.answer(case, &[(&jurors[..yes], Verdict::True), (&jurors[yes..yes + no], Verdict::False)]);
        self.close(case)
    }
    fn propose(&mut self, kind: Kind, actions: Vec<Action>) -> u64 {
        let msg = assembly::ExecuteMsg::Propose { kind, title: "A decision".into(), summary: String::new(), link: None, actions };
        self.assembly("m00", msg).unwrap();
        let all: Vec<ProposalResponse> = self.app.wrap().query_wasm_smart(ASSEMBLY, &assembly::QueryMsg::Proposals { start_after: None, limit: Some(50) }).unwrap();
        all.last().unwrap().id
    }
    fn proposal(&self, id: u64) -> ProposalResponse {
        self.app.wrap().query_wasm_smart(ASSEMBLY, &assembly::QueryMsg::Proposal { id }).unwrap()
    }
    fn vote(&mut self, id: u64) {
        for n in 0..10 {
            self.assembly(&format!("m{n:02}"), assembly::ExecuteMsg::Vote { id, choice: Choice::Yes }).unwrap();
        }
    }
    fn adopt(&mut self, id: u64) {
        for r in self.proposal(id).rounds {
            self.wait(r.opens - self.now());
            self.vote(id);
            self.wait(r.closes - self.now());
        }
        self.assembly("m00", assembly::ExecuteMsg::Queue { id }).unwrap();
    }
    fn queued(&self) -> timelock::QueuedResponse {
        let all: Vec<timelock::QueuedResponse> = self.app.wrap().query_wasm_smart(TIMELOCK, &timelock::QueryMsg::List { start_after: None, limit: Some(100) }).unwrap();
        all.last().unwrap().clone()
    }
    fn carry_out(&mut self) -> anyhow::Result<AppResponse> {
        let id = self.queued().id;
        self.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id }, &[])
    }
    fn decide(&mut self, action: Action) -> anyhow::Result<AppResponse> {
        let needs: timelock::NeedsResponse = self.app.wrap().query_wasm_smart(TIMELOCK, &timelock::QueryMsg::Needs { actions: vec![action.clone()] })?;
        let id = self.propose(needs.kind, vec![action]);
        self.adopt(id);
        self.wait(self.queued().ready_at - self.now());
        self.carry_out()
    }
    fn members(&self) -> u64 {
        let w: members::TotalWeightResponse = self.app.wrap().query_wasm_smart(MEMBERS, &members::QueryMsg::TotalWeight { at_height: None }).unwrap();
        w.weight
    }
    fn facts(&self, world: &str) -> Vec<(Verdict, bool)> {
        let list: Vec<Fact> = self.app.wrap().query_wasm_smart(JURY, &jury::QueryMsg::World { world: world.into() }).unwrap();
        list.into_iter().map(|f| (f.verdict, f.by_assembly)).collect()
    }
}

fn salt() -> String {
    "5a".repeat(32)
}
fn word(answer: Verdict) -> &'static str {
    match answer {
        Verdict::True => "true",
        Verdict::False => "false",
        Verdict::Contested => "contested",
    }
}
fn myth(w: &str, value: &str) -> Matter {
    Matter::Fact { world: w.into(), kind: "Myth".into(), value: value.into() }
}
fn breaks(proposal: u64) -> Matter {
    Matter::Review { proposal, reason: "One member, one vote.".into() }
}
fn add(who: &str) -> Action {
    Action::UpdateMembers { add: vec![who.into()], remove: vec![] }
}

#[test]
fn the_lot_comes_from_a_round_nobody_knew() {
    let mut d = Dao::new();
    let id = d.open("m05", myth(&world(1), "Icarus")).unwrap();
    let c = d.case(id);
    assert_eq!((c.stage, c.among, c.seats), (Stage::Lot, 40, 0));
    assert!(c.round_at >= d.now() + 600 && c.round_at < d.now() + 603);
    let mut draw = |signature: Vec<u8>| d.jury("anyone", jury::ExecuteMsg::Draw { case: id, signature: signature.into() });
    assert!(why(draw(sign(c.round - 1))).contains("not round"));
    assert!(why(draw(vec![7; 48])).contains("not round"));
    assert!(why(draw(vec![])).contains("not round"));

    // leaving after the round is out moves nobody else's seat
    let mut other = Dao::new();
    other.open("m05", myth(&world(1), "Icarus")).unwrap();
    let jurors = d.draw(id);
    assert_eq!(jurors.len(), 25);
    assert!(!jurors.contains(&"m05".to_string()), "nobody judges their own case");
    let gone = jurors[3].clone();
    other.app.execute_contract(a(&gone), a(MEMBERS), &members::ExecuteMsg::Leave {}, &[]).unwrap();
    let theirs = other.draw(id);
    assert_eq!(jurors.iter().filter(|j| !theirs.contains(j)).collect::<Vec<_>>(), [&gone]);

    assert!(why(d.jury("anyone", jury::ExecuteMsg::Draw { case: id, signature: sign(c.round).into() })).contains("already drawn"));
    let outside = (0..40).map(|n| format!("m{n:02}")).find(|m| !jurors.contains(m)).unwrap();
    assert!(why(d.seal(id, &outside, Verdict::True)).contains("did not draw you"));

    // another case in the same second waits for the same round, and still gets another jury
    let mut d = Dao::new();
    let (one, two) = (d.open("m01", myth(&world(1), "Icarus")).unwrap(), d.open("m02", myth(&world(1), "Daedalus")).unwrap());
    assert_eq!(d.case(one).round, d.case(two).round);
    assert_ne!(d.draw(one), d.draw(two));
}

#[test]
fn a_verdict_counts_the_whole_jury() {
    let mut d = Dao::new();
    let mut ask = |value: &str, yes, no| {
        let id = d.open("m05", myth(&world(1), value)).unwrap();
        d.verdict(id, yes, no)
    };
    assert_eq!(ask("Icarus", 15, 0), Stage::Decided { verdict: Verdict::True });
    assert_eq!(ask("Sisyphus", 14, 0), Stage::Decided { verdict: Verdict::Contested }, "silence is no yes");
    assert_eq!(ask("Orpheus", 0, 15), Stage::Decided { verdict: Verdict::False });
    assert_eq!(ask("Medusa", 11, 11), Stage::Decided { verdict: Verdict::Contested }, "two sides, and neither has its share");
    assert_eq!(d.facts(&world(1)).len(), 4);
    assert!(d.facts(&world(2)).is_empty());
}

#[test]
fn facts_are_asked_once_and_an_appeal_goes_on_top() {
    let mut d = Dao::new();
    let w = world(1);
    assert!(why(d.open("stranger", myth(&w, "Icarus"))).contains("whose vote counts"));
    assert!(why(d.open("m01", myth("abc", "Icarus"))).contains("no such world"));
    assert!(why(d.open("m01", myth(&w, " Icarus"))).contains("1 to 80"));
    let colour = || Matter::Fact { world: world(1), kind: "Colour".into(), value: "Blue".into() };
    assert!(why(d.open("m01", colour())).contains("not approved this kind"));
    let id = d.open("m01", myth(&w, "Icarus")).unwrap();
    assert!(why(d.open("m01", myth(&w, "Orpheus"))).contains("One at a time"));
    assert!(why(d.open("m02", myth(&w, "ICARUS"))).contains("already decided"));
    d.verdict(id, 3, 15);

    let appeal = |value: &str| Action::SetVerdict { world: world(1), kind: "Myth".into(), value: value.into(), verdict: Verdict::True };
    assert!(why(d.decide(appeal("Orpheus"))).contains("No jury has decided"));
    d.decide(appeal("Icarus")).unwrap();
    assert_eq!(d.facts(&w), [(Verdict::False, false), (Verdict::True, true)], "the jury's verdict stays in the record");

    d.decide(Action::SetFactKinds { kinds: vec!["Myth".into(), "Colour".into()] }).unwrap();
    d.open("m01", colour()).unwrap();
    // new rules are for new juries
    d.decide(Action::SetJuryRules { rules: JuryRules { seats: 9, days: 3, share: Decimal::percent(55), ..JuryRules::charter() } }).unwrap();
    let id = d.open("m02", myth(&w, "Orpheus")).unwrap();
    assert_eq!(d.draw(id).len(), 9);
    assert_eq!(d.case(id).needed, 5);
    let all: Vec<Fact> = d.app.wrap().query_wasm_smart(JURY, &jury::QueryMsg::Facts { after: 1, limit: 500 }).unwrap();
    assert_eq!(all.len(), 1);
    // only the timelock changes any of this
    assert!(d.jury("m00", jury::ExecuteMsg::SetKinds { kinds: vec!["Myth".into()] }).is_err());
    assert!(d.jury("m00", jury::ExecuteMsg::SetVerdict { world: w, kind: "Myth".into(), value: "Icarus".into(), verdict: Verdict::False }).is_err());
}

#[test]
fn a_case_nobody_draws_lapses() {
    let mut d = Dao::new();
    let p = d.propose(Kind::Ordinary, vec![add("new")]);
    let id = d.open("m05", breaks(p)).unwrap();
    assert_eq!(d.proposal(p).status, Status::Review);
    d.wait(7 * DAY);
    assert!(why(d.jury("anyone", jury::ExecuteMsg::Close { case: id })).contains("still has time"));
    d.wait(DAY);
    d.jury("anyone", jury::ExecuteMsg::Close { case: id }).unwrap();
    assert_eq!((d.case(id).stage, d.proposal(p).status), (Stage::Lapsed, Status::Deliberation));
    let id = d.open("m05", myth(&world(1), "Icarus")).unwrap();
    d.wait(8 * DAY);
    d.jury("anyone", jury::ExecuteMsg::Close { case: id }).unwrap();
    assert!(why(d.jury("anyone", jury::ExecuteMsg::Close { case: id })).contains("closed"));
    d.open("m06", myth(&world(1), "Icarus")).unwrap();
}

#[test]
fn a_review_before_the_vote() {
    // true: it never comes to a vote
    let mut d = Dao::new();
    let p = d.propose(Kind::Ordinary, vec![add("new")]);
    let id = d.open("m05", breaks(p)).unwrap();
    let jurors = d.draw(id);
    assert!(!jurors.contains(&"m00".to_string()), "nor does the proposer");
    d.answer(id, &[(&jurors[..15], Verdict::True)]);
    d.close(id);
    d.wait(21 * DAY);
    assert_eq!(d.proposal(p).status, Status::Stopped);
    assert!(d.assembly("m01", assembly::ExecuteMsg::Vote { id: p, choice: Choice::Yes }).is_err());

    // contested: two votes, as a change to the Charter
    let p = d.propose(Kind::Ordinary, vec![add("new")]);
    let opens = d.proposal(p).rounds[0].opens;
    let id = d.open("m05", breaks(p)).unwrap();
    assert_eq!(d.verdict(id, 7, 6), Stage::Decided { verdict: Verdict::Contested });
    let now = d.proposal(p);
    assert_eq!((now.kind, now.rounds.len(), now.rounds[0].opens), (Kind::Charter, 2, opens), "the vote opens when it was going to");
    assert!(why(d.open("m06", breaks(p))).contains("already looked"));

    // false, but late: the vote waits for the verdict and then has its full time
    let p = d.propose(Kind::Ordinary, vec![add("new")]);
    d.wait(20 * DAY);
    let id = d.open("m05", breaks(p)).unwrap();
    d.wait(2 * DAY);
    assert_eq!(d.proposal(p).status, Status::Review);
    assert!(why(d.assembly("m01", assembly::ExecuteMsg::Vote { id: p, choice: Choice::Yes })).contains("not open"));
    d.verdict(id, 0, 15);
    let now = d.proposal(p);
    assert_eq!((now.kind, now.status, now.rounds[0].closes), (Kind::Ordinary, Status::Voting { round: 1 }, d.now() + 14 * DAY));
    assert!(why(d.open("m06", breaks(p))).contains("before the vote opens"));
}

#[test]
fn a_review_while_a_decision_waits() {
    // false: it goes on
    let mut d = Dao::new();
    let p = d.propose(Kind::Ordinary, vec![add("new")]);
    d.adopt(p);
    let id = d.open("m05", breaks(p)).unwrap();
    d.wait(4 * DAY);
    assert!(why(d.carry_out()).contains("jury is looking"));
    d.verdict(id, 0, 15);
    d.carry_out().unwrap();
    assert_eq!(d.members(), 41);
    assert!(why(d.open("m05", breaks(p))).contains("already looked"));

    // once the wait is over nobody can stop it any more
    let p = d.propose(Kind::Ordinary, vec![add("second")]);
    d.adopt(p);
    d.wait(3 * DAY);
    assert!(why(d.open("m05", breaks(p))).contains("wait is over"));
    d.carry_out().unwrap();

    // true: it is dropped for good
    let p = d.propose(Kind::Ordinary, vec![add("other")]);
    d.adopt(p);
    let id = d.open("m05", breaks(p)).unwrap();
    d.verdict(id, 15, 0);
    d.wait(30 * DAY);
    assert_eq!((d.proposal(p).status, d.queued().dropped), (Status::Stopped, true));
    assert!(why(d.carry_out()).contains("dropped"));
    assert!(d.assembly("m00", assembly::ExecuteMsg::Queue { id: p }).is_err());

    // contested: the vote is set aside, and the same members vote twice, on new ballots
    let p = d.propose(Kind::Ordinary, vec![add("third")]);
    d.adopt(p);
    let id = d.open("m05", breaks(p)).unwrap();
    d.verdict(id, 10, 10);
    let now = d.proposal(p);
    assert_eq!((now.kind, now.status, now.set_aside.len(), now.set_aside[0].yes), (Kind::Charter, Status::Deliberation, 1, 10));
    assert!(d.carry_out().is_err());
    assert!(why(d.open("m06", breaks(p))).contains("already looked"));
    d.wait(21 * DAY);
    d.vote(p);
    d.wait(44 * DAY);
    d.vote(p);
    d.wait(14 * DAY);
    d.assembly("m00", assembly::ExecuteMsg::Queue { id: p }).unwrap();
    d.wait(14 * DAY);
    d.carry_out().unwrap();
    assert_eq!(d.members(), 43);

    // nobody waits with the queue until the review is too late
    let p = d.propose(Kind::Ordinary, vec![add("fourth")]);
    d.wait(21 * DAY);
    d.vote(p);
    d.wait(60 * DAY);
    d.open("m05", breaks(p)).unwrap();
    assert!(d.assembly("m00", assembly::ExecuteMsg::Queue { id: p }).is_err());
    // a decision with nothing to carry out can be reviewed for three days
    let p = d.propose(Kind::Ordinary, vec![]);
    d.wait(21 * DAY);
    d.vote(p);
    d.wait(17 * DAY);
    assert!(why(d.open("m06", breaks(p))).contains("in the wait after"));
}

#[test]
fn only_the_juries_hold_and_only_the_assembly_drops() {
    let mut d = Dao::new();
    let p = d.propose(Kind::Ordinary, vec![add("new")]);
    for msg in [assembly::ExecuteMsg::Hold { id: p }, assembly::ExecuteMsg::Reviewed { id: p, verdict: Some(Verdict::True) }] {
        assert!(why(d.assembly("m00", msg)).contains("Only the juries"));
    }
    for msg in [timelock::ExecuteMsg::Hold { proposal_id: p }, timelock::ExecuteMsg::Settle { proposal_id: p, go_on: false }] {
        assert!(d.app.execute_contract(a("m00"), a(TIMELOCK), &msg, &[]).is_err());
    }
    // a vote cannot speak to the juries in another way than its own actions
    let around = Action::Execute { contract: JURY.into(), msg: to_json_binary(&jury::ExecuteMsg::SetKinds { kinds: vec!["X".into()] }).unwrap(), funds: vec![] };
    let msg = assembly::ExecuteMsg::Propose { kind: Kind::Ordinary, title: "x".into(), summary: String::new(), link: None, actions: vec![around] };
    assert!(why(d.assembly("m00", msg)).contains("own actions"));
}

#[test]
fn a_jury_ends_memberships_one_person_holds_twice() {
    let mut d = Dao::new();
    let double = |keep: &str, extra: &[&str]| Matter::Double { keep: keep.into(), extra: extra.iter().map(|e| e.to_string()).collect() };
    assert!(why(d.open("m05", double("m07", &["stranger"]))).contains("Not a member"));
    assert!(d.open("m05", double("m07", &["m07"])).is_err());
    assert!(d.open("m05", double("m07", &[])).is_err());
    let id = d.open("m05", double("m07", &["m08", "m09"])).unwrap();
    let jurors = d.draw(id);
    assert!(["m05", "m07", "m08", "m09"].iter().all(|m| !jurors.contains(&m.to_string())));
    d.answer(id, &[(&jurors[..15], Verdict::True)]);
    d.close(id);
    assert_eq!(d.members(), 38);
    let id = d.open("m05", double("m07", &["m10"])).unwrap();
    d.verdict(id, 14, 0);
    assert_eq!(d.members(), 38, "contested ends nothing");
}

#[test]
fn a_small_dao_has_small_juries_but_never_fewer_than_nine() {
    let mut d = Dao::with(10);
    let id = d.open("m05", myth(&world(1), "Icarus")).unwrap();
    assert_eq!(d.draw(id).len(), 9);
    assert_eq!(d.case(id).needed, 6);
    let mut d = Dao::with(9);
    assert!(why(d.open("m05", myth(&world(1), "Icarus"))).contains("Too few"));
}

/// One dukát, in the unit the chain counts in.
const ONE: u128 = 1_000_000;

#[test]
fn jurors_who_answered_are_paid_from_a_purse_the_assembly_fills() {
    let mut d = Dao::new();
    d.app.init_modules(|router, _, storage| router.bank.init_balance(storage, &a(TIMELOCK), vec![coin(1_000 * ONE, "udukat")]).unwrap());
    let w = world(1);
    let holds = |d: &Dao, who: &str| d.app.wrap().query_balance(who, "udukat").unwrap().amount.u128();
    let pay = |d: &Dao, who: &str| -> PayResponse { d.app.wrap().query_wasm_smart(JURY, &jury::QueryMsg::Pay { addr: who.into() }).unwrap() };
    let claim = |d: &mut Dao, who: &str| d.jury(who, jury::ExecuteMsg::ClaimPay {});
    let rules = |dukaty: u128| Action::SetJuryRules { rules: JuryRules { pay: Uint128::new(dukaty), ..JuryRules::charter() } };

    // Until a vote names an amount, a verdict owes nobody anything.
    let id = d.open("m01", myth(&w, "Icarus")).unwrap();
    let jurors = d.draw(id);
    d.answer(id, &[(&jurors[..15], Verdict::True)]);
    d.close(id);
    assert_eq!((d.case(id).pay.u128(), pay(&d, &jurors[0]).owed_to_all.u128()), (0, 0));
    assert!(why(claim(&mut d, &jurors[0])).contains("No pay"));

    // No vote can name more than 10 dukáty, and only the timelock sets it.
    let check = |d: &Dao, action: Action| -> Option<String> {
        d.app.wrap().query_wasm_smart(TIMELOCK, &timelock::QueryMsg::CheckActions { kind: Kind::Ordinary, actions: vec![action] }).unwrap()
    };
    assert!(check(&d, rules(10 * ONE + 1)).unwrap().contains("at most 10"));
    assert_eq!(check(&d, rules(10 * ONE)), None);
    let two = JuryRules { pay: Uint128::new(2 * ONE), ..JuryRules::charter() };
    assert!(d.jury("m00", jury::ExecuteMsg::SetRules { rules: two }).is_err());
    d.decide(rules(2 * ONE)).unwrap();

    // 15 say true, 3 say false and 7 say nothing: 18 are owed, whatever they answered.
    let id = d.open("m01", myth(&w, "Orpheus")).unwrap();
    let jurors = d.draw(id);
    d.answer(id, &[(&jurors[..3], Verdict::False), (&jurors[3..18], Verdict::True)]);
    assert_eq!(pay(&d, &jurors[0]).owed.u128(), 0, "nothing is owed before the verdict");
    d.jury("anyone", jury::ExecuteMsg::Close { case: id }).unwrap();
    assert_eq!(d.case(id).pay.u128(), 2 * ONE);
    let p = pay(&d, &jurors[0]);
    assert_eq!((p.owed.u128(), p.owed_to_all.u128(), p.purse.u128()), (2 * ONE, 36 * ONE, 0));
    assert_eq!(pay(&d, &jurors[17]).owed.u128(), 2 * ONE);
    assert_eq!(pay(&d, &jurors[18]).owed.u128(), 0, "a juror who said nothing is owed nothing");
    assert_eq!(pay(&d, "m01").owed.u128(), 0, "nor is the member who brought the case");
    assert!(why(claim(&mut d, &jurors[0])).contains("purse is empty"));

    // The purse is filled by a spend like any other: a vote, and seven days of waiting.
    let spend = d.propose(Kind::Ordinary, vec![Action::Spend { to: JURY.into(), amount: coin(5 * ONE, "udukat") }]);
    d.adopt(spend);
    d.wait(3 * DAY);
    assert!(why(d.carry_out()).contains("Not before"));
    d.wait(4 * DAY);
    d.carry_out().unwrap();
    assert_eq!((holds(&d, TIMELOCK), holds(&d, JURY)), (995 * ONE, 5 * ONE));

    let before: Vec<u128> = jurors.iter().map(|j| holds(&d, j)).collect();
    let got = |d: &Dao, n: usize| holds(d, &jurors[n]) - before[n];
    claim(&mut d, &jurors[0]).unwrap();
    claim(&mut d, &jurors[1]).unwrap();
    claim(&mut d, &jurors[2]).unwrap(); // the purse holds one dukát more, and the other stays owed
    assert_eq!([got(&d, 0), got(&d, 1), got(&d, 2)], [2 * ONE, 2 * ONE, ONE]);
    assert!(why(claim(&mut d, &jurors[0])).contains("No pay"), "nobody is paid twice");
    assert!(why(claim(&mut d, &jurors[2])).contains("purse is empty"));
    assert!(why(claim(&mut d, &jurors[20])).contains("No pay"));
    let p = pay(&d, &jurors[2]);
    assert_eq!((p.owed.u128(), p.owed_to_all.u128(), p.purse.u128()), (ONE, 31 * ONE, 0));

    // A new amount is for new juries, and a case without a verdict owes nobody.
    d.decide(rules(0)).unwrap();
    let id = d.open("m01", myth(&w, "Daedalus")).unwrap();
    let jurors = d.draw(id);
    d.answer(id, &[(&jurors[..15], Verdict::True)]);
    d.close(id);
    d.decide(rules(2 * ONE)).unwrap();
    let id = d.open("m01", myth(&w, "Ariadne")).unwrap();
    d.wait(8 * DAY);
    d.jury("anyone", jury::ExecuteMsg::Close { case: id }).unwrap();
    assert_eq!((d.case(id).stage, pay(&d, "m02").owed_to_all.u128()), (Stage::Lapsed, 31 * ONE));
}
