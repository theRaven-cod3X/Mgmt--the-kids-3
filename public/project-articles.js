// Public reading list shared by the adult game and the MediaWiki importer.
// Deliberate inclusion only. A deployment has no .git and needs no GitHub credentials.
const game = 'Mgmt--the-kids-3';
const forum = 'The-forum';

/** @param {string} group @param {string} key @param {string} title @param {string} path @param {string} intro @param {string} [repo] */
function article(group, key, title, path, intro, repo = game) {
  return Object.freeze({ group, key, title, path, intro, repo,
    source: `https://github.com/theRaven-cod3X/${repo}/blob/main/${path}`,
    wiki: 'https://wiki.gameoflife.digital/wiki/Project/' + title.replaceAll(' ', '_'),
  });
}

export const ARTICLES = Object.freeze([
  article('Play and participate', 'game', 'Pip and the Game of Life', 'README.md',
    'Draw a starting pattern and predict what survives. Learn how the garden, workshop and adult game differ, then try a round without sharing anything.'),
  article('Play and participate', 'community', 'Community and discussion', 'README.md',
    'Take a question from the Music room to its Senate seat. A forum poll gathers opinions. Only eligible members can decide a proposal in the Assembly.', forum),
  article('Play and participate', 'library', 'Books and editions', 'tools/library/README.md',
    'Follow a book from the private library to a verified public edition. The catalogue distinguishes reading a book from claiming a digital edition.'),
  article('Play and participate', 'guide', 'Guide to the project', 'docs/README.md',
    'Find the game manual, the Charter, the technical guides and the evidence behind a release. Start with the guide that matches the decision you need to make.'),
  article('Governance and wallets', 'wallets', 'Wallet checks', 'tools/wallets/README.md',
    'A player signs for membership. Custodians independently verify the public treasury file. Learn how to check the published evidence without handling private keys.'),
  article('Governance and wallets', 'contracts', 'DAO contracts', 'contracts/README.md',
    'Trace the responsibilities of the CosmWasm contracts and their local tests. A passing rehearsal grants no authority to deploy or move funds.'),
  article('Governance and wallets', 'worldchain', 'Proof of Game', 'tools/worldchain/README.md',
    'Replay a game world and its continuations using the Cosmos SDK keeper. Learn what the proof can establish about a board.'),
  article('Governance and wallets', 'bridge', 'Bridge accounting', 'bridge/README.md',
    'Compare the locked supply with the amount represented on another chain. Follow the balance sheet before considering a transfer.'),
  article('Governance and wallets', 'book-nft', 'Book NFT privacy', 'contracts/book-nft/README.md',
    'Check which parts of an edition and wallet become public before choosing to mint. Reading an edition is a separate choice.'),
  article('Art and identity', 'raven', 'The Raven', 'brand/raven/README.md',
    'Explore the project’s Raven portrait and how to use it at different sizes.'),
  article('Art and identity', 'wolf', 'The wolf', 'brand/wolf/README.md',
    'See how the wolf represents the author’s mark across the project.'),
  article('Art and identity', 'coin', 'The dukát design', 'brand/dukat/README.md',
    'Look closely at the coin artwork, its symbols and the files used to reproduce it.'),
  article('Development and stewardship', 'project', 'Project planning', 'meta/README.md',
    'Find the design notes, hosting plans and unresolved questions that shape work on Pip.'),
  article('Development and stewardship', 'future', 'Open questions', 'meta/future-project-x/README.md',
    'Review concerns about the future of the project. These are ideas to discuss, separate from adopted rules.'),
  article('Development and stewardship', 'hosting', 'Hosting and domains', 'meta/hosting/README.md',
    'See which host serves each age group, how the game and community connect, and which checks come before activation.'),
  article('Development and stewardship', 'ai-start', 'Working with coding agents', 'README-AI.md',
    'Find the shared project instructions and the starting point for a coding assistant.'),
  article('Development and stewardship', 'ai', 'Engineering handover', 'ai/README.md',
    'Read the engineering map and see which decisions are recorded in the handover, security review and project rules.'),
  article('Development and stewardship', 'reviews', 'Review notes', 'ai/agents/README.md',
    'Find the record of previous reviews, including what was checked, what changed and what still needs attention.'),
]);
