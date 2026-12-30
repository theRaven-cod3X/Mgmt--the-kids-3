// Public copy only. None of the private vault, reader or training kit is an input.
// Every site gets a fixed set of destinations before it is served. Never dispatch by URL fragments.
/** @typedef {{key: string, host: string, name: string, home: string, view: string, mail?: string, stops: string[], welcome: {title: string, text: string, first: string}}} Site */
// The folder and key 'seniors' are the large-print edition's old name; the server's addresses still use it.
const grown = ['wallets', 'testnet', 'bridge', 'dao', 'review', 'community', 'pip', 'guide'];
/** @type {Site[]} */
export const sites = [
  { key: 'crossroads', host: 'raven.malign.io', name: 'Mars', home: 'https://malign.io/', view: '', mail: 'info@malign.io',
    stops: ['music', 'garden', 'workshop', 'books', 'family', 'heroes', 'ideas', 'journey'],
    welcome: { title: 'Where shall we go first?', text: 'Follow Raven to music, stories and places to play.', first: 'music' } },
  { key: 'garden', host: 'raven.malign.me', name: 'Garden', home: 'https://malign.tech/garden/', view: 'kids', mail: 'info@malign.me',
    stops: ['garden', 'animals', 'music', 'books', 'family', 'talk', 'ideas', 'journey'],
    welcome: { title: 'Who shall we visit first?', text: 'Visit an animal, find a little book or listen to a tune.', first: 'animals' } },
  { key: 'workshop', host: 'raven.malign.tech', name: 'Workshop', home: 'https://malign.tech/', view: 'teens', mail: 'info@malign.tech',
    stops: ['workshop', 'puzzles', 'music', 'family', 'talk', 'heroes', 'ideas', 'journey'],
    welcome: { title: 'What shall we try first?', text: 'Find a puzzle, try an experiment or explore patterns in music.', first: 'puzzles' } },
  { key: 'ideas', host: 'raven.malign.shop', name: 'Idea box', home: 'https://malign.shop/', view: '', mail: 'info@malign.shop',
    stops: ['ideas', 'garden', 'workshop', 'books', 'music', 'heroes', 'family', 'journey'],
    welcome: { title: 'What shall we make first?', text: 'Find an idea for something to draw, read or share together.', first: 'ideas' } },
  { key: 'adults', host: 'raven.gameoflife.digital', name: 'Game', home: 'https://gameoflife.digital/', view: 'adults', stops: grown,
    welcome: { title: 'How it all fits together', text: 'Explore how the game, its community and the DAO fit together.', first: 'guide' } },
  { key: 'seniors', host: 'crypto.gameoflife.digital', name: 'Large print', home: 'https://gameoflife.digital/?slow=1', view: 'adults', stops: grown,
    welcome: { title: 'One stop at a time', text: 'Read the same guide in larger type, one stop at a time.', first: 'guide' } }
];

// The same eight stops, sorted by what a visitor came to do.
const shelves = [
  { name: 'Play', stops: ['garden', 'workshop', 'puzzles', 'animals'] },
  { name: 'Listen, read and make', stops: ['music', 'books', 'ideas'] },
  { name: 'Together', stops: ['family', 'talk', 'heroes', 'journey'] },
  { name: 'Learn the game', stops: ['guide', 'pip'] },
  { name: 'Decide together', stops: ['dao', 'review', 'community'] },
  { name: 'Wallets and the chain', stops: ['wallets', 'testnet', 'bridge'] }
];
/** @param {Site} site */
export function shelvesFor(site) {
  const own = shelves.map(({ name, stops }) => ({ name, stops: stops.filter(key => site.stops.includes(key)) }))
    .filter(shelf => shelf.stops.length);
  if (own.flatMap(shelf => shelf.stops).length !== site.stops.length) throw Error('Give every Raven stop one shelf.');
  return own;
}

/** @param {Site} site @param {string} page */
export const mars = (site, page) => (page === 'muses' ? 'https://malign.me/makers/' : 'https://malign.io/') + page + '.html' + (site.key === 'seniors' ? '?slow=1' : '') + (site.view ? '#view-' + site.view : '');
/** @param {Site} site */
export function otherMaps(site) {
  // A young visitor can always return to the shared, all-ages map.
  if (site.key === 'garden' || site.key === 'workshop') return [sites[0]];
  if (site.key === 'adults' || site.key === 'seniors') return [sites[0], sites[site.key === 'seniors' ? 4 : 5]];
  return sites.slice(0, 4).filter(other => site !== other);
}

/** @typedef {{name:string, question:string, line:string, activity:string, action:string, href:string, icon?:string}} Stop */
/** @param {Site} site @param {string} key @returns {Stop} */
export function stopFor(site, key) {
  const teen = site.view === 'teens', child = site.view === 'kids';
  const slow = site.key === 'seniors' ? '?slow=1' : '';
  const game = 'https://gameoflife.digital/';
  const wiki = game + 'wiki.html' + slow + '#';
  const council = game + 'dao.html' + slow + '#';
  /** @type {Record<string, Stop>} */
  const cards = {
    music: {
      name: 'Music', question: 'What does a world sound like?',
      line: 'Pip reads a tiny board from left to right. Each bright square plays a note. When the board changes, so does the tune.',
      activity: 'Choose Pip’s lullaby. Can you hear three notes turn into one chord?',
      action: 'Choose a tune', href: mars(site, 'music')
    },
    garden: {
      name: 'Garden', question: 'Can three seeds dance?',
      line: 'Draw three green squares in a row. Wake them up and watch which ones move. This little pattern is called a blinker.',
      activity: 'Try one more step. When does your first picture come back?',
      action: 'Plant a pattern', href: 'https://malign.tech/garden/'
    },
    animals: {
      name: 'Animals', question: 'Which seed will you plant?',
      line: 'Twelve animals brought a seed to the garden. Each seed starts a different little world.',
      activity: 'Pick two animals. Which world changes more after one step?',
      action: 'Meet the animals', href: 'https://malign.tech/garden/#seeds-title'
    },
    workshop: {
      name: 'Workshop', question: 'Can a pattern travel?',
      line: 'Five squares can make a glider. The squares light up and go dark, yet their shape seems to move across the board.',
      activity: 'Take four steps. Look for the first shape one square further along.',
      action: 'Try the workshop', href: 'https://malign.tech/'
    },
    puzzles: {
      name: 'Puzzles', question: 'Can you solve a station?',
      line: 'There are twelve stops on the way to Earth. Choose an animal and use its riddle to make a pattern.',
      activity: 'Draw your first guess before looking at the hint. Change just one square and check again.',
      action: 'Pick a puzzle', href: 'https://malign.tech/#stations-title'
    },
    books: {
      name: 'Books', question: 'What would Pip pack for Earth?',
      line: 'Pip’s little book has room for pictures, songs and new stories. Choose a language and read a page together.',
      activity: 'Pause before you turn the page. What do you think Pip will find?',
      action: 'Find a little book', href: 'https://malign.me/pip-books.html'
    },
    family: {
      name: 'Family', question: 'Who gets the next heart?',
      line: 'Two guardians and one little friend make a team. Give each a turn to share a heart and a turn to receive one.',
      activity: 'Think of a small kindness you could offer someone today.',
      action: 'Play together', href: mars(site, 'family')
    },
    talk: {
      name: 'Talk', question: 'What would you ask Pip?',
      line: 'The talk corner gives you a question to take to someone nearby. You can talk, draw or act out the answer.',
      activity: 'Trade places. Can you tell the other person’s idea in your own words?',
      action: 'Find a question', href: teen ? 'https://malign.tech/teens-talk.html' : 'https://malign.me/kids-talk.html'
    },
    heroes: {
      name: 'Heroes', question: 'Who helped you see further?',
      line: 'Seven dedications, seven pictures made of cells. Each is a thank-you from the author. A dedication carries no endorsement.',
      activity: 'Pick a symbol. What would you draw for someone who helped you?',
      action: 'Visit Unsung Heroes', href: mars(site, 'heroes')
    },
    ideas: {
      name: 'Ideas', question: 'What could a square become?',
      line: 'A postcard can begin with a single dot. Add a few neighbours and see if a flower, a rocket or a tiny friend appears.',
      activity: 'Make a card for someone nearby. Show it to them on the screen.',
      action: child || teen ? 'Draw an idea' : 'Choose an idea box',
      href: child ? 'https://shop.malign.me/' : teen ? 'https://shop.malign.tech/' : 'https://malign.shop/'
    },
    journey: {
      name: 'Journey', question: 'How far has Pip flown?',
      line: 'Twelve animals mark the road from Mars. Each one has a small piece of the story and a job to do.',
      activity: 'Find the animal at the current stop. Which one comes next?',
      action: 'Follow the roadmap', href: 'roadmap.html'
    },
    wallets: {
      name: 'Wallets', question: 'Who holds the key?',
      line: 'You can play locally without connecting anything. A public wallet address can be visible forever. A sign-in request and a transfer are different actions.',
      activity: 'Keep recovery words offline. Pip will never ask you for them.',
      action: 'Read about privacy', href: wiki + 'privacy'
    },
    testnet: {
      name: 'Testnet', question: 'What can we rehearse?',
      line: 'A test network lets people try the rules with practice units. The first rehearsals use invented records on a local computer.',
      activity: 'Can two readers looking at the same block agree on who may vote?',
      action: 'Meet the validators', href: council + 'validators'
    },
    bridge: {
      name: 'Bridge', question: 'Where is the last dukát?',
      line: 'Imagine ten units set aside at home. Nine appear elsewhere. A quarter is waiting to go out and three quarters are waiting to return.',
      activity: 'Nine plus a quarter plus three quarters makes ten. This is a paper exercise. No bridge is open.',
      action: 'Read about the dukát', href: wiki + 'dukat'
    },
    dao: {
      name: 'DAO', question: 'Who decides?',
      line: 'The draft Charter gives each eligible adult member one vote. A bigger wallet or a higher game score brings no extra voice.',
      activity: 'A proposal asks for larger captions. Who could bring it forward? Who decides the result?',
      action: 'Explore the Charter', href: council + 'constitution'
    },
    review: {
      name: 'DAO review', question: 'When is a vote enough?',
      line: 'Imagine 200 eligible members. Twelve say yes, eight say no and two abstain. That is 11% turnout, with 12 of 20 decisive votes in favour.',
      activity: 'A vote is one step. The approved text, waiting period and exact release still need separate checks.',
      action: 'Explore the Senate', href: council + 'senate', icon: 'review'
    },
    community: {
      name: 'Community', question: 'How can a small idea help?',
      line: 'Think of one moment when a screen was hard to use. Describe what you expected and how you would know the change worked.',
      activity: 'Start with the example conversations. Keep names and contact details private.',
      action: 'See the community preview', href: game + 'community.html' + slow, icon: 'talk'
    },
    pip: {
      name: 'Pip’s lab', question: 'Can Pip remember a question?',
      line: 'Pip’s first five questions form a circle. A small offline experiment learns the reviewed words and which question to suggest next.',
      activity: 'Start with “What’s your name?” and imagine the next four questions. The experiment uses no visitor conversations.',
      action: 'Read common questions', href: wiki + 'faq'
    },
    guide: {
      name: 'Guide', question: 'Where do I begin?',
      line: 'Start with three rules, a handful of cells and a guess. Each generation grows from the one before it. What will your world do next?',
      activity: 'Read about a round, then try it at your own pace. The map will be here when you return.',
      action: 'Read the game guide', href: wiki + 'game', icon: 'books'
    }
  };
  if (!site.stops.includes(key) || !Object.hasOwn(cards, key)) throw Error('Unknown Raven stop.');
  return cards[key];
}
