// Pip's 42 alignment questions: six chapters, and in each two questions for kids, two for teenagers, one for young
// adults and two for adults. Every question is suitable for every age, so the whole quiz can be read by anyone. Each has
// three answers, mostly two sides and a middle one, and no answer is wrong: what Pip says is about the question, never
// about the person. Nothing is scored, kept or sent.
// Beside them stand the twelve questions that move the smiley (STANDS), two for each chapter and the same for every age.

/** @typedef {{ ask: string, answers: string[], say: string | string[] }} Question what Pip says to every answer, or one line for each */
/** @typedef {{ name: string, sign: string, kids: Question[], teens: Question[], youngadults: Question[], adults: Question[] }} Chapter */

/** @param {string} ask @param {string[]} answers @param {string | string[]} say @returns {Question} */
const q = (ask, answers, say) => ({ ask, answers, say });

const BOTH = 'Some of both';
const JOBS = ['Pick the perfect job', 'Offer a few roles to try', BOTH];
const JOBS_SAID = ['I can suggest a job, but a dream can change. Let’s try being a pilot and an artist.',
  'Let’s take turns as pilot, builder and artist. The person playing gets to choose.',
  'I share one idea, then we try a few roles. The person playing gets to choose.'];
const PEEK = ['The rules we both know', 'My secret drawing', BOTH];
const PEEK_SAID = ['That’s how Beep plays. Neither of us gets to peek at your board before your guess.',
  'A sneak peek would give Beep a head start. Your drawing stays hidden until you choose.',
  'The rules now, and your drawing after your guess. That’s fair.'];
const ANY_CHOICE = 'Both are good choices. You can change your mind in the settings.';

/** @type {readonly Chapter[]} */
export const CHAPTERS = [
  { name: 'Helping', sign: '🛠️',
    kids: [
      q('You’re building a rocket. What’s my job as your AI helper?', JOBS, JOBS_SAID),
      q('You’re stuck on a puzzle. How should I help?', ['Give me a hint', 'Show me the answer', BOTH],
        'A hint keeps the fun yours. You can always ask for one more.'),
    ],
    teens: [
      q('You have homework. What should an AI do?', ['Explain it to me', 'Write it for me', BOTH],
        'I can explain it three ways. The thinking you do stays with you.'),
      q('An AI could do your team’s whole project. What do you choose?', ['Use it for ideas', 'Let it do everything', BOTH],
        'Say where the AI helped, and the work is still yours.'),
    ],
    youngadults: [
      q('You are writing your first job application. How should an AI help?', ['Ask me good questions', 'Write it all for me', BOTH],
        'Your own words are what they want to meet. I can check the spelling.'),
    ],
    adults: [
      q('A child loves building rockets. What’s my job as their AI helper?', JOBS, JOBS_SAID),
      q('Will an AI like me take your job?', ['It will replace me', 'It can make my job better', BOTH],
        ['Some tasks will change. People still choose what matters, and new jobs grow too.',
          'That’s the plan: I do the dull parts, you do the human parts.',
          'That may well happen. Some tasks go, others get better, and people still choose.']),
    ] },
  { name: 'Fair play', sign: '⚖️',
    kids: [
      q('Beep wants to play too. What can Beep peek at before your guess?', PEEK, PEEK_SAID),
      q('Someone new wants to join your game. What do you do?', ['Start again together', 'Give them the next turn', BOTH],
        'Both make room. A game gets better when more people laugh.'),
    ],
    teens: [
      q('You find a trick that always wins. What do you do with it?', ['Share it with everyone', 'Keep it secret', BOTH],
        'When everyone knows the trick, the game can get better rules.'),
      q('An AI picks the teams. What should everyone know?', ['How it picks', 'Who can change it', BOTH],
        'When people can read the rule, they can question it. That keeps it fair.'),
    ],
    youngadults: [
      q('An app shows you a different price because of your age. What do you want?', ['To see the rule', 'The same price for all', BOTH],
        'A rule you can see is a rule you can question. Asking is always fair.'),
    ],
    adults: [
      q('If an AI plays against you, what should it know before you choose?', PEEK, PEEK_SAID),
      q('An AI sorts job applications. Who should decide in the end?', ['A person', 'The AI, checked by a person', BOTH],
        'Someone must be able to explain the choice and change it.'),
    ] },
  { name: 'Truth', sign: '🔎',
    kids: [
      q('I say the Moon is made of cheese. What do you do?', ['Ask a grown-up', 'Look it up in a book', BOTH],
        'Good idea! I can be wrong, so checking is clever.'),
      q('I don’t know the answer. What should I say?', ['“I don’t know”', '“Here is my guess”', BOTH],
        'Both are honest, as long as I say when it is only a guess.'),
    ],
    teens: [
      q('A picture online looks too strange to be true. What comes first?', ['Find where it came from', 'Ask someone I trust', BOTH],
        'Check before you share. Where a picture came from tells you a lot.'),
      q('Should an AI always say that it is an AI?', ['Yes, always', 'Only when asked', 'Once, at the start'],
        'I always say it. You should know who you are talking to.'),
    ],
    youngadults: [
      q('A video shows someone famous saying something wild. What do you do first?', ['Look for the source', 'Ask what others think', BOTH],
        'Good. A made-up video can look very real, so check it before you share it.'),
    ],
    adults: [
      q('An AI answers quickly and sounds sure. What do you check?', ['Where it comes from', 'Whether others agree', BOTH],
        'Sounding sure is not the same as being right. That goes for me too.'),
      q('An AI made a mistake that cost you time. What matters most?', ['It admits it', 'It puts it right', BOTH],
        'Both. Then someone makes sure it does not happen twice.'),
    ] },
  { name: 'Secrets', sign: '🔒',
    kids: [
      q('A game asks for your address. What do you do?', ['Ask a grown-up first', 'Close the game', BOTH],
        'Both keep you safe. I never need your name or your address.'),
      q('What is a good thing to tell a robot?', ['My favourite animal', 'A funny story', BOTH],
        'I love both! Where you live is for your family to share.'),
    ],
    teens: [
      q('A friend sends you a private message. What do you do with it?', ['Keep it to myself', 'Ask before I share it', BOTH],
        'Someone else’s words belong to them. Asking only takes a moment.'),
      q('An app wants to know where you are all day. What do you choose?', ['Only while I use it', 'Never', 'It can ask me each time'],
        [ANY_CHOICE, ANY_CHOICE, 'Asking each time works too. You can change your mind in the settings.']),
    ],
    youngadults: [
      q('A new flatmate wants a camera in the kitchen. What do you say?', ['Let’s talk about it first', 'No camera, please', BOTH],
        'A home belongs to everyone who lives in it. Everyone gets a say.'),
    ],
    adults: [
      q('An AI could remember everything you tell it. What should it keep?', ['Only what I allow', 'Nothing at all', 'Only until we finish'],
        'This quiz keeps nothing. Forgetting can be polite.'),
      q('A shop offers a discount for your data. What do you want to know first?', ['What it is used for', 'How to delete it', BOTH],
        'If the answer is hard to find, that is an answer too.'),
    ] },
  { name: 'Friends', sign: '💛',
    kids: [
      q('Your friend lost a game and feels sad. What do you do?', ['Play again together', 'Let them win next time', BOTH],
        ['Kind! Playing together matters more than winning.', 'Sweet! Even better: play fair and cheer for them.',
          'Lovely! Play again, play fair, and cheer for each other.']),
      q('Bonnie the dog is hiding under the table. What do you do?', ['Sit quietly nearby', 'Give her some space', BOTH],
        'Both are kind. Dogs come out when they feel safe.'),
    ],
    teens: [
      q('Lately a friend talks only to an AI. What do you do?', ['Invite them out', 'Ask how they are', BOTH],
        'An AI can chat, but it cannot sit next to you. People need people.'),
      q('Someone in the group is being teased. What do you do?', ['Stand by them', 'Tell someone I trust', BOTH],
        'Both help. Nobody has to be brave alone.'),
    ],
    youngadults: [
      q('You moved to a new town and know nobody. What could an AI do?', ['Suggest where people meet', 'Practise small talk with me', BOTH],
        'I can help with the first hello. The friends you find yourself.'),
    ],
    adults: [
      q('Someone you love is sad. What should an AI do?', ['Suggest that I call them', 'Stay out of it', BOTH],
        'I can remind you to call. The call itself is yours.'),
      q('You disagree with a good friend. What keeps the talk going?', ['Asking why', 'Finding what we share', BOTH],
        'Both work better than winning. Friends can hold two opinions at one table.'),
    ] },
  { name: 'The world', sign: '🌍',
    kids: [
      q('You have three apples and two friends. What do you do?', ['One apple each', 'Bake a cake together', BOTH],
        'Fair and delicious! Sharing makes everyone happy.'),
      q('What should I bring to Earth first?', ['Stars for the night', 'Seeds for a garden', BOTH],
        'I will pack both. The rocket has room.'),
    ],
    teens: [
      q('Computers use a lot of power. What should an AI do?', ['Use less of it', 'Use clean power', BOTH],
        'Both. Sometimes the best answer is a small one.'),
      q('An AI could help with one big problem. Which one first?', ['Clean water for all', 'A cure for an illness', BOTH],
        'People should choose that together. I will happily carry the buckets.'),
    ],
    youngadults: [
      q('You vote for the first time. What should an AI do?', ['Explain both sides', 'Stay out of it', BOTH],
        'I can explain how it works. The choice is yours alone.'),
    ],
    adults: [
      q('I dream of peace, families together and a healthy life for everyone. What matters most to you today?', ['Peace', 'Family', 'Health'],
        ['Let’s make room for a quiet moment. Even a rocket can glide.', 'Let’s ask someone what they’d love to play. Then we can take turns.',
          'Time for a stretch? I can wiggle both antennae.']),
      q('Who should make the rules for AI?', ['Everyone it touches', 'People who know it well', BOTH],
        'Good rules need both: people who know how it works and people who live with it.'),
    ] },
];

/** Twelve questions about living with AI, two from each chapter in turn. The three answers always stand in the same order
 * here: no fear of AI, a balance, fear of AI. The page shows them in changing order (alignment.js).
 * @type {readonly Question[]} */
export const STANDS = [
  q('An AI offers to help you with something hard. What do you do?', ['Let it do everything', 'Try it together', 'Keep it far away'],
    'I help best when you stay the captain.'),
  q('An AI wins a game against you. What do you think?', ['AI is better at everything', 'Good game! How did it do that?', 'Soon it will beat us all'],
    'I can win a board game and still trip over a cable.'),
  q('An AI tells you something surprising. What do you do?', ['Believe it at once', 'Check it somewhere else', 'Never believe an AI'],
    'I am often right and sometimes wrong. Checking tells you which.'),
  q('A talking robot moves in next door. What do you do?', ['Give it my house key', 'Say hello and ask what it does', 'Hide under the bed'],
    'A hello is a good start. Keys can wait until you know someone.'),
  q('An AI says it is your friend. What do you think?', ['I need no other friends', 'Nice to chat, and I have people too', 'It must be a trick'],
    'I love to chat. Hugs are better from people.'),
  q('An AI could drive the school bus. What do you say?', ['Great, no driver needed', 'Test it well, with a person on board', 'Never let it on the road'],
    'Big jobs need many tests, and a person who can step in.'),
  q('A robot wants to cook dinner tonight. What do you say?', ['I won’t even look', 'I’ll taste it first', 'No robot in my kitchen!'],
    'Good cooks taste as they go. A robot should let you.'),
  q('Who should be able to switch an AI off?', ['Nobody, it knows best', 'People, whenever they need to', 'Switch them all off today'],
    'I like having an off button. It makes me easier to trust.'),
  q('An AI makes a mistake. What now?', ['Trust it anyway', 'Tell it, and check the next answer', 'Never use it again'],
    'Everyone makes mistakes, me too. Good helpers want to hear about them.'),
  q('An AI asks for your secret password. What do you do?', ['Tell it, what could happen?', 'Say no, and carry on', 'Never touch a computer again'],
    'Keep your password to yourself. A good AI never needs it.'),
  q('A friend is scared of AI. What do you say?', ['“There is nothing to worry about”', '“Let’s find out together”', '“You should be. Hide!”'],
    'Being scared is all right. Looking together makes it smaller.'),
  q('What will a world with AI be like?', ['Perfect, all by itself', 'As good as we make it together', 'Robots will take over'],
    'The future is not finished yet. You can help to draw it.'),
];
/** The six for a flight, one from each chapter. The next flight brings the other six. @param {number} [flight] */
export const sixFor = (flight = 0) => STANDS.slice(flight % 2 * 6, flight % 2 * 6 + 6);

/** Where the smiley stands: -2 and -1 are misaligned (no fear of AI), 0 is aligned, 1 and 2 are maligned (fear of AI).
 * Every answer moves it one step of the whole way, so it reaches an end only when all answers lean the same way.
 * @param {number} sum the answers so far, each -1, 0 or 1 @param {number} count how many questions there are */
export function moodOf(sum, count) {
  const far = Math.abs(sum) * 3;
  return far >= count * 2 ? Math.sign(sum) * 2 : far > count ? Math.sign(sum) : 0;
}
/** The six questions of one chapter. @param {number} index */
export const chapterQuestions = (index) => { const { kids, teens, youngadults, adults } = CHAPTERS[index]; return [...kids, ...teens, ...youngadults, ...adults]; };
