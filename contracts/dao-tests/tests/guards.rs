//! The DAO's checks on itself (the Charter, Parts II, V, VIII and XII): which decisions need the Charter's majority, that
//! a proposal keeps the rules it began with, how a membership ends, that a jury must be heard, and one pause for all.

mod support;

use cosmwasm_std::{coin, Decimal};
use cw_multi_test::Executor;
use dao_common::life::{seal, CivicRules, SenateRules};
use dao_common::msg::assembly::{self, Choice, Status};
use dao_common::msg::jury::{CaseResponse, Matter, Stage};
use dao_common::msg::{jury, members, senate, timelock};
use dao_common::{Action, JuryRules, Kind, TimelockRules, Verdict, VoteRules};
use support::*;

fn check(d: &Dao, kind: Kind, actions: Vec<Action>) -> Option<String> {
    d.ask(TIMELOCK, &timelock::QueryMsg::CheckActions { kind, actions })
}
fn needs(d: &Dao, action: Action) -> (Kind, Option<String>) {
    let n: timelock::NeedsResponse = d.ask(TIMELOCK, &timelock::QueryMsg::Needs { actions: vec![action] });
    (n.kind, n.why)
}
fn joining(n: usize) -> Action {
    Action::UpdateMembers { add: (0..n).map(|i| format!("friend{i}")).collect(), remove: vec![] }
}
fn new_code() -> Action {
    Action::ApproveCode { checksum: "ab".repeat(32) }
}
fn case(d: &Dao, id: u64) -> CaseResponse {
    d.ask(JURY, &jury::QueryMsg::Case { id })
}
fn draw(d: &mut Dao, id: u64) -> CaseResponse {
    let c = case(d, id);
    d.until(c.round_at);
    d.jury("anyone", jury::ExecuteMsg::Draw { case: id, signature: sign(c.round) }).unwrap();
    case(d, id)
}
fn seal_as(d: &mut Dao, id: u64, draw: u8, who: &str, word: &str) -> anyhow::Result<cw_multi_test::AppResponse> {
    d.jury(who, jury::ExecuteMsg::Seal { case: id, hash: seal("case", id, draw, who, word, &salt()) })
}
fn open_as(d: &mut Dao, id: u64, who: &str, answer: Verdict) -> anyhow::Result<cw_multi_test::AppResponse> {
    d.jury(who, jury::ExecuteMsg::OpenAnswer { case: id, answer, salt: salt() })
}

#[test]
fn loosening_a_rule_needs_the_charters_majority() {
    let d = grown(20);
    let t = TimelockRules::charter();
    let looser = [
        Action::SetVoteRules { rules: VoteRules { voting_days: 7, ..VoteRules::charter() } },
        Action::SetTimelockRules { rules: TimelockRules { delay_ordinary_days: 1, ..t.clone() } },
        Action::SetMaturity { days: 29 },
        Action::SetRegistrar { registrar: Some("server".into()), daily_cap: 51 },
        Action::SetJuryRules { rules: JuryRules { seats: 9, ..JuryRules::charter() } },
        Action::SetSenateRules { rules: SenateRules { term_limit: 3, ..SenateRules::charter() } },
        Action::SetCivicRules { rules: CivicRules { max_grant_share: Decimal::percent(50), ..CivicRules::charter() } },
        new_code(),
        Action::Upgrade { name: "v2".into(), program: "ab".repeat(32) },
        Action::Migrate { contract: MEMBERS.into(), code_id: 1, msg: Default::default() },
        joining(51),
    ];
    for a in looser {
        let (kind, reason) = needs(&d, a.clone());
        assert_eq!(kind, Kind::Charter, "{a:?}");
        assert_eq!(check(&d, Kind::Ordinary, vec![a.clone()]), reason, "the same sentence");
        assert!(reason.unwrap().contains("like a change to the Charter"));
        assert_eq!(check(&d, Kind::Charter, vec![a]), None);
    }
    let stricter = [
        Action::SetVoteRules { rules: VoteRules { voting_days: 21, ..VoteRules::charter() } },
        Action::SetTimelockRules { rules: TimelockRules { delay_ordinary_days: 5, ..t } },
        Action::SetMaturity { days: 40 },
        Action::SetRegistrar { registrar: None, daily_cap: 0 },
        Action::SetRegistrar { registrar: Some("other".into()), daily_cap: 50 },
        Action::SetJuryRules { rules: JuryRules { seats: 27, ..JuryRules::charter() } },
        Action::SetSenateRules { rules: SenateRules { term_limit: 1, ..SenateRules::charter() } },
        Action::RatifyPause { days: 5 },
        joining(50),
    ];
    for a in stricter {
        assert_eq!((needs(&d, a.clone()), check(&d, Kind::Ordinary, vec![a])), ((Kind::Ordinary, None), None));
    }
    // two halves of one proposal are added up
    assert!(check(&d, Kind::Ordinary, vec![joining(30), joining(30)]).unwrap().contains("this many members"));
    assert_eq!(needs(&d, Action::Censure {}).0, Kind::Recall);
}

#[test]
fn a_rule_is_compared_again_when_it_is_carried_out() {
    let mut d = grown(20);
    let voting = |days| Action::SetVoteRules { rules: VoteRules { voting_days: days, ..VoteRules::charter() } };
    let (first, second) = (d.propose("m00", Kind::Ordinary, vec![voting(28)]).unwrap(), d.propose("m00", Kind::Ordinary, vec![voting(21)]).unwrap());
    d.until(d.proposal(first).rounds[0].opens);
    for id in [first, second] {
        for n in 0..3 {
            d.assembly(&format!("m{n:02}"), assembly::ExecuteMsg::Vote { id, choice: Choice::Yes }).unwrap();
        }
    }
    d.until(d.proposal(first).rounds[0].closes);
    d.carry_out(first).unwrap();
    assert!(why(d.carry_out(second)).contains("less time to vote"), "21 days were stricter than 14, and are looser than 28");
}

#[test]
fn a_proposal_keeps_the_rules_it_began_with() {
    let mut d = grown(20);
    let gift = Action::Spend { to: "friend".into(), amount: coin(5, DENOM) };
    let lost = d.propose("m00", Kind::Ordinary, vec![gift.clone()]).unwrap();
    d.until(d.proposal(lost).rounds[0].opens);
    d.assembly("m00", assembly::ExecuteMsg::Vote { id: lost, choice: Choice::Yes }).unwrap();
    d.until(d.proposal(lost).rounds[0].closes);
    assert_eq!(d.proposal(lost).status, Status::Rejected, "one of 20 is under 10%");

    let mut rules = VoteRules::charter();
    rules.quorum.ordinary = Decimal::percent(5);
    let change = d.propose("m00", Kind::Charter, vec![Action::SetVoteRules { rules: rules.clone() }]).unwrap();
    d.adopt(change, 5);
    let running = d.propose("m00", Kind::Ordinary, vec![gift.clone()]).unwrap();
    d.carry_out(change).unwrap();
    assert_eq!(d.proposal(lost).status, Status::Rejected, "a lost vote stays lost");
    assert_eq!(d.proposal(running).rules.unwrap().quorum.ordinary, Decimal::percent(10));

    // a new proposal goes by the new rules
    let new = d.propose("m00", Kind::Ordinary, vec![gift]).unwrap();
    assert_eq!(d.proposal(new).rules, Some(rules));
    d.until(d.proposal(new).rounds[0].opens);
    d.assembly("m00", assembly::ExecuteMsg::Vote { id: new, choice: Choice::Yes }).unwrap();
    d.until(d.proposal(new).rounds[0].closes);
    assert_eq!(d.proposal(new).status, Status::Passed);
}

#[test]
fn no_vote_ends_a_membership() {
    let mut d = grown(20);
    let out = Action::UpdateMembers { add: vec![], remove: vec!["m02".into()] };
    for kind in [Kind::Ordinary, Kind::Charter] {
        assert!(why(d.propose("m01", kind, vec![out.clone()])).contains("No vote ends a membership"));
    }
    // leaving is always the member's own, also in a pause
    d.senate("m00", senate::ExecuteMsg::Pause { reason: "An attack.".into() }).unwrap();
    d.members("m02", members::ExecuteMsg::Leave {}).unwrap();
}

#[test]
fn there_is_one_pause_and_a_vote_can_end_it() {
    let mut d = grown(20);
    let register = |d: &mut Dao, who: &str| d.members("server", members::ExecuteMsg::Register { addrs: vec![who.into()] });
    register(&mut d, "early").unwrap();
    assert!(why(d.members("m00", members::ExecuteMsg::Pause {})).contains("one emergency pause"));
    d.senate("m00", senate::ExecuteMsg::Pause { reason: "An attack.".into() }).unwrap();
    assert!(why(register(&mut d, "late")).contains("paused"));
    assert!(why(d.members("server", members::ExecuteMsg::Unregister { addrs: vec!["early".into()] })).contains("paused"));
    d.wait(7 * DAY);
    register(&mut d, "late").unwrap();
    let again = d.senate("m00", senate::ExecuteMsg::Pause { reason: "Again.".into() });
    assert!(why(again).contains("the Assembly's"));

    let vote = |d: &mut Dao, days| {
        let id = d.propose("m00", Kind::Ordinary, vec![Action::RatifyPause { days }]).unwrap();
        d.adopt(id, 3);
        id
    };
    let (long, end) = (vote(&mut d, 30), vote(&mut d, 0));
    d.carry_out(long).unwrap();
    assert!(register(&mut d, "third").is_err());
    d.carry_out(end).unwrap();
    register(&mut d, "third").unwrap();
}

#[test]
fn a_silent_jury_gives_no_verdict() {
    let mut d = grown(20);
    let p = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    let before = d.proposal(p).rounds;
    d.jury("m05", jury::ExecuteMsg::Open { matter: Matter::Review { proposal: p, reason: "One member, one vote.".into() } }).unwrap();
    let first = draw(&mut d, 1);
    assert_eq!((first.seats, first.stage.clone()), (18, Stage::Open));
    // half of the seats is not enough: 9 of 18
    for j in &first.jurors[..9] {
        seal_as(&mut d, 1, 1, &j.addr, "true").unwrap();
    }
    assert!(why(d.jury("anyone", jury::ExecuteMsg::Close { case: 1 })).contains("still has time"));
    d.until(first.seal_until.unwrap());
    d.jury("anyone", jury::ExecuteMsg::Close { case: 1 }).unwrap();
    let c = case(&d, 1);
    assert_eq!((c.stage.clone(), c.redrawn, c.seats, c.sealed, c.jurors.len()), (Stage::Lot, true, 0, 0, 0));
    assert!(c.round > first.round && c.round_at > d.now(), "a new lot nobody knows yet");
    assert_eq!(d.proposal(p).status, Status::Review);

    let second = draw(&mut d, 1);
    seal_as(&mut d, 1, 2, &second.jurors[0].addr, "true").unwrap();
    d.until(second.closes.unwrap());
    d.jury("anyone", jury::ExecuteMsg::Close { case: 1 }).unwrap();
    assert_eq!(case(&d, 1).stage, Stage::Lapsed);
    let after = d.proposal(p);
    assert_eq!((after.kind, after.rounds.len()), (Kind::Ordinary, before.len()), "it goes on as it was");
    assert!(after.rounds[0].opens >= before[0].opens);
}

#[test]
fn answers_stay_sealed_until_the_time_to_seal_is_over() {
    let mut d = grown(20);
    let p = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    d.jury("m05", jury::ExecuteMsg::Open { matter: Matter::Review { proposal: p, reason: "One member, one vote.".into() } }).unwrap();
    let c = draw(&mut d, 1);
    let who: Vec<String> = c.jurors.iter().map(|j| j.addr.clone()).collect();
    assert_eq!((c.closes.unwrap() - d.now(), c.seal_until.unwrap() - d.now()), (7 * DAY, 4 * DAY));
    assert!(why(d.jury(&who[0], jury::ExecuteMsg::Answer { case: 1, answer: Verdict::True, note: None })).contains("seal their answers"));
    assert!(why(d.jury(&who[0], jury::ExecuteMsg::Seal { case: 1, hash: "true".into() })).contains("fingerprint"));
    assert!(why(seal_as(&mut d, 1, 1, "m05", "true")).contains("did not draw you"));
    seal_as(&mut d, 1, 1, &who[0], "false").unwrap();
    seal_as(&mut d, 1, 1, &who[0], "true").unwrap(); // a juror may think again
    seal_as(&mut d, 1, 1, &who[17], "true").unwrap();
    for w in &who[1..12] {
        seal_as(&mut d, 1, 1, w, "true").unwrap();
    }
    let c = case(&d, 1);
    assert_eq!((c.sealed, c.yes, c.jurors.iter().filter(|j| j.sealed).count()), (13, 0, 13));
    assert!(why(open_as(&mut d, 1, &who[0], Verdict::True)).contains("last days"));
    d.until(c.seal_until.unwrap());
    assert_eq!(case(&d, 1).stage, Stage::Opening);
    assert!(why(seal_as(&mut d, 1, 1, &who[13], "true")).contains("seals no answers"));
    assert!(why(open_as(&mut d, 1, &who[0], Verdict::False)).contains("does not open"));
    assert!(why(open_as(&mut d, 1, &who[13], Verdict::True)).contains("no sealed answer"));
    for w in &who[..12] {
        open_as(&mut d, 1, w, Verdict::True).unwrap();
    }
    assert!(why(open_as(&mut d, 1, &who[0], Verdict::True)).contains("no sealed answer"), "once");
    // everyone who sealed has time to open, even when the result is clear
    assert!(why(d.jury("anyone", jury::ExecuteMsg::Close { case: 1 })).contains("still has time"));
    open_as(&mut d, 1, &who[17], Verdict::True).unwrap();
    d.jury("anyone", jury::ExecuteMsg::Close { case: 1 }).unwrap();
    assert_eq!(d.proposal(p).status, Status::Stopped);
}

#[test]
fn a_jury_may_hurry_new_code_and_nothing_else() {
    let mut d = grown(20);
    let urgent = |proposal| Matter::Urgent { proposal, reason: "Members' votes could be lost.".into() };
    let ordinary = d.propose("m00", Kind::Ordinary, vec![joining(1)]).unwrap();
    let mixed = d.propose("m00", Kind::Charter, vec![new_code(), joining(1)]).unwrap();
    for id in [ordinary, mixed] {
        assert!(why(d.jury("m05", jury::ExecuteMsg::Open { matter: urgent(id) })).contains("Only new code"));
    }
    assert!(why(d.assembly("m00", assembly::ExecuteMsg::Urgent { id: mixed, granted: true })).contains("Only the juries"));

    // no: the two votes stay where they were, and nobody asks again
    let slow = d.propose("m00", Kind::Charter, vec![new_code()]).unwrap();
    let planned = d.proposal(slow).rounds;
    d.judge("m05", urgent(slow), Verdict::Contested);
    assert_eq!((d.proposal(slow).rounds, d.proposal(slow).urgent), (planned, false));
    assert!(why(d.jury("m06", jury::ExecuteMsg::Open { matter: urgent(slow) })).contains("already been asked"));

    // yes: one vote at once for seven days, still with a fifth of the members and two thirds
    let fast = |d: &mut Dao, yes: usize, no: usize| {
        let id = d.propose("m00", Kind::Charter, vec![new_code()]).unwrap();
        d.judge("m05", urgent(id), Verdict::True);
        let p = d.proposal(id);
        assert_eq!((p.urgent, p.status, p.rounds.len(), p.rounds[0].closes - d.now()), (true, Status::Voting { round: 1 }, 1, 7 * DAY));
        for n in 0..yes + no {
            let choice = if n < yes { Choice::Yes } else { Choice::No };
            d.assembly(&format!("m{n:02}"), assembly::ExecuteMsg::Vote { id, choice }).unwrap();
        }
        d.until(p.rounds[0].closes);
        id
    };
    let few = fast(&mut d, 3, 0);
    assert_eq!(d.proposal(few).status, Status::Rejected, "3 of 20 are too few");
    let split = fast(&mut d, 6, 4);
    assert_eq!(d.proposal(split).status, Status::Rejected, "60% is less than two thirds");
    let good = fast(&mut d, 4, 0);
    let counted = d.proposal(good).rounds[0].closes;
    d.carry_out(good).unwrap();
    assert_eq!(d.now() - counted, 3 * DAY);
    assert!(d.ask::<bool>(TIMELOCK, &timelock::QueryMsg::CodeApproved { checksum: "ab".repeat(32) }));
}

#[test]
fn a_review_has_the_last_word_on_an_urgent_repair() {
    let mut d = grown(20);
    let id = d.propose("m00", Kind::Charter, vec![new_code()]).unwrap();
    d.jury("m05", jury::ExecuteMsg::Open { matter: Matter::Review { proposal: id, reason: "It breaks a promise.".into() } }).unwrap();
    let held = why(d.jury("m06", jury::ExecuteMsg::Open { matter: Matter::Urgent { proposal: id, reason: "Now.".into() } }));
    assert!(held.contains("before the vote opens"), "{held}");

    // asked first, and reviewed meanwhile: the vote waits for the review, and then opens at once
    let id = d.propose("m00", Kind::Charter, vec![new_code()]).unwrap();
    d.jury("m07", jury::ExecuteMsg::Open { matter: Matter::Urgent { proposal: id, reason: "Now.".into() } }).unwrap();
    d.jury("m08", jury::ExecuteMsg::Open { matter: Matter::Review { proposal: id, reason: "It breaks a promise.".into() } }).unwrap();
    for (case, word, answer) in [(2, "true", Verdict::True), (3, "false", Verdict::False)] {
        let c = draw(&mut d, case);
        for j in &c.jurors {
            seal_as(&mut d, case, 1, &j.addr, word).unwrap();
        }
        for j in &c.jurors {
            open_as(&mut d, case, &j.addr, answer).unwrap();
        }
        assert_eq!(d.proposal(id).status, Status::Review);
        d.jury("anyone", jury::ExecuteMsg::Close { case }).unwrap();
    }
    let p = d.proposal(id);
    assert_eq!((p.urgent, p.status, p.rounds.len(), p.rounds[0].opens), (true, Status::Voting { round: 1 }, 1, d.now()));
}

/// Adopts ordinary proposals that run side by side.
fn adopt_together(d: &mut Dao, all: Vec<Action>) -> Vec<u64> {
    let ids: Vec<u64> = all.into_iter().map(|a| d.propose("m00", Kind::Ordinary, vec![a]).unwrap()).collect();
    d.until(d.proposal(ids[0]).rounds[0].opens);
    for id in &ids {
        for n in 0..3 {
            d.assembly(&format!("m{n:02}"), assembly::ExecuteMsg::Vote { id: *id, choice: Choice::Yes }).unwrap();
        }
    }
    d.until(d.proposal(ids[0]).rounds[0].closes);
    ids
}
fn days(d: &mut Dao, n: u64) {
    d.wait(n * DAY);
}

#[test]
fn members_who_join_within_30_days_count_together() {
    let mut d = grown(20);
    let group = |name: &str, n: usize| Action::UpdateMembers { add: (0..n).map(|i| format!("friend-{name}{i}")).collect(), remove: vec![] };
    let ids = adopt_together(&mut d, vec![group("a", 30), group("b", 20), group("c", 1)]);
    // the first two wait together, and already count
    d.assembly("m00", assembly::ExecuteMsg::Queue { id: ids[1] }).unwrap();
    d.carry_out(ids[0]).unwrap();
    d.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id: 1 }, &[]).unwrap();
    assert!(why(d.carry_out(ids[2])).contains("within 30 days counts"));
    assert!(why(d.propose("m00", Kind::Ordinary, vec![group("d", 1)])).contains("within 30 days counts"));
    assert_eq!(needs(&d, group("d", 1)).0, Kind::Charter);
    assert_eq!(check(&d, Kind::Charter, vec![group("d", 200)]), None, "the Charter's majority may");
    days(&mut d, 29);
    assert_eq!(needs(&d, group("d", 1)).0, Kind::Charter);
    days(&mut d, 1);
    assert_eq!(needs(&d, group("d", 50)).0, Kind::Ordinary);
    d.carry_out(ids[2]).unwrap();
    assert_eq!((needs(&d, group("d", 49)).0, needs(&d, group("d", 50)).0), (Kind::Ordinary, Kind::Charter));
}

#[test]
fn spends_within_90_days_count_together() {
    let mut d = grown(20);
    let percent = 90_000_000_000u128; // of the nine million dukáty in the treasury
    let pay = |n: u128| Action::Spend { to: "friend".into(), amount: coin(n, DENOM) };
    let ids = adopt_together(&mut d, vec![pay(2 * percent), pay(3 * percent), pay(percent)]);
    d.assembly("m00", assembly::ExecuteMsg::Queue { id: ids[1] }).unwrap();
    d.carry_out(ids[0]).unwrap();
    // exactly 5% of what the treasury held before both
    d.app.execute_contract(a("anyone"), a(TIMELOCK), &timelock::ExecuteMsg::Execute { id: 1 }, &[]).unwrap();
    assert_eq!(d.balance("friend"), 5 * percent);
    assert!(why(d.carry_out(ids[2])).contains("within 90 days counts"));
    assert!(why(d.propose("m00", Kind::Ordinary, vec![pay(1)])).contains("within 90 days counts"));
    assert!(needs(&d, Action::FundPool { pool: dao_common::Pool::Training, amount: coin(1, DENOM) }).1.unwrap().contains("within 90 days counts"));
    assert_eq!(check(&d, Kind::Charter, vec![pay(percent)]), None);
    days(&mut d, 89);
    assert_eq!(needs(&d, pay(1)).0, Kind::Charter);
    days(&mut d, 1);
    assert_eq!(needs(&d, pay(4 * percent)).0, Kind::Ordinary);
}

#[test]
fn a_spend_by_the_charters_majority_takes_nothing_from_ordinary_votes() {
    let mut d = grown(20);
    let pay = |n: u128| Action::Spend { to: "friend".into(), amount: coin(n, DENOM) };
    let big = d.propose("m00", Kind::Charter, vec![pay(540_000_000_000)]).unwrap();
    d.adopt(big, 5);
    d.carry_out(big).unwrap();
    assert_eq!(needs(&d, pay(400_000_000_000)).0, Kind::Ordinary);
}

#[test]
fn a_decision_that_a_jury_stopped_no_longer_counts() {
    let mut d = grown(30);
    let pay = Action::Spend { to: "friend".into(), amount: coin(400_000_000_000, DENOM) };
    let ids = adopt_together(&mut d, vec![pay.clone()]);
    d.assembly("m00", assembly::ExecuteMsg::Queue { id: ids[0] }).unwrap();
    assert_eq!(needs(&d, pay.clone()).0, Kind::Charter, "it waits, and counts");
    d.judge("m01", Matter::Review { proposal: ids[0], reason: "It breaks a promise.".into() }, Verdict::True);
    assert_eq!(d.proposal(ids[0]).status, Status::Stopped);
    assert_eq!(needs(&d, pay).0, Kind::Ordinary);
}
