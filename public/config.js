// Everything that changes between environments lives here.
export const SITE_URL = 'https://gameoflife.digital';
export const REPO_URL = 'https://github.com/theRaven-cod3X/mgmt--the-kids-3';
// The store lives on another domain. Leave empty until it exists: gifts of money then show as coming soon.
export const STORE_URL = '';
// The title the game is listed under on Google Play. The in-game name stays "Violent Night".
export const STORE_TITLE = 'Silent Night X';
// Where gifts of money go, in percent. Shown on the Donate page.
export const FUNDING = { trees: 20, founder: 80 };
// Inside the Android app (Tauri) the game's files come from the app itself, so the API is the website's.
export const IN_APP = typeof location !== 'undefined' && (location.protocol === 'tauri:' || location.hostname === 'tauri.localhost');
export const API_URL = IN_APP ? SITE_URL + '/api' : '/api'; // otherwise the same server as the site
// The opening credits, shown once to a first-time visitor.
export const CREDITS = { presenter: 'RTPP', makers: 'Life and RTPP', lastWord: 'Rrrr!!', signature: 'RTPP 🙏❤️', endName: 'Fangoria' }; // endName appears only in the end credits
// The makers' own rating of the game so far, out of 5. Raise it as the game grows up.
export const GAME_STARS = 3;
export const MIN_AGE = 16;
// The AI opponent. Pip stays the narrating character; Beep is the one who takes the other side.
export const AI_NAME = 'Beep';
// Boards drawn by Beep, shaped like a finished game: { id, small, big, guess }. None yet: the owner decides what they are.
export const AI_BOARDS = [];
// The owner's own music. When this is a file address, it plays on a loop at the chosen volume instead of the synth tune.
// Leave it null until the file exists: no request is made for a missing file.
export const MUSIC_TRACK_URL = null;
// The two domains. Which one is for 16+ and which for 18+ only is still to be confirmed by the owner (see "Open decisions" in README.md).
// Nothing reads these two yet: the game is the same on both for now, and there is no routing by domain.
export const SITE_16 = 'https://malign.me';
export const SITE_18 = 'https://gameoflife.digital';
// Where players under MIN_AGE are sent: the children's site. Not decided yet, so null: no link and no redirect until an address is given.
export const CHILD_SITE_URL = null;
export const CHILD_REDIRECT_SECONDS = 12;
export const COSMOS_CHAIN_ID = 'cosmoshub-4';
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
export const LANGUAGE_GROUPS = [['Germanic', ['en', 'de', 'nl', 'da', 'sv', 'no']], ['Slavic', ['cs', 'sk', 'pl', 'uk', 'ru']], ['Romance', ['es', 'fr', 'it', 'pt', 'ro']], ['East Asian', ['zh', 'ja', 'ko']], ['Semitic', ['ar', 'he']], ['Southeast Asian', ['vi', 'id', 'th']], ['Turkic', ['tr']], ['Hellenic', ['el']], ['Uralic', ['hu', 'fi']], ['Indo-Iranian', ['hi', 'bn', 'fa', 'ur']], ['Africa', ['sw']], ['Austronesian', ['tl', 'ms']], ['Animal', ['cat', 'dog', 'snake', 'mouse']]];
// Languages nobody has translated yet, by family, each written in its own name.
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
export const AGE_GROUPS = ['16-17', '18-24', '25-44', '45-64', '65+'];

// The preset world: the family's own games, shown to every visitor as a living board to play.
// Fill in one entry per player once their boards are recorded. Names and boards are never invented here.
// Each game is { id, small, big, guess } with small = 64 and big = 256 cells of 0 or 1, and guess 'lives' or 'dies'.
// Shown publicly, so only the family's own nicknames are used here, never their real names.
export const PRESET_WORLD = [
  { role: 'player', name: 'Mom', kind: 'human', games: [] },
  { role: 'player', name: 'Dad', kind: 'human', games: [] },
  { role: 'player', name: 'Doggy', kind: 'dog', games: [] },
];

// Where the project is on its road (see the little book): alpha (today), beta (public testing on a Cosmos testnet,
// at least three months), gamma (testing on a Cosmos public chain), omega (public life).
export const MILESTONE = 'alpha';
// The three teams and their colours. This round's question: which colour is the best colour?
export const TEAM_COLORS = { red: '#D64545', green: '#2E9D5B', blue: '#1F5FA8' };

// Pip's friends: the owner's dedication to world leaders, his "unsung heroes". By title where the person may change,
// so the corner stays true. The more friends Pip has, the nicer the world is.
export const PIP_FRIENDS = [
  { icon: '🇺🇸', who: 'Mr. Trump', title: 'President of the United States' },
  { icon: '🇷🇺', who: 'Mr. Putin', title: 'President of Russia' },
  { icon: '🇺🇳', who: 'The Secretary-General', title: 'of the United Nations' },
  { icon: '🇪🇺', who: 'The leaders', title: 'of the European Union' },
  { icon: '🇨🇿', who: 'The President', title: 'of the Czech Republic' },
];
