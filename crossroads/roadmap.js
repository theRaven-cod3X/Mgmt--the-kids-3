// Pip's journey: the project's roadmap in twelve stages, named after the twelve animals of the zodiac.
// The animals name the stages and tell their story. The dates come from what each stage depends on and what can
// really be delivered. Four dates were set by the Founder: Alpha 0.1 on Christmas Day 2026, the official Alpha after
// the Lunar New Year of 2027, the founding term from 25 April 2027, and the handover on 25 April 2030, in the Year of
// the Metal Dog. The whole cycle, stage 01 to stage 12, ends by the handover.
//
// docs/roadmap/ROADMAP.md and docs/roadmap/ZODIAC_PRESETS.md are written from this file (node scripts/roadmap.mjs),
// and malign.io/roadmap.html draws it. Change the roadmap here, nowhere else.
//
// Stage IDs 01 to 12 never change. The animal a stage shows can follow another tradition (Vietnamese, Japanese) or be
// changed one stage at a time. A label never moves a date, an owner, a dependency or progress.
//
// The Greek letters of the road ahead stay (Alpha, Beta, Gamma, Omega), and the versions run inside them:
// A0, the preparation → Alpha 0.1 to 0.3 → Beta 0.4 to 0.6 → Gamma 0.7 to 0.9 → Omega 1.0.
//
// Nothing here is sent anywhere or kept. Every function is pure.

import { CHRISTMAS } from './season.js';

/** @typedef {'verified' | 'in progress' | 'blocked' | 'proposed'} Status */
/** @typedef {'A0' | 'Alpha' | 'Beta' | 'Gamma' | 'Omega'} Phase */
/**
 * @typedef {object} Stage
 * @property {string} id permanent: '01' to '12'
 * @property {string} role what the stage is for in any project
 * @property {Phase} phase
 * @property {string[]} versions the releases made in this stage
 * @property {{ name: string, line: string, wiki: string }} myth the Greek story that walks beside the animal
 * @property {string} symbol one sentence on why this animal and this story fit the stage
 * @property {string} goal
 * @property {string} deliverable
 * @property {string} owner
 * @property {boolean} ownerProvisional true until the Founder confirms who owns it
 * @property {string[]} dependsOn stage IDs that must be done first
 * @property {string[]} needs outside things the stage waits for
 * @property {{ from: string, to: string, text: string, provisional: boolean }} window first and last day, YYYY-MM-DD
 * @property {string} doneWhen the test for done
 * @property {Status} status
 * @property {string[]} evidence files in the repository that show where it stands
 * @property {{ what: string, to: string, owner: string }[]} carried open work handed on to a later stage, never marked done
 */

// Quick links that explain the symbols. English Wikipedia only, opened in the same tab, with no tracking. The
// articles are CC BY-SA: the roadmap links to them and copies none of their text.
const WIKI_BASE = 'https://en.wikipedia.org/wiki/';
const wiki = (/** @type {string} */ page) => WIKI_BASE + page;
export const WIKI = Object.freeze({
  base: WIKI_BASE,
  chineseZodiac: wiki('Chinese_zodiac'),
  vietnameseZodiac: wiki('Vietnamese_zodiac'),
  japaneseZodiac: wiki('Chinese_zodiac'), // the Japanese zodiac is described on the same page
  lunarNewYear: wiki('Lunar_New_Year'),
  sexagenaryCycle: wiki('Sexagenary_cycle'),
  greekAlphabet: wiki('Greek_alphabet'),
  gameOfLife: wiki('Conway%27s_Game_of_Life'),
});

/** @type {Stage[]} */
const RAW = [
  {
    id: '01', role: 'Identify the opportunity and define the problem.', phase: 'A0', versions: ['A0'],
    myth: { name: 'The riddle of the Sphinx', line: 'Name the problem before you try to solve it.', wiki: wiki('Sphinx') },
    symbol: 'The Rat comes first in the zodiac by being quick and clever, and the Sphinx stops travellers with a riddle: the first stage is about seeing the problem clearly before anyone builds.',
    goal: 'Say in one sentence what the game is: draw two patterns, prophesy whether life goes on, and let Conway’s rules decide.',
    deliverable: 'The idea, written for players (README.md) and in full (docs/MANUAL.md).',
    owner: 'The Founder', ownerProvisional: false, dependsOn: [], needs: [],
    window: { from: '2026-12-12', to: '2026-12-12', text: '12 December 2026', provisional: false },
    doneWhen: 'A stranger can read the first screen of the README and say what the game is.',
    status: 'verified', evidence: ['README.md', 'docs/MANUAL.md', 'ai/HANDOVER.md'], carried: [],
  },
  {
    id: '02', role: 'Build the foundation and set up ownership.', phase: 'A0', versions: ['A0'],
    myth: { name: 'Jason yokes the bronze bulls', line: 'Plough the field first, and agree who holds the yoke.', wiki: wiki('Jason') },
    symbol: 'The Ox, and the water buffalo in Vietnam, stand for strength and patience, and Jason had to yoke the bulls and plough the field before anything else: a foundation is ploughed, not wished for.',
    goal: 'A foundation that needs nobody’s permission: no dependencies, one server, open code, and written rules for who decides what.',
    deliverable: 'The server and its storage, the setup of one VPS for five domains, GOVERNANCE.md, LICENSING.md and the Charter.',
    owner: 'The Founder', ownerProvisional: false, dependsOn: ['01'], needs: [],
    window: { from: '2026-12-12', to: '2026-12-14', text: '12 to 14 December 2026', provisional: false },
    doneWhen: 'The whole game runs from a fresh copy of the code with one command, and every role (player, member, senator, Founder) is written down.',
    status: 'verified', evidence: ['package.json', 'server/server.js', 'deploy/vps-setup.sh', 'GOVERNANCE.md', 'LICENSING.md', 'docs/CHARTER.md'],
    carried: [{ what: 'Create the privacy@gameoflife.digital mailbox and read it: the privacy notice already names R.P.T.P and that address.', to: '07', owner: 'The Founder' }],
  },
  {
    id: '03', role: 'Test the riskiest assumption.', phase: 'A0', versions: ['A0'],
    myth: { name: 'Heracles and the Nemean lion', line: 'Face the hardest test first.', wiki: wiki('Nemean_lion') },
    symbol: 'The Tiger stands for courage, and the Nemean lion was the first and hardest of the labours of Heracles: face the scariest promise first.',
    goal: 'Prove the riskiest promise: every game is decided fairly, by the server, and anyone can check it afterwards.',
    deliverable: 'Games decided on the server, a fingerprint for each one, a daily Merkle ledger, and tests that try to cheat.',
    owner: 'The coding agent', ownerProvisional: false, dependsOn: ['02'], needs: [],
    window: { from: '2026-12-13', to: '2026-12-14', text: '13 to 14 December 2026', provisional: false },
    doneWhen: 'A game cannot be won by sending a made-up result, and the tests show it.',
    status: 'verified', evidence: ['server/server.js', 'server/dao.js', 'test/server.test.js', 'test/release.test.js'], carried: [],
  },
  {
    id: '04', role: 'Listen to users and remove friction.', phase: 'A0', versions: ['A0'],
    myth: { name: 'Ariadne’s thread', line: 'Make the way through easy to follow.', wiki: wiki('Ariadne') },
    symbol: 'The Rabbit, and the cat in Vietnam, are light on their feet and gentle, and Ariadne’s thread led Theseus out of the maze: make the way in easy for everyone.',
    goal: 'Make the way into a game easy: questions with pictures, four squares for a PIN, and every button explaining itself.',
    deliverable: 'The redesigned way in, the handbook of every button, a path for the keyboard alone, and calm mode.',
    owner: 'The coding agent', ownerProvisional: false, dependsOn: ['03'], needs: [],
    window: { from: '2026-12-13', to: '2026-12-14', text: '13 to 14 December 2026', provisional: false },
    doneWhen: 'Every request the Founder made about the way in is done and written down in the conversation log.',
    status: 'verified', evidence: ['ai/HANDOVER.md', 'public/handbook.js', 'docs/HANDBOOK.md'],
    carried: [{ what: 'Hear real players, not only the Founder: their first words after a game.', to: '07', owner: 'The Founder and the coding agent' }],
  },
  {
    id: '05', role: 'Build the first convincing version.', phase: 'A0', versions: ['A0'],
    myth: { name: 'Cadmus sows the dragon’s teeth', line: 'From what was sown, the first version stands up.', wiki: wiki('Cadmus') },
    symbol: 'The Dragon stands for power and for making things happen, and from the dragon’s teeth that Cadmus sowed, warriors stood up: the first real version grows from what was planted.',
    goal: 'A whole game worth showing: play against Beep, grow worlds, the gallery, Pip the Bot, and the small sites around it.',
    deliverable: 'The game for gameoflife.digital, the crossroads for malign.io, Pip’s garden, workshop and shop, the codes and the books’ page.',
    owner: 'The coding agent', ownerProvisional: false, dependsOn: ['04'], needs: [],
    window: { from: '2026-12-12', to: '2026-12-14', text: '12 to 14 December 2026', provisional: false },
    doneWhen: 'A whole game can be played on a phone, from the first screen to the shared result, with no help.',
    status: 'verified', evidence: ['public/app.js', 'crossroads/index.html', 'playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'public/books.html'], carried: [],
  },
  {
    id: '06', role: 'Review what is not working and simplify.', phase: 'A0', versions: ['A0'],
    myth: { name: 'The staff of Asclepius', line: 'Heal what hurts, and shed the skin that no longer fits.', wiki: wiki('Rod_of_Asclepius') },
    symbol: 'The Snake sheds its old skin, and the snake on the staff of Asclepius still stands for healing: review, mend, and drop what no longer fits.',
    goal: 'Get ready for strangers: an outside review of the server with every finding fixed and tested, strict types, and adults only.',
    deliverable: 'The security review and its fixes, strict TypeScript over all the code, the release hardening, and the feature freeze.',
    owner: 'The coding agent', ownerProvisional: false, dependsOn: ['05'], needs: [],
    window: { from: '2026-12-14', to: '2026-12-22', text: '14 to 22 December 2026; the feature freeze on 22 December', provisional: true },
    doneWhen: 'No security item marked “before launch” is open, the type check shows 0 errors, and every test passes.',
    status: 'in progress', evidence: ['ai/SECURITY.md', 'test/release.test.js', 'tsconfig.json'],
    carried: [{ what: 'Move the signed-books ledger to a folder only root can write, and add it to the backups (security item 12). Needed before the first signed book, not before the launch.', to: '08', owner: 'The coding agent' }],
  },
  {
    id: '07', role: 'Run a pilot and gather feedback.', phase: 'Alpha', versions: ['0.1', '0.2'],
    myth: { name: 'The first flight of Pegasus', line: 'Take off for real, and learn from the wind.', wiki: wiki('Pegasus') },
    symbol: 'The Horse loves to run free, and Pegasus was the horse with wings: the first real flight, with real riders on board.',
    goal: 'Go live on Christmas Day: the five sites open to everyone, and the first real players heard.',
    deliverable: 'Alpha 0.1 live on 25 December 2026. Alpha 0.2 in January 2027, with what the first players asked for.',
    owner: 'The Founder (domains, server, keys) and the coding agents (fixes)', ownerProvisional: false, dependsOn: ['06'],
    needs: ['the sign-in, bot-check and Pip the Bot keys on the server', 'the privacy@gameoflife.digital mailbox that the privacy notice names', 'GitHub Discussions with an Ideas category'],
    window: { from: '2026-12-25', to: '2027-02-05', text: 'Alpha 0.1 on 25 December 2026; Alpha 0.2 in January 2027 (proposed); to the end of the Year of the Fire Horse, 5 February 2027', provisional: false },
    doneWhen: 'The five domains open over HTTPS, a game is played and shared from a phone on mobile data, and the first players’ feedback is written down and answered in 0.2.',
    status: 'blocked', evidence: ['deploy/HOSTINGER.md', 'ai/HANDOVER.md'], carried: [],
  },
  {
    id: '08', role: 'Refine the work with contributors.', phase: 'Alpha', versions: ['0.3'],
    myth: { name: 'Amalthea’s horn of plenty', line: 'Many hands, and more than enough for everyone.', wiki: wiki('Amalthea') },
    symbol: 'The Goat is gentle and at home in a herd, and Amalthea was the goat who fed the young Zeus, whose horn became the horn of plenty: share the work, and there is enough for everyone.',
    goal: 'The official Alpha: the first step onto the main Cosmos chain, and the first contributors.',
    deliverable: 'Alpha 0.3, after the Lunar New Year: each day’s fingerprint written on the Cosmos Hub, and nothing more. The Founder decided this on 15 December 2026: the official Alpha includes the day fingerprints only, and creates nothing of value. Contributors are invited to translate, vote in polls and bring ideas.',
    owner: 'The Founder and the coding agents', ownerProvisional: false, dependsOn: ['07'],
    needs: ['a little ATOM in the operator’s wallet to pay the fees', 'a written check that writing fingerprints creates nothing of value'],
    window: { from: '2027-02-06', to: '2027-04-24', text: 'From the Lunar New Year on 6 February 2027, the start of the Year of the Fire Goat, to 24 April 2027', provisional: true },
    doneWhen: 'Seven days in a row are written on the main chain and anyone can check them against the ledger, and the first outside contribution is merged.',
    status: 'proposed', evidence: ['server/chain.js', 'docs/CHAIN.md'], carried: [],
  },
  {
    id: '09', role: 'Experiment and solve the remaining problems.', phase: 'Beta', versions: ['0.4', '0.5', '0.6'],
    myth: { name: 'The workshop of Daedalus', line: 'Invent, test the wings, and keep away from the sun.', wiki: wiki('Daedalus') },
    symbol: 'The Monkey is curious and full of tricks, and Daedalus built the labyrinth and the wings: invent freely, but test the wings before anyone flies near the sun.',
    goal: 'The Beta: everything the Charter describes, tried on a testnet with pretend coins for at least three months.',
    deliverable: '0.4: the DAO’s members and votes, and the founding term begins on 25 April 2027. 0.5: worlds as growing NFTs, and juries for their facts. 0.6: the dukát and four validators on the project’s own test chain.',
    owner: 'The Founder and the coding agents', ownerProvisional: false, dependsOn: ['08'],
    needs: ['four members willing to run validators on separate machines', 'public randomness for drawing lots that no validator can steer'],
    window: { from: '2027-04-25', to: '2028-12-31', text: 'From 25 April 2027, when the founding term begins, to the end of 2028: at least three months, and the time the community needs to grow', provisional: true },
    doneWhen: 'Three months on the testnet with no lost vote, no wrong count and no unfixed security finding.',
    status: 'proposed', evidence: ['docs/CHARTER.md', 'docs/CHAIN.md', 'public/governance.js', 'public/consensus.js', 'public/economy.js'], carried: [],
  },
  {
    id: '10', role: 'Prepare the documentation and the release.', phase: 'Gamma', versions: ['0.7', '0.8'],
    myth: { name: 'Eos opens the gates of dawn', line: 'Announce the day only when it is ready.', wiki: wiki('Eos') },
    symbol: 'The Rooster crows at sunrise, and Eos is the goddess of the dawn: announce the day only when it has really come.',
    goal: 'The Gamma: careful testing in public, with the papers the law asks for.',
    deliverable: '0.7: the new epoch’s genesis rehearsed in public; the new epoch carries the founding term over and does not restart it. 0.8: legal advice and, before anything has value, the white paper that MiCA asks for; an outside audit of the contracts; the manuals in every language.',
    owner: 'The Founder and the coding agents', ownerProvisional: false, dependsOn: ['09'], needs: ['legal advice on MiCA', 'an outside audit'],
    window: { from: '2029-01-01', to: '2029-12-25', text: 'From January 2029 to 25 December 2029', provisional: true },
    doneWhen: 'A lawyer has signed off, the audit has nothing open, and every page exists in all 35 languages.',
    status: 'proposed', evidence: ['docs/CHAIN.md', 'ai/RULES.md'], carried: [],
  },
  {
    id: '11', role: 'Check trust, safety and readiness.', phase: 'Gamma', versions: ['0.9'],
    myth: { name: 'Argos waits for Odysseus', line: 'Loyalty is a promise kept for a long time.', wiki: wiki('Argos_(dog)') },
    symbol: 'The Dog stands for loyalty, and Argos waited twenty years for Odysseus and knew him at once: trust is a promise kept for a long time, then checked.',
    goal: 'The formal readiness check: every promise of the Charter tested in public, and the first Senate elected.',
    deliverable: 'A public report on each promise in Part I of the Charter, an independent safety review, and the first Senate election in the founding term’s last 120 days, voted by the Assembly.',
    owner: 'The Founder and the coding agents', ownerProvisional: false, dependsOn: ['10'], needs: ['enough members to stand for the Senate’s seats'],
    window: { from: '2029-12-26', to: '2030-04-24', text: 'The founding term’s last 120 days, 26 December 2029 to 24 April 2030: nominations open on 26 December 2029, and the vote and any runoffs end by 24 March 2030', provisional: false },
    doneWhen: 'Every promise in Part I has a public check that passes, and each of the 27 seats has had its election (a seat nobody stands for stays empty, as the Charter says).',
    status: 'proposed', evidence: ['docs/CHARTER.md', 'public/governance.js'], carried: [],
  },
  {
    id: '12', role: 'Close the cycle, thank the contributors, and give the next cycle a starting point.', phase: 'Omega', versions: ['1.0'],
    myth: { name: 'The Calydonian hunt', line: 'All the heroes together, and the honour shared.', wiki: wiki('Calydonian_boar') },
    symbol: 'The Pig, and the wild boar in Japan, close the twelve and stand for plenty and generosity, and the hunt for the Calydonian boar brought heroes from all over Greece together: close the cycle together, and share the honour.',
    goal: 'The Omega: the founding term ends, the control seat passes to the DAO, and everyone who helped is thanked.',
    deliverable: 'The admin key handed to the DAO’s own contract, the elected Senate seated, honours for contributors, and the next cycle’s stage 01 written down with an owner. The final goal it hands on: Pip’s own voice. Pip the chatbot speaks through ChatGPT for now; the next cycle trains an open model of his own on the DAO’s hosting nodes, if the Assembly decides so.',
    owner: 'The Founder, then the Senate', ownerProvisional: false, dependsOn: ['11'], needs: [],
    window: { from: '2030-04-25', to: '2030-04-25', text: '25 April 2030, the end of the founding term, in the Year of the Metal Dog', provisional: false },
    doneWhen: 'The Founder holds no key that governs anything, every open item is carried into the next cycle with an owner and a next step, and the next cycle has its stage 01.',
    status: 'proposed', evidence: ['docs/CHARTER.md', 'public/governance.js'],
    carried: [{ what: 'Pip’s own voice: an open language model of his own, trained on the DAO’s hosting nodes, decided by the Assembly. The final goal of Pip the chatbot.', to: '01', owner: 'The Founder, then the Senate' }],
  },
];

/** @param {Stage} s @returns {Readonly<Stage>} */
const freeze = (s) => Object.freeze({ ...s, myth: Object.freeze({ ...s.myth }), window: Object.freeze({ ...s.window }),
  versions: [...s.versions], dependsOn: [...s.dependsOn], needs: [...s.needs], evidence: [...s.evidence],
  carried: s.carried.map((c) => Object.freeze({ ...c })) });
/** The stages as they were written, before Alpha 0.1. The documents and the pages made ahead of time use these. */
export const STAGES = Object.freeze(RAW.map(freeze));

// On Christmas Day, the date the Founder set for Alpha 0.1, stage 06 closes and stage 07 begins. Nothing else moves by itself.
/** @type {Readonly<Record<string, Status>>} */
const ON_CHRISTMAS = Object.freeze({ '06': 'verified', '07': 'in progress' });
const ALPHA = Object.freeze(STAGES.map((s) => (ON_CHRISTMAS[s.id] ? Object.freeze({ ...s, status: ON_CHRISTMAS[s.id] }) : s)));
/** The stages on a day; without one, as they were written. @param {string} [day] YYYY-MM-DD */
export const stagesOn = (day = '') => (day < CHRISTMAS ? STAGES : ALPHA);

/** What each status means, the same in the documents and on the page. @type {Readonly<Record<Status, string>>} */
export const STATUS_MEANS = Object.freeze({
  verified: 'Done, and the files named as evidence show it.',
  'in progress': 'Being worked on now.',
  blocked: 'Ready to start, but waiting for something outside the code.',
  proposed: 'Planned. Its owner, dates or scope may still change.',
});

/** @typedef {{ version: string, phase: Phase, stages: string[], name: string, when: string, provisional: boolean }} Version */
/** Every release, in order. @type {Version[]} */
const RELEASES = [
  { version: 'A0', phase: 'A0', stages: ['01', '02', '03', '04', '05', '06'], name: 'The preparation: stages 01 to 06', when: '12 to 22 December 2026', provisional: false },
  { version: '0.1', phase: 'Alpha', stages: ['07'], name: 'Alpha 0.1: the five sites go live', when: '25 December 2026', provisional: false },
  { version: '0.2', phase: 'Alpha', stages: ['07'], name: 'Alpha 0.2: what the first players asked for', when: 'January 2027', provisional: true },
  { version: '0.3', phase: 'Alpha', stages: ['08'], name: 'Alpha 0.3, the official Alpha: day fingerprints on the main Cosmos chain', when: 'From 6 February 2027, after the Lunar New Year', provisional: true },
  { version: '0.4', phase: 'Beta', stages: ['09'], name: 'Beta 0.4: the DAO’s members and votes on a testnet', when: 'From 25 April 2027, when the founding term begins', provisional: true },
  { version: '0.5', phase: 'Beta', stages: ['09'], name: 'Beta 0.5: worlds as growing NFTs, and juries', when: 'After 0.4, in 2027 or 2028', provisional: true },
  { version: '0.6', phase: 'Beta', stages: ['09'], name: 'Beta 0.6: the dukát and four validators', when: 'In 2028; the Beta ends by 31 December 2028', provisional: true },
  { version: '0.7', phase: 'Gamma', stages: ['10'], name: 'Gamma 0.7: the new epoch rehearsed in public', when: 'From January 2029', provisional: true },
  { version: '0.8', phase: 'Gamma', stages: ['10'], name: 'Gamma 0.8: legal advice, an audit, every language', when: 'By 25 December 2029', provisional: true },
  { version: '0.9', phase: 'Gamma', stages: ['11'], name: 'Gamma 0.9: the readiness check and the first Senate election', when: '26 December 2029 to 24 April 2030, the founding term’s last 120 days', provisional: false },
  { version: '1.0', phase: 'Omega', stages: ['12'], name: 'Omega 1.0: the handover', when: '25 April 2030, in the Year of the Metal Dog', provisional: false },
];
export const VERSIONS = Object.freeze(RELEASES.map((v) => Object.freeze({ ...v, stages: Object.freeze([...v.stages]) })));

// The founding term, as the Founder set it on 15 December 2026: three years, as the Charter's entrenched term asks.
// It begins on the testnet during the Beta and carries over to the new epoch; it is not restarted there.
export const FOUNDING_TERM = Object.freeze({ from: '2027-04-25', to: '2030-04-25' });

// Pip's birthday, the day he is born on Earth. The part for kids on malign.io/roadmap.html says it too.
export const PIP_BORN = '2027-01-01';

// Where the project stands, from the evidence above, before Alpha 0.1.
export const NOW = Object.freeze({
  stage: '06',
  said: 'The preparation, A0. Stage 06 is finishing: the review is done, and the five sites are open early, as a beta. Alpha 0.1 opens stage 07 on Christmas Day. The founding term begins on 25 April 2027, and the whole journey ends with the handover on 25 April 2030.',
});

const NOW_ALPHA = Object.freeze({
  stage: '07',
  said: 'The Alpha has begun. Alpha 0.1 opened stage 07 on Christmas Day. The founding term begins on 25 April 2027, and the whole journey ends with the handover on 25 April 2030.',
});
/** Where the project stands on a day; without one, as it was written. @param {string} [day] YYYY-MM-DD */
export const nowOn = (day = '') => (day < CHRISTMAS ? NOW : NOW_ALPHA);

/** @typedef {{ who: string, what: string, by: string, provisional: boolean }} Action */
/** @type {Action[]} */
const ACTIONS = [
  { who: 'The Founder, with the coding agent', what: 'Run the one setup command on the VPS, put the sign-in, bot-check and Pip the Bot keys in /etc/game/game.env, and walk the release checklist on two real phones.', by: '2026-12-23', provisional: true },
  { who: 'The Founder', what: 'Put the book PDFs on the server after the new release, so that every book link opens.', by: '2026-12-24', provisional: true },
  { who: 'The Founder', what: 'Create the privacy@gameoflife.digital mailbox that the privacy notice names, and turn on GitHub Discussions with an Ideas category (Settings, General, Features, Discussions): Pip’s shop and the pilot’s feedback both point there.', by: '2026-12-24', provisional: true },
];
export const NEXT_ACTIONS = Object.freeze(ACTIONS.map((a) => Object.freeze(a)));

/** @typedef {{ what: string, blocks: string, owner: string }} Blocker */
/** @type {Blocker[]} */
const BLOCKING = [
  { what: 'The privacy notice names R.P.T.P and privacy@gameoflife.digital, as the GDPR asks (Article 13), but the mailbox does not exist yet. The owner must create it before launch.', blocks: '07', owner: 'The Founder' },
  { what: 'GitHub Discussions is off, so the ideas corner that Pip’s shop sends grown-ups to does not exist yet. The owner must switch it on (Settings, General, Features, Discussions); the coding session could not.', blocks: '07', owner: 'The Founder' },
];
export const BLOCKERS = Object.freeze(BLOCKING.map((b) => Object.freeze(b)));

/**
 * Decisions only the Founder can make and has not made yet. On 15 December 2026 he settled the last four: the
 * founding term runs from 25 April 2027 to 25 April 2030, the official Alpha writes the day fingerprints only, the
 * Founder and the coding agents own stages 07 to 11, and every stage ends by the handover in the Year of the Metal
 * Dog. A missing mailbox or key is a blocker, not a decision: see BLOCKERS.
 * @type {readonly string[]}
 */
export const DECISIONS = Object.freeze([]);

/** What the page and the documents say when no decision is open. */
export const NO_DECISIONS = 'No open decisions. The Founder settled the last four on 15 December 2026: the dates of the founding term and the handover, what the official Alpha includes, who owns the stages, and that every stage ends by the handover.';

// ---------- the calendar, for reference ----------
// Cultural reference points, not deadlines or predictions. The year changes at the Lunar New Year, not on 1 January.
// An animal comes back every 12 years; the same animal with the same element every 60.
// Sources: the Hong Kong Observatory's Gregorian-Lunar calendar conversion tables; The Met, “Celebrating the Year of the Dog”.
/** @typedef {{ sign: string, from: string, to: string | null, note: string }} Year */
/** @type {Year[]} */
const YEARS = [
  { sign: 'Fire Horse', from: '2026-02-17', to: '2027-02-05', note: 'Alpha 0.1 goes live in its last weeks, and opens stage 07, the Horse.' },
  { sign: 'Fire Goat', from: '2027-02-06', to: null, note: 'The official Alpha opens stage 08, the Goat: the stage of working with others. The founding term begins in this year, on 25 April 2027.' },
  { sign: 'Metal Dog', from: '2030-02-03', to: '2031-01-22', note: 'The handover is planned in this year, on 25 April 2030: the founding term ends, and so does the whole journey, stage 01 to stage 12.' },
  { sign: 'Metal Pig', from: '2031-01-23', to: null, note: 'The last of the twelve animals: the twelve-year round that began with the Metal Rat in 2020 closes with it.' },
  { sign: 'Fire Dog', from: '2066', to: null, note: 'The same animal and the same element come back only every 60 years.' },
];
export const CALENDAR = Object.freeze(YEARS.map((c) => Object.freeze(c)));

// ---------- labels: the animal a stage shows ----------
/** @typedef {'chinese' | 'vietnamese' | 'japanese'} Tradition */
/** @typedef {{ key: string, name: string, emoji: string, tradition: Tradition, wiki: string, note?: string }} Label */
/** @type {Readonly<Record<Tradition, string>>} */
export const TRADITIONS = Object.freeze({ chinese: 'Chinese', vietnamese: 'Vietnamese', japanese: 'Japanese' });
/** Where each tradition is explained. @type {Readonly<Record<Tradition, string>>} */
export const TRADITION_WIKI = Object.freeze({ chinese: WIKI.chineseZodiac, vietnamese: WIKI.vietnameseZodiac, japanese: WIKI.japaneseZodiac });

// Every label a stage may show; the first is the Chinese default. Only documented equivalents are offered:
// the water buffalo and the cat of the Vietnamese zodiac (V&A, “The lunar zodiac”), the wild boar of the Japanese
// zodiac (Kyoto National Museum, “Boars Galore”). Stage 08’s Chinese sign is translated Goat, Sheep or Ram.
/** @type {Record<string, Label[]>} */
const ALL_LABELS = {
  '01': [{ key: 'rat', name: 'Rat', emoji: '🐀', tradition: 'chinese', wiki: wiki('Rat_(zodiac)') }],
  '02': [{ key: 'ox', name: 'Ox', emoji: '🐂', tradition: 'chinese', wiki: wiki('Ox_(zodiac)') }, { key: 'water-buffalo', name: 'Water Buffalo', emoji: '🐃', tradition: 'vietnamese', wiki: wiki('Water_buffalo') }],
  '03': [{ key: 'tiger', name: 'Tiger', emoji: '🐅', tradition: 'chinese', wiki: wiki('Tiger_(zodiac)') }],
  '04': [{ key: 'rabbit', name: 'Rabbit', emoji: '🐇', tradition: 'chinese', wiki: wiki('Rabbit_(zodiac)') }, { key: 'cat', name: 'Cat', emoji: '🐈', tradition: 'vietnamese', wiki: wiki('Cat') }],
  '05': [{ key: 'dragon', name: 'Dragon', emoji: '🐉', tradition: 'chinese', wiki: wiki('Dragon_(zodiac)') }],
  '06': [{ key: 'snake', name: 'Snake', emoji: '🐍', tradition: 'chinese', wiki: wiki('Snake_(zodiac)') }],
  '07': [{ key: 'horse', name: 'Horse', emoji: '🐎', tradition: 'chinese', wiki: wiki('Horse_(zodiac)') }],
  '08': [{ key: 'goat', name: 'Goat', emoji: '🐐', tradition: 'chinese', wiki: wiki('Goat_(zodiac)') },
    { key: 'sheep', name: 'Sheep', emoji: '🐑', tradition: 'chinese', wiki: wiki('Sheep'), note: 'the same Chinese sign, translated Sheep' },
    { key: 'ram', name: 'Ram', emoji: '🐏', tradition: 'chinese', wiki: wiki('Sheep'), note: 'the same Chinese sign, translated Ram' }],
  '09': [{ key: 'monkey', name: 'Monkey', emoji: '🐒', tradition: 'chinese', wiki: wiki('Monkey_(zodiac)') }],
  '10': [{ key: 'rooster', name: 'Rooster', emoji: '🐓', tradition: 'chinese', wiki: wiki('Rooster_(zodiac)') }],
  '11': [{ key: 'dog', name: 'Dog', emoji: '🐕', tradition: 'chinese', wiki: wiki('Dog_(zodiac)') }],
  '12': [{ key: 'pig', name: 'Pig', emoji: '🐖', tradition: 'chinese', wiki: wiki('Pig_(zodiac)') }, { key: 'wild-boar', name: 'Wild Boar', emoji: '🐗', tradition: 'japanese', wiki: wiki('Wild_boar') }],
};
export const LABELS = Object.freeze(Object.fromEntries(Object.entries(ALL_LABELS).map(([id, list]) => [id, Object.freeze(list.map((l) => Object.freeze(l)))])));

// The named presets: which label each stage shows. A stage a preset leaves out shows its Chinese label.
/** @type {Readonly<Record<Tradition, Readonly<Record<string, string>>>>} */
export const PRESETS = Object.freeze({
  chinese: Object.freeze({}),
  vietnamese: Object.freeze({ '02': 'water-buffalo', '04': 'cat' }),
  japanese: Object.freeze({ '12': 'wild-boar' }),
});

/** @typedef {{ preset?: Tradition, overrides?: Readonly<Record<string, string>> }} Choice */

/**
 * The label every stage shows: a preset, then changes to single stages on top. Look labels up by stage ID; to list
 * them in order, go through STAGES (an object puts the keys 10, 11 and 12 before 01).
 * @param {Choice} [choice] @returns {Record<string, Readonly<Label>>}
 */
export function labelsFor({ preset = 'chinese', overrides = {} } = {}) {
  if (!Object.hasOwn(PRESETS, preset)) throw new Error(`There is no preset called “${preset}”. There are: ${Object.keys(PRESETS).join(', ')}.`);
  for (const id of Object.keys(overrides)) if (!Object.hasOwn(LABELS, id)) throw new Error(`There is no stage ${id}. The stages are 01 to 12.`);
  /** @type {Record<string, Readonly<Label>>} */
  const out = {};
  for (const stage of STAGES) {
    const wanted = overrides[stage.id] ?? PRESETS[preset][stage.id] ?? LABELS[stage.id][0].key;
    const label = LABELS[stage.id].find((l) => l.key === wanted);
    if (!label) throw new Error(`Stage ${stage.id} can show ${LABELS[stage.id].map((l) => l.name).join(' or ')}, not “${wanted}”.`);
    out[stage.id] = label;
  }
  return out;
}

/**
 * The name of a set of labels: the preset it matches, or Custom.
 * @param {Choice} [choice]
 */
export function versionName(choice = {}) {
  const chosen = labelsFor(choice);
  const match = /** @type {Tradition[]} */ (Object.keys(PRESETS)).find((p) => {
    const labels = labelsFor({ preset: p });
    return STAGES.every((s) => labels[s.id].key === chosen[s.id].key);
  });
  return match ? TRADITIONS[match] : 'Custom';
}

/**
 * Where each changed label comes from: the stages whose label is not the Chinese default, with their tradition.
 * A Custom set lists these, so a mixed set always says what it mixed.
 * @param {Choice} [choice] @returns {{ id: string, label: string, tradition: string }[]}
 */
export function changedLabels(choice = {}) {
  const chosen = labelsFor(choice);
  return STAGES.filter((s) => chosen[s.id].key !== LABELS[s.id][0].key)
    .map((s) => ({ id: s.id, label: chosen[s.id].name, tradition: TRADITIONS[chosen[s.id].tradition] }));
}

/**
 * The stages with their labels. Everything but the label is the stage itself, the very same object: a label never
 * moves a date, an owner, a dependency or progress.
 * @param {Choice} [choice] @param {string} [day] YYYY-MM-DD
 */
export function labelled(choice = {}, day) {
  const labels = labelsFor(choice);
  return stagesOn(day).map((stage) => ({ stage, label: labels[stage.id] }));
}

/** The stage that closes a cycle is always the twelfth, whatever its label. @param {{ id: string }} stage */
export const closesCycle = (stage) => stage.id === '12';

/** How far Pip has come: stages verified, and the station he is at (1 to 12). @param {string} [day] YYYY-MM-DD */
export function progress(day) {
  const done = stagesOn(day).filter((s) => s.status === 'verified').length;
  return { done, total: STAGES.length, at: STAGES.findIndex((s) => s.id === nowOn(day).stage) + 1, landed: done === STAGES.length };
}

/** A date as words, in English: 2026-12-25 → 25 December 2026. @param {string} iso */
export function dateWords(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return d ? `${d} ${months[m - 1]} ${y}` : m ? `${months[m - 1]} ${y}` : String(y);
}

/** Whole days from one date to another, both YYYY-MM-DD, counted in UTC. @param {string} from @param {string} to */
export const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
