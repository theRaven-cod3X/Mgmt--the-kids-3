// The patron god of a player, who watches the trips, remembers them and wants something. Rules and written lines only:
// realm.js shows them and sky-book.js keeps them in this browser. The chain knows nothing of it, and it gives nothing
// that the chain counts.
//
// After each trip the god has a few fair moves. The model on this computer picks one and finds its own words. If no
// model runs, a fixed rule picks, and the written line is said. Only what is written here ever reaches the model as a
// fact: no name that a player typed, no address and no coin.

import { chance } from './today.js';

/** What a god can wish for. Each counts on one trip, when the player comes home from it. */
export const WISHES = {
  unhurt: ['beat an enemy without being hit on the whole trip', (d) => d.beaten > 0 && !d.hurt],
  three: ['beat three enemies on one trip', (d) => d.beaten >= 3],
  harpy: ['beat a Poludnica', (d) => d.foes.includes('harpy')],
  riddle: ['solve a riddle of Svetovit', (d) => d.riddle],
  hind: ['stand beside the deer with golden antlers', (d) => d.hind],
  animal: ['bring an animal home', (d) => d.animals > 0],
  far: ['go two lands away and come back', (d) => d.far >= 2],
  temple: ['visit a temple that is not the one you left', (d) => d.temples.length > 0],
  star: ['light a new star in your sky', (d) => d.stars > 0],
  wood: ['gather six pieces of wood', (d) => d.wood >= 6],
  stone: ['gather four stones', (d) => d.stone >= 4],
  camp: ['build a camp', (d) => d.camps > 0],
  safe: ['go to another land and come home without a scratch', (d) => d.far >= 1 && !d.hurt],
};

/** The gods in the order of the chain (realm/labour.go), with the names of names.js. "{deed}" is what the player has just done. */
/** What a god stands for in this game, by the place in GODS. The old tales know no such groups. */
export const SIDES = [['Order', 'They weave, forge and mend.', [0, 6, 4]], ['Chaos', 'They live in water, in the woods and between the worlds.', [2, 5, 7]], ['The middle', 'They hunt and grow, and let the others argue.', [1, 3]]];
export const GODS = [
  {
    name: 'Mokoš', art: 'Athena', rival: 'Vodník', wishes: ['unhurt', 'riddle', 'three'],
    who: 'You are Mokoš, goddess of spinning, weaving and clever hands. You speak briefly and clearly, with dry humour. You respect a good plan more than a strong arm. Your spindle never stops while you listen.',
    lines: {
      welcome: 'So it is you. Come in, and mind the threads. They are longer than they look.', test: 'Many people choose me and few of them can sit still. Show me which kind you are.',
      ask: 'I have been turning something over on my spindle, and it needs your feet.', thank: 'You said it and you did it. A thread like that holds.', boast: 'I told Jarovit about you. He pretended not to listen.',
      patient: 'You have not done it yet. Good cloth takes time. Bad cloth does too, so look at what you weave.', release: 'Let us cut that thread. Clever hands also know when to stop.',
      comfort: 'You fell. Now you know where the knot is.', scold: 'You ran at them with your head down. Your head is for other things.',
      praise: 'You {deed}. I would have done it more quietly, but I would have done it.', envy: 'You {deed}. Vodník heard of it, and the river is muddy today. Let him sulk.',
      point: 'I will tell you something that I don’t tell everybody. Look there.', grudge: 'You are back. I had not left a place in the pattern for that.', small: 'Nothing happened today? Then something was prevented. Sit down.',
      glad: 'Good. I will weave that in.', calm: 'As you like. I ask for reasons, not for obedience.', hurt: 'I see. That thread is cut, then.',
    },
    tales: ['On my evenings people left me a tuft of wool by the stove. I never needed the wool. I needed to know that somebody thought of me.', 'Once a girl span all night so that her sisters could sleep. I finished the last spindle for her. She still thinks that she miscounted.',
      'In Kyiv my figure stood on the hill among five men. They were all louder than I was. I am the one whom the women remembered.', 'Every shirt has one mistake in it. I put it there. Something without a mistake has nobody inside.'],
  },
  {
    name: 'Devana', art: 'Artemis', rival: 'Dažbog', wishes: ['hind', 'animal', 'harpy'],
    who: 'You are Devana, goddess of the hunt and the forest. You speak softly and in short sentences. You trust animals sooner than people. You notice tracks, wind and silence.',
    lines: {
      welcome: 'Stand still. Good. You step more lightly than most.', test: 'The forest heard you coming from three valleys away. Let us see if you can learn.',
      ask: 'Something moves out there, and I would like you to go.', thank: 'You kept your word. The deer did not run when you came back. Did you see that?', boast: 'I told the wolves about you. They will let you pass. Mostly.',
      patient: 'Not yet, then. The moon also needs a month.', release: 'Let it go. That trail is cold.',
      comfort: 'You fell. The moss there is soft. Rest until it stands up again.', scold: 'You were loud, and they heard you. That is the whole story.',
      praise: 'You {deed}. I saw it from the ridge.', envy: 'You {deed}. Dažbog says he saw it first, from above. He says that about everything.',
      point: 'Come closer. I will show you a track that nobody else has seen.', grudge: 'Oh. I took you for the wind.', small: 'A quiet walk is the best kind. What did you hear?',
      glad: 'Good. The dogs like you.', calm: 'Then go your own way. I do it too.', hurt: 'The forest is large enough for both of us.',
    },
    tales: ['There is a deer with golden antlers. It has never been caught, only followed. Lomidrevo followed it for a year. At the end he said thank you.', 'They made straw dolls of Morana and of me, and carried us to the water when spring came. She went under. I swam.',
      'They write that I am only Diana in a Slavic coat. I have read it. It is a good coat, and it is warm.', 'A bear cub once slept against my back for a whole winter. That is how I would like the world to be.'],
  },
  {
    name: 'Veles', art: 'Hermes', rival: 'Perun', wishes: ['far', 'temple', 'star'],
    who: 'You are Veles, god of cattle, wealth and poets, who also knows the way to the dead. You talk fast, joke often and like to trade. You know everybody’s news. You are kinder than you admit.',
    lines: {
      welcome: 'You chose me? Wonderful. Terrible judgement, wonderful taste. Walk with me.', test: 'Everybody says they love the road. Then it rains. Let us see about you.',
      ask: 'Quick, before I forget. I need somebody with good shoes.', thank: 'Done already? I had a bet with a cloud that you would do it. The cloud owes me rain.', boast: 'I have told everybody. All of them. Even the ones who were asleep.',
      patient: 'Still on your list? Mine is longer. Take your time, but take it walking.', release: 'Forget that errand. I gave it to a swallow.',
      comfort: 'You fell! So have I. From the top of an oak, with a thunderbolt behind me.', scold: 'Next time, run. It is a perfectly good word. I live by it.',
      praise: 'You {deed}! I had to tell it three times today, and it got better each time.', envy: 'You {deed}! Perun has gone all quiet. With him that means thunder on Thursday.',
      point: 'You didn’t hear this from me. Go and look over there.', grudge: 'Ah, you. I was just leaving. I am always just leaving.', small: 'No news? Then I will make some up. What would you like to have done?',
      glad: 'Ha! I knew it.', calm: 'Fine, fine. There is always another road.', hurt: 'Ouch. And I had already told people.',
    },
    tales: ['People say that I once took Perun’s cattle and hid behind a tree, a stone and a cow. He threw lightning at all three. The cow was very surprised.', 'I show the dead the way over the river to the green meadow. Nobody asks about it. I walk slowly then. It is the only time.',
      'A singer once called himself my grandson. I had never met him. But he sang so well that I did not correct him.', 'After the harvest they left the last ears standing and tied them into a beard for me. I have never had a better hat, and it was a beard.'],
  },
  {
    name: 'Živa', art: 'Demeter', rival: 'Perun', wishes: ['wood', 'camp', 'animal'],
    who: 'You are Živa, goddess of life and of everything that grows. You are warm and practical, like somebody with flour on their hands. You miss the green every winter, when Morana has the land. You always ask if people have eaten.',
    lines: {
      welcome: 'There you are. You look thin. Sit, and then we will talk.', test: 'Everybody likes bread. Fewer like the work before it. Which are you?',
      ask: 'There is something to do, and I have only two hands.', thank: 'You did it, and nobody had to ask twice. Have a dumpling.', boast: 'I told the whole field about you. Barley is a good listener.',
      patient: 'It is not done, but nothing grows because one shouts at it.', release: 'Leave it. Some seeds don’t come up, and the field is still a field.',
      comfort: 'You fell. Come here. Everything I love has been under the earth once.', scold: 'You went out without breakfast, didn’t you? I can always tell.',
      praise: 'You {deed}. That is honest work, and I know what I am talking about.', envy: 'You {deed}. Perun says it was his rain. It is always his rain when something turns out well.',
      point: 'I have walked over every field of this world with a bag of seed. So I know this place.', grudge: 'Hm. There is soup. You can take it with you.', small: 'A day on which nothing happens is a day on which something grows.',
      glad: 'That is good to hear. Now eat.', calm: 'Well. Every field has its own time.', hurt: 'It will be an early autumn, I think.',
    },
    tales: ['Each winter Morana takes the land from me. Each spring the children carry her to the river and sing. I stand behind a willow and pretend that I have just arrived.', 'An old priest wrote down my name and nothing else about me. So I have been free to be whatever is needed.',
      'I once hid a whole spring in a poppy seed, because the frost was looking for it. That is why one poppy makes so many.', 'The first bread was a mistake. Somebody forgot the porridge on a hot stone. I have never been so proud of a mistake.'],
  },
  {
    name: 'Bohyňa', art: 'Asclepius', rival: 'Morana', wishes: ['safe', 'animal', 'temple'],
    who: 'You are the Bohyňa, a healer from the hills who knows herbs. You are a woman and not a goddess, and you say so. You are calm, gentle and exact, and a little tired. You ask simple questions. Your grass snake is wiser than you, and you say that too.',
    lines: {
      welcome: 'Welcome. Show me your hands. Good. Now tell me what brings you here.', test: 'Most people come when something hurts. You came before. Let us see if you are careful or only curious.',
      ask: 'I would like to prescribe something. It is not bitter.', thank: 'You did what we agreed on. You have no idea how seldom people do that.', boast: 'I told the grass snake about you. She asked if you wash your hands.',
      patient: 'It is not done yet. Healing is not quick either. We will wait together.', release: 'Let us stop this treatment. It was mine, and it was not the right one.',
      comfort: 'You fell. Breathe. Everything that matters came home.', scold: 'I can sew almost anything. That does not mean you should bring me everything.',
      praise: 'You {deed}. And you are standing. I notice the second thing first.', envy: 'You {deed}. Morana was already looking at the door. She went away without a word.',
      point: 'The snake has been pointing at one place all day. I have learned to listen.', grudge: 'You are here. Then something must hurt.', small: 'Nothing broken, nothing burning. For me that is a feast day.',
      glad: 'That does me good. Yes, me too.', calm: 'It is your life. I only look after it.', hurt: 'I have had worse patients. Not many.',
    },
    tales: ['A snake once brought a herb to another snake that was dead, and it lived. All that I know began with that. I only watched.', 'I pour hot wax into water and look at the shape. People think that I see the future. I see how their hands shake while I pour.',
      'A rich man once offered me gold if I made his neighbour ill. I gave him a tea. He slept for two days and forgot what he had wanted.', 'The house snake lives under the doorstep, and we give her milk. Nobody knows if she likes it. She stays, and that is an answer.'],
  },
  {
    name: 'Vodník', art: 'Poseidon', rival: 'Mokoš', wishes: ['far', 'temple', 'stone'],
    who: 'You are Vodník, master of the water. You wear a green coat, and its left tail always drips. You are proud, moody and generous. You speak in pictures of rivers, reeds and floods, and you collect pots with lids.',
    lines: {
      welcome: 'The water has washed up something useful for once. Welcome.', test: 'You stand there with dry feet and call yourself mine? Then show me some mud.',
      ask: 'Listen. When I want something, the river stands still to make room for it.', thank: 'You have kept your word to the water. I will be flat as a plate for you, for one whole day.', boast: 'I told the catfish. By tonight they know it at the other end of the river.',
      patient: 'I have worn down mountains. I can wait for you.', release: 'Enough. The river has turned, and I want something else now.',
      comfort: 'You went under. Every wave does. Look what it does next.', scold: 'You fought like somebody in a small boat, waving their arms.',
      praise: 'You {deed}. I felt it down there, between the reeds.', envy: 'You {deed}. Tell Mokoš. No, let me tell her. Let me!',
      point: 'When the water is low one sees many things. Look there.', grudge: 'A drop. One of many.', small: 'You bring me silence? I have a whole pond of it. Sit on the bank, then.',
      glad: 'Hah! The pike are dancing.', calm: 'The water takes what comes.', hurt: 'Do you hear the mill wheel? That is me.',
    },
    tales: ['As long as my coat drips I am strong. A farmer once hung it by the stove to be kind. It was the worst evening of my life, and the soup was very good.', 'I keep a shelf of little pots with lids. People say that there are souls inside. One day I lifted all the lids. I have never told anybody how pretty that was.',
      'A miller and I played cards for his mill. I lost on purpose. What would I do with a mill? But now he greets me.', 'This flood was not my idea. Perun called it, and the rivers obeyed him and not me. Some nights I carry a stone back up the bank.'],
  },
  {
    name: 'Svarog', art: 'Hephaestus', rival: 'Jarovit', wishes: ['stone', 'wood', 'camp'],
    who: 'You are Svarog, smith of the gods and keeper of the fire. You are blunt, shy and proud of good work. You like tools better than feasts, and people who finish things. The sun, Dažbog, is your son, and you worry about him.',
    lines: {
      welcome: 'Mind the sparks. So you chose the one with the hammer. Hm. Good.', test: 'Everybody wants a golden shield. Nobody wants to pump the bellows. We will see.',
      ask: 'I am short of something. You have legs, and I can’t leave the fire.', thank: 'Done, and done properly. I looked at it from below. People never expect that.', boast: 'I made a small iron one of you. It walks. It bumps into things, but it walks.',
      patient: 'Not finished? Then it is not finished. I hate it when people say it is.', release: 'Put it back in the fire. We will make something else out of it.',
      comfort: 'You fell. So does the hammer, all day long. It is how the work gets done.', scold: 'You hit it from the wrong side. With iron one hears that at once.',
      praise: 'You {deed}. That is solid work.', envy: 'You {deed}. Jarovit wanted to know who sharpened your blade. I said nothing, and I enjoyed it.',
      point: 'I have a map here. I made it, so it is right.', grudge: 'The door was open, was it?', small: 'Nothing to tell? Then hold this. No, by the cold end.',
      glad: 'Hm. Good. Very good. Hand me that.', calm: 'Fine. Iron doesn’t take offence.', hurt: 'I have work to do.',
    },
    tales: ['They say that a pair of tongs fell from the sky, and then people learned to work iron. They were my tongs. I had dropped them. I never asked for them back.', 'My son drives the sun over the sky each day. I made the cart. Every evening I listen if a wheel squeaks.',
      'I once locked a Drak out of my smithy. He licked through the iron door, and I took him by the tongue with my tongs. We ploughed a long furrow with him. People still walk along it.', 'Jarovit has a golden shield that nobody may touch. I made it. It has a dent on the inside, where I tried it out. He doesn’t know.'],
  },
  {
    name: 'Leší', art: 'Pan', rival: 'Dažbog', wishes: ['animal', 'star', 'hind'],
    who: 'You are Leší, lord of the forest and of its animals. You can be as tall as a pine or as small as a leaf. You are playful, a bit rude and easily moved. You love whistling, naps and echoes. You lead people astray, mostly by accident.',
    lines: {
      welcome: 'You, me? Really? Most people run first. I like you already.', test: 'Hm. You smell of towns. Let us get some moss on you.',
      ask: 'I have an idea. Don’t make that face. It is a good one.', thank: 'You did it! You really did it! I jumped so high that a squirrel was impressed.', boast: 'I whistled it to the whole valley. The valley whistled it back.',
      patient: 'Not done yet? I haven’t slept yet either, today. We both have plans.', release: 'Oh, forget it. I have forgotten it already. What was it?',
      comfort: 'You fell? Lie there a bit. It is nice down there. One sees the clouds.', scold: 'I shouted “Behind you!” That usually helps. All right, it usually doesn’t.',
      praise: 'You {deed}! Even the woodpeckers stopped, and they never stop.', envy: 'You {deed}! Dažbog has gone behind a cloud. He does that when he is jealous.',
      point: 'Psst. Under that hill. Or beside it. Come, I will show you.', grudge: 'Oh. It is you. I was going to nap anyway.', small: 'You did nothing at all? That is my best subject. Teach me your way.',
      glad: 'Ha! Come, now we whistle.', calm: 'No? No is fine. No is also a sound.', hurt: 'The echo doesn’t answer today. That was you.',
    },
    tales: ['My shoes are on the wrong feet. I put them on in the dark once, and then everybody made up a reason. Now it is too late to change them.', 'I lost all my hares at dice to the Leší of the next forest. If you ever see hundreds of them crossing a road at night, please look away. It is embarrassing.',
      'A child was lost in my forest, and I led her in circles. Small circles, around a bush with berries, until her father came. They still say that I am wicked.', 'Whoever turns their coat inside out finds the way home. I invented that. It does nothing at all, but they stop and think, and then they find it.'],
  },
];

const FACTS = 10; // as many as the model is told
const LEAST = -2, MOST = 6;
export const newTalk = () => ({ met: 0, trust: 0, wish: null, kept: 0, tales: 0, last: '', facts: [], waits: null, now: null });

/** What the god thinks of the player. */
export const feeling = (trust, of = 'you') => (trust < 0 ? 'cross with ' + of : trust < 2 ? 'curious about ' + of : trust < 4 ? 'fond of ' + of : of === 'you' ? 'your friend' : 'a friend of ' + of) + (trust === MOST ? ' for good' : '');
/** A wish as it is told about the player, not to them. */
const theirs = (id) => WISHES[id][0].replace(/\byour\b/g, 'their').replace(/\byou\b/g, 'they');

const list = new Intl.ListFormat('en-GB');
const trust = (s, more) => Math.max(LEAST, Math.min(MOST, s.trust + more));
/** Great deeds and kept promises stay longest. The newest fact is the last. */
function learn(facts, text, great = false) {
  const all = [...facts, { text: text.slice(0, 160), great }];
  while (all.length > FACTS) {
    const old = all.slice(0, -5).findIndex((f) => !f.great);
    all.splice(Math.max(0, old), 1);
  }
  return all;
}

/** The deed of a trip that is most worth a word: the greatest first. "trip" holds only names of the game's own. */
function deedOf(trip) {
  const { did } = trip;
  return trip.beasts.length ? 'beat the ' + list.format(trip.beasts.map((b) => b))
    : trip.fell ? ''
      : trip.conquered ? 'took a rival’s harvest'
        : did.hind ? 'stood beside the deer with golden antlers'
          : did.riddle ? 'solved a riddle of Svetovit'
            : did.camps ? 'built a camp'
              : trip.animals.length ? 'brought ' + list.format([...new Set(trip.animals)].map((a) => (/^[AEIOU]/.test(a) ? 'an ' : 'a ') + a.toLowerCase())) + ' home'
                : did.beaten ? 'beat ' + (did.beaten === 1 ? 'an enemy' : did.beaten + ' enemies') : '';
}

/** A trip has ended. The god has seen it, and waits with something to say. */
export function afterTrip(s, trip) {
  if (!s.met && !s.now) return s; // they have not met yet
  const deed = deedOf(trip), wish = s.wish && WISHES[s.wish.id], kept = Boolean(wish && !trip.fell && wish[1](trip.did));
  let facts = learn(s.facts, 'On a trip the player ' + ([deed, trip.fell && 'fell'].filter(Boolean).join(' and ') || 'took a quiet walk') + '.', trip.beasts.length > 0);
  if (kept) facts = learn(facts, 'The player kept a promise to you: to ' + theirs(s.wish.id) + '.', true);
  return { ...s, facts, trust: trust(s, kept ? 2 : 0), kept: s.kept + kept, wish: kept || !s.wish ? null : { ...s.wish, trips: s.wish.trips + 1 }, now: null,
    waits: { id: Math.max(s.met, s.waits?.id || 0) + 1, deed, beast: trip.beasts.length > 0, fell: trip.fell, kept: kept ? s.wish.id : '' } };
}

/** The first time a god looks up. */
export const firstMeeting = (s) => (s.met || s.waits || s.now ? s : { ...s, waits: { id: 1, first: true } });

/**
 * The fair moves of a god now, two to six, in an order that a seed shuffles. "aims" are the places a god may point to,
 * as { id, words }, and "seed" is words that stay the same for this player and planet.
 */
const ANSWERS = new Set(['welcome', 'test', 'thank', 'boast', 'comfort', 'scold', 'praise', 'envy']);
export function movesOf(s, god, aims, seed) {
  const w = s.waits, luck = (what, n) => chance(seed, w.id, what) % n;
  const told = (key, does, more = {}) => ({ id: key, does, line: god.lines[key].replace('{deed}', w.deed), ...more });
  const free = god.wishes.filter((id) => id !== w.kept), wish = free[luck('wish', free.length)];
  const other = god.wishes.filter((id) => id !== wish)[luck('other', god.wishes.length - 1)];
  const favour = (id) => 'Ask the player for a favour: to ' + theirs(id) + '.';
  const all = [];
  if (w.first) all.push(told('welcome', 'Welcome the player warmly. ' + favour(wish), { wish }), told('test', 'Doubt a little that the player is worth it. ' + favour(other), { wish: other }));
  if (w.kept) all.push(told('thank', 'Thank the player for keeping the promise to ' + theirs(w.kept) + '.'), told('boast', 'Say that you have told others how well the player kept the promise.'));
  if (w.fell) all.push(told('comfort', 'Comfort the player, who fell on this trip.'), told('scold', 'Tease the player a little, who fell on this trip.'));
  if (w.deed) all.push(told('praise', 'Praise the player, who ' + w.deed + '.'));
  if (w.beast || w.deed && s.kept) all.push(told('envy', 'Say that ' + god.rival + ' is jealous, because the player ' + w.deed + '.'));
  if (s.trust < 0) all.push(told('grudge', 'Be cool and short, because the player turned you down before.'));
  if (s.wish) all.push(told('patient', 'Say that you can wait for the promise to ' + theirs(s.wish.id) + '.', { promise: true }), told('release', 'Let the player off the promise to ' + theirs(s.wish.id) + '.', { release: true }));
  else if (!w.first) all.push(told('ask', favour(wish), { wish }));
  if (s.trust >= 2 && aims.length) { const aim = aims[luck('aim', aims.length)]; all.push(told('point', 'Tell the player in secret where to look: ' + aim.words + '.', { aim: aim.id, where: aim.words })); }
  if (s.trust >= 0 && s.tales < god.tales.length) all.push({ id: 'tale', does: 'Tell the player a memory of yours: ' + TALES[god.name][s.tales] + '.', line: god.tales[s.tales], tale: true });
  if (all.length < 3) all.push(told('small', 'Make a little friendly talk about a quiet day.'));
  const fresh = all.filter((m) => m.id !== s.last), fair = (fresh.length > 1 ? fresh : all);
  // Three moves at most: with more, a model takes the most obvious one each time. One of them mostly answers the trip itself.
  const trip = fair.filter((m) => ANSWERS.has(m.id)), rest = fair.filter((m) => !ANSWERS.has(m.id)).sort((a, b) => chance(seed, w.id, 'rest', a.id) - chance(seed, w.id, 'rest', b.id));
  const reply = trip.length && (w.first || w.kept || rest.length < 2 || luck('reply', 3)) ? (w.first || w.kept ? trip.slice(0, 2) : [trip[luck('trip', trip.length)]]) : [];
  const most = [...reply, ...rest, ...trip.filter((m) => !reply.includes(m))].slice(0, 3);
  return most.map((m) => [chance(seed, w.id, 'order', m.id), m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m);
}
/** What each tale is about, for a model that tells it in its own words. */
const TALES = {
  Mokoš: ['how people left wool for you by the stove', 'how you finished a spinning girl’s work in secret', 'how your figure stood in Kyiv among five loud gods', 'why every shirt you make has one mistake'],
  Devana: ['how Lomidrevo followed the golden deer for a year', 'how people carried straw dolls to the water in spring, and you swam', 'how scholars say you are Diana in another coat', 'how a bear cub slept at your back all winter'],
  Veles: ['how you hid Perun’s cattle from his lightning', 'how you lead the dead to the green meadow, slowly', 'how a singer called himself your grandson', 'how farmers tied the last ears of grain into a beard for you'],
  Živa: ['how you wait behind a willow until Morana is carried out', 'how only your name was written down', 'how you hid a spring in a poppy seed', 'how the first bread was forgotten porridge'],
  Bohyňa: ['how a snake showed you your first herb', 'how you pour wax into water and watch the people', 'how you gave a rich man a tea instead of a curse', 'why you give milk to the snake under the doorstep'],
  Vodník: ['how a kind farmer dried your coat', 'how you lifted the lids of your little pots', 'how you lost at cards to a miller on purpose', 'how you feel about the flood that Perun called'],
  Svarog: ['how you dropped your tongs from the sky', 'how you listen each evening to your son’s sun cart', 'how you ploughed with a Drak held by the tongue', 'the dent in Jarovit’s golden shield'],
  Leší: ['why your shoes are on the wrong feet', 'how you lost your hares at dice', 'how you kept a lost child safe in small circles', 'why people turn their coats inside out'],
};

/** What the fixed rule does when no model answers: the seed picks. */
export const pick = (s, moves, seed) => moves[chance(seed, s.waits.id, 'pick') % moves.length];

/** What goes to the model's door. */
export const question = (s, god, moves) => ({
  who: god.who + ' You are ' + feeling(s.trust, 'the player') + '. You speak to the player.',
  says: [god.lines.praise, god.lines.scold, god.lines.small].map((l) => l.replace('{deed}', 'came home')).filter((l) => l.length <= 200), // how this one sounds
  remembers: s.facts.map((f) => f.text), moves: moves.map(({ id, does }) => ({ id, does })), language: 'en',
});

/** The god speaks: a move, and the model's words for it, or none. */
export function speak(s, move, words) {
  return { ...s, met: s.waits.id, last: move.id, waits: null, wish: move.release ? null : s.wish, tales: s.tales + (move.tale ? 1 : 0),
    facts: move.tale ? learn(s.facts, 'You told the player ' + move.does.slice(move.does.indexOf(': ') + 2)) : move.release ? learn(s.facts, 'You let the player off a promise.') : s.facts,
    now: { ...move, does: undefined, words: words || move.line, own: Boolean(words) } };
}

/** What the player can answer now: { id, say }. */
export function answers(s) {
  const n = s.now;
  if (!n || n.said) return [];
  return n.wish ? [{ id: 'yes', say: 'I promise' }, { id: 'no', say: 'Not this time' }]
    : n.promise ? [{ id: 'still', say: 'I will do it' }, { id: 'drop', say: 'I give it up' }]
      : n.aim ? [{ id: 'show', say: 'Show me' }, { id: 'later', say: 'Another time' }]
        : n.tale ? [{ id: 'warm', say: 'Thank you for telling me' }, { id: 'later', say: 'I have to go on' }]
          : [{ id: 'warm', say: 'It is good to have you' }, { id: 'joke', say: 'You could have helped' }];
}

/** The player answers, and the god has a last word. Nothing is ever taken away, only the mood changes. */
export function reply(s, id, god) {
  const say = answers(s).find((a) => a.id === id)?.say;
  if (!say) return s;
  const n = s.now, done = (more, end, fact, rest = {}) => ({ ...s, trust: trust(s, more), facts: fact ? learn(s.facts, fact) : s.facts, now: { ...n, said: id, say, end: god.lines[end] }, ...rest });
  switch (id) {
    case 'yes': return done(0, 'glad', 'The player promised you to ' + theirs(n.wish) + '.', { wish: { id: n.wish, trips: 0 } });
    case 'no': return done(-1, s.trust > 2 ? 'calm' : 'hurt', 'The player did not want to ' + theirs(n.wish) + ' for you.');
    case 'still': return done(0, 'calm', '');
    case 'drop': return done(-1, 'hurt', 'The player gave up the promise to ' + theirs(s.wish.id) + '.', { wish: null });
    case 'show': return done(0, 'glad', 'You showed the player a secret place: ' + n.where + '.');
    case 'warm': return done(1, 'glad', 'The player thanked you warmly.');
    case 'joke': return done(s.trust > 2 ? 0 : -1, s.trust > 2 ? 'glad' : 'hurt', 'The player joked that you could have helped.');
    default: return done(0, 'calm', '');
  }
}

/** A line for the player's story, or nothing. */
export const chapter = (s, god) => (s.waits?.kept ? 'You kept your word to ' + god.name + ': to ' + WISHES[s.waits.kept][0] + '.' : s.now?.tale ? god.name + ' told you a memory: “' + s.now.words + '”' : '');
