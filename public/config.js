// Everything that changes between environments lives here.
export const SITE_URL = 'https://gameoflife.digital';
export const REPO_URL = 'https://github.com/theRaven-cod3X/mgmt--the-kids-3';
// The store lives on another domain. Leave empty until it exists: gifts of money then show as coming soon.
export const STORE_URL = '';
// The title the game is listed under on Google Play. The in-game name stays "PIP the Bot LLM".
export const STORE_TITLE = 'PIP the Bot LLM';
// Where gifts of money go, in percent. Shown on the Donate page.
export const FUNDING = { trees: 20, founder: 80 };
// Inside the Android app (Tauri) the game's files come from the app itself, so the API is the website's.
export const IN_APP = typeof location !== 'undefined' && (location.protocol === 'tauri:' || location.hostname === 'tauri.localhost');
export const API_URL = IN_APP ? SITE_URL + '/api' : '/api'; // otherwise the same server as the site
// The opening credits, shown once to a first-time visitor.
export const CREDITS = { presenter: 'R.P.T.P', makers: 'Life and R.P.T.P', lastWord: 'Rrrr!!', signature: 'R.P.T.P 🙏❤️', endName: 'Fangoria' }; // endName appears only in the end credits
// The makers' own rating of the game so far, out of 5. Raise it as the game grows up.
export const GAME_STARS = 3;
export const MIN_AGE = 18; // adults only: the game sits beside a wallet, a coin and a DAO
// The AI opponent. Pip stays the narrating character; Beep is the one who takes the other side.
export const AI_NAME = 'Beep';
// Boards drawn by Beep, shaped like a finished game: { id, small, big, guess }. None yet: the owner decides what they are.
/**
 * A finished game's start: small = 64 and big = 256 cells, one digit (0 or 1) per cell.
 * @typedef {{ id: string, small: string, big: string, guess: 'lives' | 'dies' }} PresetGame
 */
/** @type {PresetGame[]} */
export const AI_BOARDS = [];
// The owner's own music. When this is a file address, it plays on a loop at the chosen volume instead of the synth tune.
// Leave it null until the file exists: no request is made for a missing file.
/** @type {string | null} */
export const MUSIC_TRACK_URL = null;
// The family of sites, with the roles the owner gave them on 14 Dec 2026:
//   crossroads  the signpost between the sites, and the home of the Game of Life, made with kids in mind. He wrote
//               malign.io; earlier notes said malign.me. Which of the two it is, is his to confirm.
//   crypto      for the crypto community: the book as a PDF, and the NFT. The codes page (codes.html) belongs there.
// Nothing reads these yet. The game is still served from SITE_URL above, and nothing links to these addresses until
// the owner says each one is his and live. To move the game: node scripts/site.mjs https://the.new.address
// Where Pip's server lives. A referral link: whoever signs up through it pays the same price, and the game
// may get a reward. Only shown to adults, and always with that said out loud. Null until the owner has a code that
// carries no part of his name (a referral code is public on the donate page); the card then says "Coming soon".
/** @type {string | null} */
export const HOSTING_REFERRAL = null;
// The books that can be printed, and minted as NFTs. Nobody types a title: a printed copy names one of these.
// Their home is on the adults' site: SITES.crypto + '/books.html#' + key. `read` is where the book can be read,
// once there is one.
// A tag carries the key; the title shown comes from here. The signature of a signed book covers the key, not
// the title, so a title can be corrected without breaking any signature. Add a book by adding a line.
// `shelf` says where a book stands on the books page: Maya's and Tayo's books, Pip's books for kids and grown-ups (the
// NFT is always a grown-up's), and the books of the Game of Life. 'p' marks private drafts and has no shelf any more.
// Every book here is also an NFT (server/book-nfts.js): one generation per wallet, only with an access code and a
// MetaMask signature. Each book has its own access code, given out by the owner; the server keeps only its hash.
// A public fingerprint can identify an identical private file. Review new editions offline before adding one
// (contracts/book-nft/README.md). Never replace an existing edition's fingerprint or page count:
// a revised file is a new `edition`, and the one before moves to `earlier`, so an NFT made of it keeps its own fingerprint.
// The eight books carry the owner's own titles, in his order: three for adults about the project and its cryptography,
// then Pip's five, for kids and grown-ups. `retired` titles are no longer shown, printed, opened or minted. Their
// keys and fingerprints stay, so an old code or record still says what it is and a private file is still recognised.
/** @typedef {'muses' | 'children' | 'project' | 'p'} Shelf */
/** @typedef {{ key: string, title: string, shelf: Shelf, read?: string, adult?: true, sha256?: string, pages?: number, edition?: string, earlier?: readonly { edition: string, sha256: string, pages: number }[], retired?: true }} Book */
/** @type {readonly Book[]} */
const ALL_BOOKS = [
  { key: 'maya', title: 'Maya - Crypto and Covenant', shelf: 'muses' },
  { key: 'maya-2', title: 'Maya - Technical Companion', shelf: 'muses' },
  { key: 'tayo', title: 'Tayo - Book III Handbook', shelf: 'muses' },
  // Keep the historical identifiers and the in-game 'little' manual distinct. Private editions have no public digest.
  // `adult`: read only after a sign-in and the reader's own statement of being 18 or older (server/adult-books.js), never with a riddle or a code.
  { key: 'pip-little', title: 'The Little Book of Pip', shelf: 'children', adult: true, edition: '2', pages: 66, sha256: 'd222356ed933fdf9d0ba08c76d5da8e7fc7e37128620a08d6a07a41f1a265be4',
    earlier: [{ edition: '1', pages: 65, sha256: '457e6df95e518c81ee3c652ade69bc841a913039729229cf5bc3dd6e3a6bf1dc' }] },
  { key: 'pip-christmas', title: 'Pip and the Not-So-Scary AI', shelf: 'children', edition: '2', pages: 19, sha256: 'df7771c60a0cb443472bb119dedfa2a1bf3a9c53f9ed1a53acaede0dbbc42789',
    earlier: [{ edition: '1', pages: 19, sha256: '690effe7bc7fd14ef415e679dd2d09e72c819c94031e00fce83af29a5ff89d13' }] },
  { key: 'pip-omega', title: 'Pip Omega', shelf: 'children', pages: 31, sha256: 'c92855ec0ea8b934b947b7c8d3191973734b6ca8e320cefcebd7c4488279c511' },
  // No approved file yet, so no fingerprint: the books page says that the copy is not ready.
  { key: 'pip-sketches', title: 'Pip Cover Sketches', shelf: 'children' },
  { key: 'pip-pets', title: 'Pip for Cats and Dogs', shelf: 'children', edition: '2', pages: 65, sha256: '651c42f9ade30d4b7691ccd585768a6e5a4fdd5783b4a78568d529134c7980e5',
    earlier: [{ edition: '1', pages: 65, sha256: '1709299bf38423446211c6ff48c8aaf5f0cfa07b0d224fe72aa8f508b028003e' }] },
  // The little book of Conway's Game of Life as this game plays it, inside the game (#manual).
  { key: 'little', title: 'PIP the Bot LLM: the little book', shelf: 'project', read: './#manual' },
  // The DAO's own book (scripts/dao-book.mjs): a free PDF for everyone, and an NFT (books.html#dao). Its editions carry their own fingerprints.
  { key: 'dao', title: 'The book of the Game of Life DAO', shelf: 'project' },
  { key: 'gaia', title: 'Gaia’s book', shelf: 'muses', retired: true },
  { key: 'gaia-2', title: 'Gaia’s second book', shelf: 'muses', retired: true },
  { key: 'draw-pip', title: 'Pip is coming: draw your own Pip', shelf: 'children', pages: 15, sha256: 'ec938a2162b44e6e6f0ff034400b5c49f7001dca037c130b557ca8dce2cbd3f7', retired: true },
  { key: 'book-of-books', title: 'Kniha kníh: the book of books', shelf: 'p', pages: 15, sha256: '07fc48754e05f7cd8a5692db4974072598308256c776b5e510dec270d1922001', retired: true },
  { key: 'last-sentence', title: 'From the last sentence', shelf: 'p', pages: 19, sha256: '75b2c5652e9f25888e443cda7c0c6940d7c3d962523d08b2df229b6c58e9b6c7', retired: true },
  { key: 'thank-you', title: 'Thank you, in every language', shelf: 'p', pages: 13, sha256: 'ea333df31a333535a9d19bdba65a505047366adc95aafe93e073105c268b5d8e', retired: true },
  { key: 'recipe-for-peace', title: 'A recipe for peace', shelf: 'p', pages: 17, sha256: '1d93b02b1be48becb213eac70af4b10672957a6af1c39d22ddcea0a243420ad6', retired: true },
];
/** Every title there ever was, for records and fingerprints. */
export const BOOKS = Object.freeze(ALL_BOOKS.map((book) => Object.freeze(book)));
/** The titles people see and can choose. */
/** Where a signed-in adult reads Pip's books for 18 and over (adult-books.js). A sign-in begun there comes back there. */
export const ADULT_BOOKS_PLACE = '/books.html#pip-18';
/** The visitors' board for signed-in adults (visitors.js). There only while BOARD_OPEN is true. */
export const VISITORS_PLACE = '/visitors.html';
export const CURRENT_BOOKS = Object.freeze(BOOKS.filter((book) => !book.retired));

/** The fingerprint and page count of one edition of a book. A book without a named edition has only edition 1.
 * @param {Book | undefined} book @param {string} edition @returns {{ sha256: string, pages: number | null } | null} */
export function editionContent(book, edition) {
  if (!book) return null;
  const file = (book.edition || '1') === edition ? book : book.earlier?.find((e) => e.edition === edition);
  return file?.sha256 ? { sha256: file.sha256, pages: file.pages ?? null } : null;
}
/** Every public fingerprint of a book, the current one first. @param {Book} book @returns {string[]} */
export const bookFingerprints = (book) => [book.sha256, ...(book.earlier || []).map((e) => e.sha256)].filter((sum) => sum !== undefined);

// Keep each reader's filename identical on the server and in the saved download.
/** @param {string} key */
export function bookFilename(key) {
  const book = BOOKS.find(b => b.key === key);
  if (!book) return '';
  return /^(?:Maya|Tayo) - [a-zA-Z0-9 -]+$/.test(book.title) ? book.title + '.pdf' : book.key + '.pdf';
}
// Pip's places, one site each, all on one server: the crossroads, the game (with crypto, for adults), the garden for
// kids, the workshop for teenagers, and the shop where kids bring ideas.
// forum and wiki: the community home (decided 15 Dec 2026), Discourse and MediaWiki on the same server, for adults
// only (deploy/COMMUNITY.md). Only the adults' game links to them: never the kids', the teenagers' or the shop's pages.
export const SITES = { crossroads: 'https://malign.io', crypto: 'https://gameoflife.digital', kids: 'https://malign.me', garden: 'https://malign.tech/garden/', teens: 'https://malign.tech', shop: 'https://malign.shop',
  raven: 'https://raven.gameoflife.digital', ravenLarge: 'https://crypto.gameoflife.digital',
  forum: 'https://forum.gameoflife.digital', wiki: 'https://wiki.gameoflife.digital' };
// Turn on once deploy/community-setup.sh has run and the forum and wiki answer: until then the game shows no links to them,
// and community.html says it opens soon. The one switch for both.
export const COMMUNITY_OPEN = false;
// Who answers for the players' data (the GDPR's controller) and where to write: privacy questions, the rights of access
// and erasure, and reports that need an answer by e-mail. The owner chose these on 15 Dec 2026. The mailbox must exist
// before the game goes live. Shown on the About page and in the report card.
export const PRIVACY_CONTACT = Object.freeze({ controller: 'R.P.T.P', email: 'privacy@gameoflife.digital' });
// The owner's public key, for checking the signed books (Ed25519, base64url). Its private half is never on the
// server or in the repository: the owner keeps it on his own machine (or a hardware device). Empty until he makes
// the key with  node scripts/sign-tags.mjs new-key --key <file on his machine>  and pastes the printed line here.
/** @type {string | null} */
export const SIGN_PUBLIC_KEY = null;
// The SHA-256 of the DAO's public wallet file (wallets-public.json, made offline by tools/wallets/wallets.py), as
// sha256sum prints it. The server publishes the file only when its bytes have this fingerprint, so an address changed
// on the server alone is never shown to donors: the proof inside each entry shows a key exists, this line shows the
// project published it. Keep this empty until an independent fingerprint and custody review.
// A separately approved release is required to publish a pin. See docs/WALLETS.md.
/** @type {string | null} */
export const WALLETS_SHA256 = null;
// Whether the DAO is live: its wallets published and taking real value. Until then the empty WALLETS_SHA256 above
// is expected, and the release check reports it as a warning instead of a failure. Set it to true in the same signed
// release that pins WALLETS_SHA256 (docs/RELEASE.md).
export const DAO_LIVE = false;
export const COSMOS_CHAIN_ID = 'cosmoshub-4';
/** @type {Record<string, string>} */
export const LANGUAGES = {
  en: 'English', de: 'Deutsch', nl: 'Nederlands', da: 'Dansk', sv: 'Svenska',
  cs: 'Čeština', sk: 'Slovenčina', pl: 'Polski', uk: 'Українська', ru: 'Русский',
  es: 'Español', fr: 'Français', it: 'Italiano', pt: 'Português',
  zh: '中文', ja: '日本語',
  ar: 'العربية',
  he: 'עברית',
  vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia',
  tr: 'Türkçe',
  el: 'Ελληνικά',
  ro: 'Română',
  hu: 'Magyar',
  fi: 'Suomi',
  ko: '한국어',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  sw: 'Kiswahili',
  no: 'Norsk',
  tl: 'Tagalog',
  th: 'ภาษาไทย',
  fa: 'فارسی',
  ur: 'اردو',
  ms: 'Bahasa Melayu',
  cat: 'Meow', dog: 'Woof', snake: 'Hiss', mouse: 'Squeak',
};
// How the language page groups them. Only languages with a real translation can be chosen.
/** @type {[string, string[]][]} */
export const LANGUAGE_GROUPS = [['Germanic', ['en', 'de', 'nl', 'da', 'sv', 'no']], ['Slavic', ['cs', 'sk', 'pl', 'uk', 'ru']], ['Romance', ['es', 'fr', 'it', 'pt', 'ro']], ['East Asian', ['zh', 'ja', 'ko']], ['Semitic', ['ar', 'he']], ['Southeast Asian', ['vi', 'id', 'th']], ['Turkic', ['tr']], ['Hellenic', ['el']], ['Uralic', ['hu', 'fi']], ['Indo-Iranian', ['hi', 'bn', 'fa', 'ur']], ['Africa', ['sw']], ['Austronesian', ['tl', 'ms']], ['Animal', ['cat', 'dog', 'snake', 'mouse']]];
// Languages nobody has translated yet, by family, each written in its own name.
/** @type {[string, string[]][]} */
export const LANGUAGES_WANTED = [
  ['Germanic', ['Íslenska', 'Afrikaans', 'ייִדיש']],
  ['Slavic', ['Български', 'Српски', 'Hrvatski', 'Slovenščina', 'Беларуская', 'Македонски']],
  ['Romance', ['Català', 'Galego']],
  ['Greek, Baltic, Celtic and others', ['Lietuvių', 'Latviešu', 'Gaeilge', 'Cymraeg', 'Shqip', 'Հայերեն']],
  ['Indo-Iranian', ['ਪੰਜਾਬੀ', 'मराठी', 'नेपाली']],
  ['Uralic', ['Eesti']],
  ['Turkic and Mongolic', ['Azərbaycanca', 'Oʻzbekcha', 'Қазақша', 'Монгол']],
  ['Semitic, Cushitic and Chadic', ['አማርኛ', 'Soomaali', 'Hausa']],
  ['Sino-Tibetan', ['မြန်မာ', 'བོད་སྐད']],
  ['Dravidian', ['தமிழ்', 'తెలుగు', 'ಕನ್ನಡ', 'മലയാളം']],
  ['Austronesian', ['Basa Jawa', 'Malagasy', 'Māori']],
  ['Southeast Asian mainland', ['ខ្មែរ', 'ລາວ']],
  ['Niger-Congo', ['Yorùbá', 'Igbo', 'isiZulu']],
  ['Languages of the Americas', ['Runa Simi', 'Avañe’ẽ', 'Nāhuatl', 'Diné bizaad']],
  ['Caucasian and Basque', ['ქართული', 'Euskara']],
];
// Languages written from right to left. The whole layout mirrors for them; the game boards do not.
export const RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur'];
export const PLAYER_KINDS = ['human', 'cat', 'dog', 'snake', 'mouse'];
// The one question the game asks: what matters to you most?
export const VALUES = ['parents', 'family', 'friends', 'love', 'animals', 'earth', 'peace', 'health', 'freedom', 'knowledge', 'fun', 'money'];
export const AGE_GROUPS = ['16-17', '18-24', '25-44', '45+'];

// The preset world: the family's own games, shown to every visitor as a living board to play.
// Fill in one entry per player once their boards are recorded. Names and boards are never invented here.
// Each game is { id, small, big, guess } with small = 64 and big = 256 cells of 0 or 1, and guess 'lives' or 'dies'.
// Shown publicly, so only the family's own nicknames are used here, never their real names.
/** @type {{ role: string, name: string, kind: string, games: PresetGame[] }[]} */
export const PRESET_WORLD = [
  { role: 'player', name: 'Mom', kind: 'human', games: [] },
  { role: 'player', name: 'Dad', kind: 'human', games: [] },
  { role: 'player', name: 'Doggy', kind: 'dog', games: [] },
];

// Where the project is on its road (see the little book): alpha (today), beta (public testing on a Cosmos testnet,
// at least three months), gamma (testing on a Cosmos public chain), omega (public life).
export const MILESTONE = 'alpha';
// The three teams and their colours. This round's question: which colour is the best colour?
/** @type {Record<string, string>} */
export const TEAM_COLORS = { red: '#D64545', green: '#2E9D5B', blue: '#1F5FA8' };

// Pip's heroes: the owner's dedication, and the goal of the whole game: the people he wants it to reach.
// An office is named by its title (`office: true`, and then `who` is translated), so the page stays true when the
// person changes; a person is named because the owner asked for that name, and a name is never translated.
// `memory` marks a hero who is no longer alive. `reached` is set by hand, on the day a hero has really seen the game.
// The more friends Pip has, the nicer the world is.
/** @type {{ icon: string, who: string, title: string, memory?: boolean, office?: boolean, reached?: boolean }[]} */
export const PIP_FRIENDS = [
  { icon: '⚡', who: 'Nikola Tesla', title: 'Inventor', memory: true },
  { icon: '🚀', who: 'Mr. Elon Musk', title: 'Builder of space rockets and electric cars' },
  { icon: '🇺🇦', who: 'Mr. Volodymyr Zelenskyy', title: 'President of Ukraine' },
  { icon: '🇺🇸', who: 'Mr. Donald Trump', title: 'President of the United States' },
  { icon: '🇺🇳', who: 'The Secretary-General', title: 'United Nations', office: true },
  { icon: '🇪🇺', who: 'The leaders', title: 'European Union', office: true },
  { icon: '🇨🇿', who: 'The President', title: 'Czech Republic', office: true },
];
