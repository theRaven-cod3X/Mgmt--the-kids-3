// The map of what the two databases hold, field by field: what each is for, how long it is kept, and how it goes.
//
// life.db (server/storage/sqlite.js) and office.db (server/office.js, with the chamber, Pip's daily answers and the
// shared questions, which keep their tables in the same file). test/data-map.test.js opens both as a new server
// makes them and fails when a table or column is not on this map, or when the map names one that is gone. So a new
// field cannot be added without saying here what it is for, how long it stays and how it is erased.
//
// Each field has a kind:
//   person  says something about a person, or is their own words or picture
//   link    ties a row to a person without naming them: a random tag, a keyed hash, a wallet's public address
//   none    is about the game, a day or the service, not about anyone
// and takes its purpose, time limit and erase path from its table unless it gives its own.
//
// "No limit set" is said plainly where the code erases nothing on its own. Those are listed in NO_LIMIT below, so a
// new one is a decision and not an accident. Not on this map: the pilot ballots' own file (DAO_PILOT_DB,
// docs/PILOT-BALLOTS.md), the private book files, pictures on disk beside postcards, what Firebase and the forum
// keep themselves, and the optional Firestore storage, which holds the same game fields as life.db.

/** @typedef {'person' | 'link' | 'none'} Kind */
/** @typedef {{ purpose: string, keptFor: string, erase: string }} Rule */
/** @typedef {[Kind, string] | [Kind, string, Partial<Rule>]} Field */
/** @typedef {Rule & { fields: Record<string, Field> }} Table */

const WITH_ACCOUNT = 'Erasing the account (DELETE /api/account) removes it.';
const WITH_GAME = 'The player erases the game (its delete code) or all results, or the account; an operator removes a reported world.';
const UNTIL_ERASED = 'Until the player erases it. No limit set.';
const NOT_PERSONAL = 'Not about a person. Kept as the record of the service.';
const NONE = 'Nothing to erase: it names nobody.';

/** @type {Record<'life' | 'office', Record<string, Table>>} */
export const DATA_MAP = {
  life: {
    mosaics: {
      purpose: 'A shared game: the two drawings, the prophecy and how the world ended, shown in the gallery and counted in the totals.',
      keptFor: UNTIL_ERASED, erase: WITH_GAME,
      fields: {
        id: ['none', 'the game\'s public number'],
        small: ['person', 'the player\'s small drawing'], big: ['person', 'the player\'s big drawing'],
        guess: ['person', 'the prophecy'], alive: ['none', 'whether the world lived'], right: ['none', 'whether the prophecy was right'],
        generations: ['none', 'how long it ran'], levels: ['none', 'the mosaic of the run'],
        age_group: ['person', 'an adult\'s optional age band, for the totals only, never shown', { erase: WITH_GAME + ' Withdrawing the details of shared games clears it.' }],
        wallet: ['link', 'the wallet an adult attached to the game, never shown', { erase: WITH_GAME + ' Withdrawing the details, or leaving the DAO, clears it.' }],
        delete_hash: ['link', 'a hash of the code that lets its maker erase the game'],
        created_at: ['none', 'when it was shared'],
        player_tag: ['link', 'the player\'s random tag'], value: ['person', 'an adult\'s optional answer about what matters to them, for the totals only'],
        is_crypto: ['person', 'the game was shared with a proven wallet'], is_public: ['person', 'the adult chose to show a name beside it'],
        public_name: ['person', 'the nickname shown beside the game, when chosen'],
        proof: ['none', 'the game\'s fingerprint'], parent_id: ['none', 'the game it grew from'], level: ['none', 'the step of the world'], size: ['none', 'the board\'s width'],
        team: ['person', 'the team the player chose'], user_id: ['link', 'the player number shown with the game'],
        end_state: ['none', 'the board at the end'], world_facts: ['none', 'measurements of the world'], profile_version: ['none', 'which measurements the game counted for'],
      },
    },
    accounts: {
      purpose: 'A registered adult player: what ties a sign-in to their games, without e-mail, name or photo.',
      keptFor: UNTIL_ERASED, erase: WITH_ACCOUNT,
      fields: {
        id: ['link', 'a random number for the account'], sub_hash: ['link', 'a keyed hash of the sign-in\'s own number or name'],
        tag: ['link', 'the player\'s random tag'], user_id: ['link', 'the player number'],
        human: ['person', 'the bot check\'s last verdict'], human_at: ['person', 'when that check was'],
        mfa: ['person', 'which sign-in method the account uses'], created_at: ['person', 'when the account was made'], last_at: ['person', 'the last sign-in'],
        team: ['person', 'the team the player chose'], wallet: ['link', 'the wallet the player proved with a signature', { erase: WITH_ACCOUNT + ' Unlinking the wallet clears it.' }],
        gaming_profile: ['person', 'totals of the player\'s own games', { erase: WITH_ACCOUNT + ' Erasing all results clears it.' }],
        planets: ['person', 'the planets the player named: a seed and a name each', { erase: WITH_ACCOUNT + ' The player can remove each one, and erasing all results clears them.' }],
        device_summary: ['person', 'a coarse summary of the device, kept only when the player agreed', { erase: WITH_ACCOUNT + ' Erasing all results clears it.' }],
      },
    },
    sessions: {
      purpose: 'Keeps a player signed in.', keptFor: '30 days from sign-in, then removed by the daily clean-up.',
      erase: 'Signing out removes it; erasing the account removes all of them.',
      fields: { hash: ['link', 'a hash of the session token'], account_id: ['link', 'whose session it is'], expires_at: ['none', 'when it ends'] },
    },
    invites: {
      purpose: 'An invitation from one player to another to a mini-game.', keptFor: 'Until it is taken or expires; expired ones go in the daily clean-up.',
      erase: 'The sender withdraws it; erasing either account removes it.',
      fields: { sender: ['link', 'the inviting account'], recipient: ['link', 'the invited account'], digest: ['link', 'a hash of the invitation code'],
        game: ['none', 'which mini-game'], seed: ['none', 'the game\'s start'], expires_at: ['none', 'when it lapses'] },
    },
    arcade_scores: {
      purpose: 'One best score for each player and mini-game, shown on the board only when the player chose to.', keptFor: UNTIL_ERASED,
      erase: 'The player removes a score; erasing all results or the account removes them.',
      fields: { tag: ['link', 'the player\'s random tag'], game: ['none', 'which mini-game'], score: ['person', 'the best score'] },
    },
    lantern_worlds: {
      purpose: 'A finished lantern game that a signed-in adult shared on purpose. Shown to everyone, without whose it is.', keptFor: UNTIL_ERASED,
      erase: 'The player takes a world back; erasing all results or the account removes all of them.',
      fields: { id: ['none', 'the world\'s public name, made from the game itself'], tag: ['link', 'the player\'s random tag, never shown'], name: ['person', 'the name the player gave it', { erase: 'The player changes or clears it; it also goes with the world, all results and the account.' }], adult_name: ['none', 'whether that name is 18+ and others see a made-up one'], number: ['none', 'the world it began with'],
        land: ['none', 'how much of it is land'], stars: ['none', 'stars earned'], won: ['none', 'rounds won'], picture: ['person', 'a small map of the land the player shaped'], created_at: ['person', 'when it was shared; others see the day'] },
    },
    lantern_likes: {
      purpose: 'One like of one account for a shared lantern world. Others see only how many there are.', keptFor: UNTIL_ERASED,
      erase: 'The player takes the like back; erasing the world, all results or the account removes it.',
      fields: { world_id: ['link', 'the world that is liked'], tag: ['link', 'the player\'s random tag'] },
    },
    player_ids: {
      purpose: 'Player numbers, handed out before a player exists and tied to their tag with the first shared game.', keptFor: UNTIL_ERASED,
      erase: 'Erasing the account removes the number; erasing results alone keeps it reserved for the account.',
      fields: { id: ['link', 'the player number'], series: ['none', 'which run of numbers'], created_at: ['none', 'when it was handed out'], tag: ['link', 'the player\'s random tag, once used'] },
    },
    dao_profiles: {
      purpose: 'Members who chose to join the DAO with a wallet signature: public facts only.', keptFor: 'While the member stays. No limit set.',
      erase: 'Leaving the DAO or erasing the account removes it.',
      fields: { address: ['link', 'the member\'s wallet address'], handle: ['person', 'the member\'s handle'], name: ['person', 'a display name, when given'],
        public_key: ['link', 'the wallet\'s public key'], joined_at: ['person', 'when they joined'] },
    },
    dao_leavers: {
      purpose: 'A member who left while the list is also kept on a chain, so the chain\'s list can be brought in line.', keptFor: 'Until the chain\'s list no longer has them.',
      erase: 'Removed by the server once the chain agrees, or when the member joins again.',
      fields: { address: ['link', 'the wallet address'], left_at: ['person', 'when they left'] },
    },
    reports: {
      purpose: 'A notice about a world or a nickname (the Digital Services Act\'s notice and action).', keptFor: '180 days after the decision, then erased in the daily clean-up. An open report stays until decided.',
      erase: 'Erased by the clean-up; the reporter is never identified, so there is nothing to ask for by name.',
      fields: { id: ['none', 'the report\'s number'], kind: ['none', 'world or nickname'], target: ['link', 'what was reported'], reason: ['none', 'the chosen reason'],
        note: ['person', 'the reporter\'s own words, when given'], reporter: ['link', 'a one-way code from a key thrown away at midnight, never a network address'],
        day: ['none', 'the day'], created_at: ['none', 'when it came'], status: ['none', 'open or decided'], decided_at: ['none', 'when it was decided'] },
    },
    moderation: {
      purpose: 'What was decided about a reported world or nickname, with the statement of reasons.', keptFor: 'No limit set: the decision is the record.',
      erase: 'No path of its own. Erasing the game removes the world it speaks of, not the decision.',
      fields: { kind: ['none', 'world or nickname'], target: ['link', 'what it is about'], state: ['none', 'hidden, flagged as sensitive, kept or removed'], since: ['none', 'since when'], statement: ['none', 'the reasons given'] },
    },
    ledger: {
      purpose: 'One fingerprint for each shared game, so a published day never changes.', keptFor: 'For good, by design: it stays when the game is erased.',
      erase: 'Not erased. A fingerprint cannot be turned back into the game or the player.',
      fields: { id: ['none', 'the game\'s number'], day: ['none', 'the day'], proof: ['none', 'the fingerprint'] },
    },
    ledger_anchors: {
      purpose: 'Where each closed day\'s ledger root was written on a chain.', keptFor: NOT_PERSONAL, erase: NONE,
      fields: { day: ['none', 'the day'], root: ['none', 'the day\'s root'], games: ['none', 'how many games'], chain_id: ['none', 'which chain'],
        tx_hash: ['none', 'the transaction'], height: ['none', 'its block, once seen'], at: ['none', 'when it was sent'] },
    },
    schema_changes: {
      purpose: 'Which numbered changes this database has had.', keptFor: NOT_PERSONAL, erase: NONE,
      fields: { part: ['none', 'whose changes'], number: ['none', 'the change'], title: ['none', 'what it did'], applied_at: ['none', 'when'] },
    },
  },
  office: {
    credentials: {
      purpose: 'Name-and-password sign-in: what proves the password and the recovery code, never either of them.', keptFor: UNTIL_ERASED, erase: WITH_ACCOUNT,
      fields: { sub_hash: ['link', 'a keyed hash of the name'], password: ['link', 'a slow hash of the password'], recovery: ['link', 'a slow hash of the recovery code'],
        created_at: ['person', 'when it was set up'], changed_at: ['person', 'when the password last changed'] },
    },
    wallets: {
      purpose: 'Wallets the back office knows: a grant by the owner, a member\'s last game, a member\'s choice to show badges.', keptFor: 'No limit set.',
      erase: 'Leaving the DAO or erasing the account clears the activity and removes a wallet with no grant, link or tag left.',
      fields: { address: ['link', 'the wallet address'], linked: ['link', 'the member wallet it is linked to'], added_at: ['none', 'when it was added'],
        last_seen: ['person', 'the member\'s last game'], badges_public: ['person', 'the choice to show badges'], badges_public_at: ['person', 'when that was chosen'] },
    },
    wallet_tags: {
      purpose: 'Roles the owner gave a wallet in the back office.', keptFor: 'Until the owner takes the role away. No limit set.', erase: 'The owner removes the tag.',
      fields: { address: ['link', 'the wallet address'], tag: ['person', 'the role'], since: ['none', 'since when'], by_whom: ['link', 'who gave it'], note: ['person', 'the owner\'s note'] },
    },
    tag_log: {
      purpose: 'The record of every role given or taken in the back office.', keptFor: 'No limit set: it is the audit trail.',
      erase: 'When a wallet has no place left in the back office, its address in the log is replaced by a hash.',
      fields: { id: ['none', 'the line'], at: ['none', 'when'], address: ['link', 'the wallet, or its hash'], tag: ['person', 'the role'], action: ['none', 'given or taken'],
        by_whom: ['link', 'who did it'], note: ['person', 'the note'] },
    },
    office_sessions: {
      purpose: 'Keeps a back office visitor signed in.', keptFor: '8 hours, then removed.', erase: 'Signing out removes it; leaving the DAO removes the wallet\'s sessions.',
      fields: { hash: ['link', 'a hash of the session token'], address: ['link', 'the wallet'], role: ['person', 'the role signed in with'], expires_at: ['none', 'when it ends'] },
    },
    book_mints: {
      purpose: 'A request for a book NFT: the wallet it goes to, the book, and whether the chain has minted it.',
      keptFor: 'A request not minted within 365 days is erased, unless another NFT branches from it. A minted one stays: the chain shows the same.',
      erase: 'No path for the holder yet beyond the 365 days. Minting publishes the address on the chain for good, as the signed message says.',
      fields: { edition: ['none', 'the edition'], address: ['link', 'the wallet address the NFT goes to'], kind: ['none', 'which kind of wallet'], asked_at: ['person', 'when it was asked for'],
        status: ['none', 'waiting or minted'], tx: ['none', 'the mint transaction'], minted_at: ['none', 'when it was minted'], token: ['none', 'the NFT\'s number'],
        book: ['person', 'which book was chosen'], parent: ['none', 'the NFT it branches from'] },
    },
    book_nft_data: {
      purpose: 'Each book NFT\'s metadata and picture, kept word for word so they never change. They name no wallet.', keptFor: 'As long as its request in book_mints.', erase: 'Removed with an expired request.',
      fields: { token: ['none', 'the NFT\'s number'], metadata: ['none', 'the metadata text'], image: ['none', 'the bookplate'], metadata_sha256: ['none', 'its fingerprint'],
        image_sha256: ['none', 'the picture\'s fingerprint'], fixed_at: ['none', 'when it was fixed'] },
    },
    book_pass_uses: {
      purpose: 'How often each access code was used, by the code\'s hash. Which wallet used which code is never kept.', keptFor: NOT_PERSONAL, erase: NONE,
      fields: { hash: ['none', 'the code\'s hash'], used: ['none', 'how often'] },
    },
    book_reviews: {
      purpose: 'Reviews of the books that grown-ups wrote on the adults\' site. Nothing about the writer is kept: no name, wallet, visitor or code.', keptFor: 'A waiting review is erased after 90 days unseen. A shown one stays until the owner erases it.',
      erase: 'The owner erases any review in the back office. There is no writer to ask by name: none is kept, so a writer points to the words.',
      fields: { id: ['none', 'the review\'s number'], at: ['none', 'when it came'], book: ['none', 'which book'], language: ['none', 'the reading language'], stars: ['none', 'one to five'],
        words: ['person', 'what the writer wrote, which may say something about them'], status: ['none', 'waiting or shown'], decided_at: ['none', 'when the owner showed or hid it'] },
    },
    postcards: {
      purpose: 'Pictures and short films a child sent to the owner and the guardian let through, until he has seen them.', keptFor: 'Erased 90 days after sending at the latest; a refused one keeps only its reason.',
      erase: 'The owner erases it once seen; the clean-up erases what is due. There is no sender to ask by name: none is kept.',
      fields: { id: ['none', 'the postcard\'s number'], at: ['none', 'when it came'], kind: ['none', 'picture or film'], status: ['none', 'new, seen, erased or refused'], reason: ['none', 'why it was refused'],
        file: ['person', 'where the picture or film lies on the server'], bytes: ['none', 'its size'], seen_at: ['none', 'when it was seen'], erase_after: ['none', 'when it is erased at the latest'] },
    },
    forum_erasures: {
      purpose: 'A forum account still to be anonymised after its game account was erased, when the forum did not answer.', keptFor: 'Until the forum has done it, or 30 days.',
      erase: 'Removed by the server when done or after 30 days.',
      fields: { subject: ['link', 'the forum\'s own number for the player'], since: ['none', 'since when'], tries: ['none', 'how often it was tried'] },
    },
    pip_credits: {
      purpose: 'How many of the day\'s answers from Pip an adult has used.', keptFor: 'The day it counts for; earlier days are removed at the next use.', erase: 'Erasing the account removes the player\'s line, or takes the account off a line that a wallet grant keeps for the day.',
      fields: { day: ['none', 'the day'], owner: ['link', 'the account'], wallet: ['link', 'the wallet or account it is counted under'], receipt: ['link', 'what proved the allowance'],
        used: ['person', 'how many were used'], pending: ['none', 'an answer still being written'], expires: ['none', 'when the pending one lapses'] },
    },
    shared_questions: {
      purpose: 'A question and Pip\'s answer that an adult offered for the public list, waiting for the owner\'s yes or no.', keptFor: 'Erased with a no, or after 90 days without an answer. A yes moves the words into the public list.',
      erase: 'The owner\'s no, or the 90 days. Who offered it is not kept, so there is nobody to ask by name.',
      fields: { id: ['none', 'the line'], key: ['none', 'a hash that stops the same words twice'], day: ['none', 'the day'], status: ['none', 'waiting or decided'], salt: ['none', 'for the fingerprint'],
        fingerprint: ['none', 'the fingerprint of the words'], question: ['person', 'the question as shared, checked before it came in'], answer: ['none', 'Pip\'s answer'], language: ['none', 'the language'],
        category: ['none', 'the shelf'], sub: ['none', 'the sub-shelf'], tags: ['none', 'keywords'] },
    },
    question_ledger: {
      purpose: 'One line for each step a shared question took, by fingerprint, without the words.', keptFor: 'For good, by design.', erase: 'Not erased. A fingerprint cannot be turned back into the words.',
      fields: { n: ['none', 'the line'], day: ['none', 'the day'], step: ['none', 'shared, approved or erased'], fingerprint: ['none', 'the words\' fingerprint'], before: ['none', 'the line before'], hash: ['none', 'this line\'s hash'] },
    },
    civic_community: {
      purpose: 'Who has entered the members\' chamber.', keptFor: 'While the account exists. No limit set.', erase: WITH_ACCOUNT,
      fields: { person: ['link', 'a keyed hash of the account'] },
    },
    civic_follow: {
      purpose: 'Which seats a member follows in the chamber.', keptFor: 'Until unfollowed. No limit set.', erase: 'Unfollowing removes it; erasing the account removes all.',
      fields: { person: ['link', 'a keyed hash of the account'], seat: ['person', 'the seat followed'] },
    },
    civic_motion: {
      purpose: 'A motion put to the chamber, with its reasons and its count.', keptFor: 'No limit set: a motion is part of the chamber\'s public record.',
      erase: 'No path of its own. The proposer is a keyed hash, which stops pointing anywhere once the account is erased.',
      fields: { ref: ['none', 'the motion\'s number'], topic: ['person', 'its subject, in the proposer\'s words'], reason: ['person', 'the reasons, in the proposer\'s words'], proposer: ['link', 'a keyed hash of the proposer'],
        owner: ['link', 'a keyed hash of who holds it'], created: ['none', 'when'], needed: ['none', 'the support it needs'], submitted: ['none', 'when it went to a vote'], electorate: ['none', 'how many could vote'], passed: ['none', 'the result'] },
    },
    civic_response: {
      purpose: 'A member\'s support, position or vote on a motion.', keptFor: 'No limit set: a counted public ballot stays.',
      erase: 'Leaving or erasing the account withdraws support for motions not yet submitted. A counted ballot is not withdrawn.',
      fields: { motion: ['none', 'the motion'], kind: ['none', 'support, position or vote'], actor: ['link', 'a keyed hash of the member'], handle: ['person', 'the handle shown'],
        seat: ['person', 'the seat spoken for'], choice: ['person', 'the choice'], reason: ['person', 'the member\'s words'] },
    },
    chamber_elections: {
      purpose: 'The state of the chamber\'s elections.', keptFor: NOT_PERSONAL, erase: 'Leaving or erasing the account takes the member out of an open race.',
      fields: { singleton: ['none', 'one row only'], config: ['none', 'a check that the settings are the same'], state: ['person', 'candidates, seats and counts'] },
    },
    chamber_ballots: {
      purpose: 'Sealed ballots of an open race, by receipt.', keptFor: 'Until the race is counted and cleared.', erase: 'The voter withdraws a ballot with its receipt while the stage is open; the race clears them all.',
      fields: { race: ['none', 'the race'], stage: ['none', 'the stage'], receipt: ['link', 'the ballot\'s receipt'], sealed: ['person', 'the sealed ballot'] },
    },
    ai_calls: {
      purpose: 'One line for each call to the language model: when, for what, which model and what it cost. Never what was said.', keptFor: 'No limit set.', erase: NONE,
      fields: { id: ['none', 'the line'], at: ['none', 'when'], month: ['none', 'the month'], day: ['none', 'the day'], purse: ['none', 'which budget'], purpose: ['none', 'what for'], model: ['none', 'which model'],
        audience: ['none', 'which age group\'s page asked, never who'], reserved: ['none', 'the money set aside'], cost: ['none', 'the cost'], input_tokens: ['none', 'size of the question'],
        output_tokens: ['none', 'size of the answer'], outcome: ['none', 'how it ended'] },
    },
    purse_months: {
      purpose: 'Running totals of spending by month.', keptFor: NOT_PERSONAL, erase: NONE,
      fields: { month: ['none', 'the month'], purse: ['none', 'which budget'], spent: ['none', 'spent'], held: ['none', 'set aside'], calls: ['none', 'calls'], refused: ['none', 'refused calls'] },
    },
    purse_days: {
      purpose: 'Running totals of spending by day.', keptFor: NOT_PERSONAL, erase: NONE,
      fields: { day: ['none', 'the day'], purse: ['none', 'which budget'], spent: ['none', 'spent'], held: ['none', 'set aside'], calls: ['none', 'calls'], refused: ['none', 'refused calls'] },
    },
    schema_changes: {
      purpose: 'Which numbered changes this database has had.', keptFor: NOT_PERSONAL, erase: NONE,
      fields: { part: ['none', 'whose changes'], number: ['none', 'the change'], title: ['none', 'what it did'], applied_at: ['none', 'when'] },
    },
  },
};

/**
 * Tables that hold something about a person, or a link to one, and that the code never erases on its own. Each is a
 * decision still to be made or confirmed by the owner, not a finding hidden in a sentence.
 */
export const NO_LIMIT = Object.freeze(['life.mosaics', 'life.accounts', 'life.arcade_scores', 'life.player_ids', 'life.dao_profiles', 'life.lantern_likes', 'life.lantern_worlds', 'life.moderation',
  'office.credentials', 'office.wallets', 'office.wallet_tags', 'office.tag_log', 'office.civic_community', 'office.civic_follow', 'office.civic_motion', 'office.civic_response']);

/**
 * Every field with its own purpose, time limit and erase path.
 * @returns {({ database: string, table: string, field: string, kind: Kind, what: string } & Rule)[]}
 */
export function dataFields() {
  const out = [];
  for (const [database, tables] of Object.entries(DATA_MAP)) {
    for (const [table, t] of Object.entries(tables)) {
      for (const [field, [kind, what, own]] of Object.entries(t.fields)) {
        out.push({ database, table, field, kind, what, purpose: t.purpose, keptFor: t.keptFor, erase: t.erase, ...own });
      }
    }
  }
  return out;
}
