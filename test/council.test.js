import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SEATS, RULES, electionCalendar, handoverAt } from '../public/governance.js';
import { FOUNDING_START } from '../public/economy.js';
import {
  amendmentResult, charterTopics, handoverStatus, nomination, opinionNote, sampleElection, sampleRunoff,
} from '../public/council.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the Senate nomination applies membership and office rules independently of voting', () => {
  for (const role of ['guest', 'other', 'validator']) assert.equal(nomination(role, 10, 0).ok, false);
  assert.equal(nomination('member', RULES.endorsementsToStand - 1, 0).ok, false);
  assert.equal(nomination('member', RULES.endorsementsToStand, RULES.termLimit - 1).ok, true);
  assert.equal(nomination('member', 12, RULES.termLimit).ok, false);
});

test('one approval ballot can decide the seat, require a runoff or leave out an ineligible nominee', () => {
  assert.equal(sampleElection(true, ['Cedar']).winner, 'Cedar');
  assert.equal(sampleElection(true, ['Kestrel']).winner, 'Kestrel');
  const removed = sampleElection(false, ['Cedar', 'Kestrel']);
  assert.deepEqual(removed.approvals, { Kestrel: 3, Brook: 1 });
  assert.equal(removed.winner, 'Kestrel');
  for (const choices of [[], ['Cedar', 'Kestrel'], ['Brook']]) {
    const { winner, runoff } = sampleElection(true, choices);
    assert.equal(winner, null);
    assert.equal(runoff.length, 2);
    const clear = sampleRunoff(runoff, runoff[0]);
    assert.deepEqual(clear, { tied: false, winner: runoff[0] });
    const draw = sampleRunoff(runoff, runoff[1]);
    assert.ok(draw.tied && runoff.includes(draw.winner));
    assert.deepEqual(sampleRunoff(runoff, runoff[1]), draw);
    assert.throws(() => sampleRunoff(runoff, 'unknown'));
  }
});

test('attendance, recusal and proposer consent constrain the public sample opinion', () => {
  assert.match(opinionNote('absent', 'for', false), /no opinion/);
  assert.match(opinionNote('interest', 'amend', true), /leave this discussion/);
  assert.match(opinionNote('present', 'against', false), /Against/);
  assert.match(opinionNote('present', 'amend', false), /original question/);
  assert.match(opinionNote('present', 'amend', true), /Amendment agreed/);
});

test('Charter guide covers each part in order, finds each field and links to the original edition', () => {
  const headings = [...read('docs/CHARTER.md').matchAll(/^## Part (.*)$/gm)].map(m => m[1]);
  assert.deepEqual(charterTopics('').map(([heading]) => heading), headings);
  for (const seat of SEATS) {
    assert.ok(charterTopics(seat.name).some(([title]) => title === 'III. The Senate'));
  }
  assert.ok(charterTopics('DUKAT').some(([title]) => title.startsWith('IX.')));
  assert.deepEqual(charterTopics('unlisted term'), []);
  const module = read('public/council.js');
  const { editions } = JSON.parse(read('public/dao/editions.json'));
  assert.ok(module.includes('dao/' + editions.at(-1).file));
  assert.ok(module.includes('dao/the-dao-book.pdf') && module.includes('books.html?slow=1#dao'));
  assert.doesNotMatch(module, /fetch\(|localStorage|sessionStorage|document\.cookie|innerHTML|\.\/api\.js|\.\/store\.js/);
});

test('amendment rehearsal checks turnout, two-thirds, elapsed time and protected promises', () => {
  assert.match(amendmentResult(0, 0, 30, true), /Part I protects/);
  assert.match(amendmentResult(0, 0, 29, false), /at least 30 days/);
  assert.match(amendmentResult(1, 0, 30, false), /First vote:.*needed 14/);
  assert.match(amendmentResult(0, 2, 30, false), /Second vote:.*Quorum/);
  assert.match(amendmentResult(0, 0, 30, false), /Both votes pass.*14 days/);
});

test('the founding timetable has no incumbent before the draft opening and transfers power on the UTC anniversary', () => {
  const calendar = electionCalendar(handoverAt(FOUNDING_START));
  assert.equal(handoverStatus(FOUNDING_START - 1).role, null);
  assert.equal(handoverStatus(FOUNDING_START).role.stewardsSenate, true);
  assert.equal(handoverStatus(calendar.nominationsOpen).phase, 'Nominations');
  assert.equal(handoverStatus(calendar.votingOpen).phase, 'Assembly election');
  assert.equal(handoverStatus(calendar.votingClose).phase, 'Runoff if needed');
  assert.equal(handoverStatus(calendar.runoffClose).phase, 'Handover preparations');
  assert.equal(handoverStatus(calendar.seated - 1).role.holdsAdminKey, true);
  assert.equal(calendar.seated, Date.UTC(2030, 3, 25));
  assert.equal(handoverStatus(calendar.seated).role.holdsAdminKey, false);
  assert.equal(handoverStatus(calendar.seated).role.honoraryChair, true);
  assert.equal(handoverStatus(calendar.seated).role.veto, false);
});
