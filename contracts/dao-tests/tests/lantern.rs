//! The lantern: one member drawn by lot writes the best case against each proposal, and stops nothing.
mod support;
use dao_common::msg::{assembly::Status, jury, jury::LanternResponse};
use dao_common::Kind;
use support::*;

fn lantern(d: &Dao, id: u64) -> Option<LanternResponse> {
    d.ask(JURY, &jury::QueryMsg::Lantern { proposal: id })
}
fn light(d: &mut Dao, id: u64) -> String {
    let l = lantern(d, id).unwrap();
    d.until(l.round_at.max(d.now()));
    d.jury("anyone", jury::ExecuteMsg::Light { proposal: id, signature: sign(l.round) }).unwrap();
    lantern(d, id).unwrap().bearer.unwrap()
}
fn write(d: &mut Dao, who: &str, id: u64, text: &str) -> anyhow::Result<cw_multi_test::AppResponse> {
    d.jury(who, jury::ExecuteMsg::Against { proposal: id, text: text.into() })
}

#[test]
fn one_member_by_lot_writes_the_case_against() {
    let mut d = grown(12);
    let id = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    let l = lantern(&d, id).unwrap();
    assert!(l.round_at > d.now(), "nobody knows the number yet");
    assert!(l.bearer.is_none() && l.text.is_none() && l.open);
    // the number is fixed from the start: neither waiting nor another round changes who is drawn
    d.wait(120);
    assert_eq!(lantern(&d, id).unwrap().round, l.round);
    assert!(why(d.jury("m03", jury::ExecuteMsg::Light { proposal: id, signature: sign(l.round + 1) })).contains("not round"));
    let bearer = light(&mut d, id);
    assert_ne!(bearer, "m00", "the Founder proposes and gives the opinion");
    assert!(why(d.jury("m03", jury::ExecuteMsg::Light { proposal: id, signature: sign(l.round) })).contains("already lit"));

    let other = if bearer == "m03" { "m04" } else { "m03" };
    assert!(why(write(&mut d, other, id, "No.")).contains("did not give you"));
    assert!(why(write(&mut d, &bearer, id, "  ")).contains("1 to 2,000"));
    assert!(why(write(&mut d, &bearer, id, &"é".repeat(2001))).contains("1 to 2,000"));
    write(&mut d, &bearer, id, "It costs too much.").unwrap();
    write(&mut d, &bearer, id, &"é".repeat(2000)).unwrap();
    write(&mut d, &bearer, id, "It costs too much, and it can wait.").unwrap();
    // from the vote on everybody votes on the same words
    d.until(d.proposal(id).rounds[0].opens);
    assert!(why(write(&mut d, &bearer, id, "Another thought.")).contains("stays as it is"));
    let l = lantern(&d, id).unwrap();
    assert_eq!((l.text.unwrap().as_str(), l.open, l.final_from), ("It costs too much, and it can wait.", false, d.proposal(id).rounds[0].opens));
    d.adopt(id, 12);
}

#[test]
fn the_vote_goes_on_without_it() {
    let mut d = grown(12);
    // nobody lights the first, and the bearer of the second says nothing until its vote is open
    let (first, second) = (d.propose("m00", Kind::Ordinary, vec![]).unwrap(), d.propose("m00", Kind::Ordinary, vec![]).unwrap());
    let bearer = light(&mut d, second);
    d.until(d.proposal(first).rounds[0].opens);
    assert_eq!(d.proposal(first).status, Status::Voting { round: 1 });
    write(&mut d, &bearer, second, "Late, but here it is.").unwrap();
    assert!(why(write(&mut d, &bearer, second, "And more.")).contains("stays as it is"));
    d.adopt(first, 12);
    assert!(!lantern(&d, first).unwrap().open);
    let round = lantern(&d, first).unwrap().round;
    assert!(why(d.jury("m03", jury::ExecuteMsg::Light { proposal: first, signature: sign(round) })).contains("vote is over"));
}

#[test]
fn an_initiative_gets_its_lantern_once_it_is_a_proposal() {
    let mut d = grown(12);
    let id = d.propose("m05", Kind::Ordinary, vec![]).unwrap();
    assert_eq!(d.proposal(id).status, Status::Initiative);
    assert!(lantern(&d, id).is_none());
    assert!(why(d.jury("m03", jury::ExecuteMsg::Light { proposal: id, signature: sign(9) })).contains("deliberation begins"));
    for n in 0..12 {
        if d.proposal(id).submitted.is_none() && n != 5 {
            d.assembly(&format!("m{n:02}"), dao_common::msg::assembly::ExecuteMsg::Endorse { id }).unwrap();
        }
    }
    let bearer = light(&mut d, id);
    assert!(bearer != "m05" && bearer != "m00", "neither the proposer nor the Founder");
}

#[test]
fn senators_give_the_opinion_and_are_not_drawn() {
    let mut d = grown(12);
    d.first_senate(9);
    let seated: Vec<String> = (1..=27).filter_map(|s| d.holder(s)).collect();
    assert_eq!(seated.len(), 9);
    for _ in 0..4 {
        let id = d.propose("m01", Kind::Ordinary, vec![]).unwrap();
        let bearer = light(&mut d, id);
        assert!(!seated.contains(&bearer), "{bearer} sits in the Senate");
    }
}

#[test]
fn with_nobody_to_draw_there_is_no_lantern() {
    let mut d = grown(1);
    let id = d.propose("m00", Kind::Ordinary, vec![]).unwrap();
    let l = lantern(&d, id).unwrap();
    d.until(l.round_at);
    assert!(why(d.jury("m00", jury::ExecuteMsg::Light { proposal: id, signature: sign(l.round) })).contains("nobody to draw"));
}
