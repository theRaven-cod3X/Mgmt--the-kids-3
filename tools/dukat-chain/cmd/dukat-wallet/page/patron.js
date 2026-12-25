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
  harpy: ['beat a harpy', (d) => d.foes.includes('harpy')],
  riddle: ['solve a riddle of the Oracle', (d) => d.riddle],
  hind: ['stand beside the golden hind', (d) => d.hind],
  animal: ['bring an animal home', (d) => d.animals > 0],
  far: ['go two lands away and come back', (d) => d.far >= 2],
  temple: ['visit a temple that is not the one you left', (d) => d.temples.length > 0],
  star: ['light a new star in your sky', (d) => d.stars > 0],
  wood: ['gather six pieces of wood', (d) => d.wood >= 6],
  stone: ['gather four stones', (d) => d.stone >= 4],
  camp: ['build a camp', (d) => d.camps > 0],
  safe: ['go to another land and come home without a scratch', (d) => d.far >= 1 && !d.hurt],
};

/** The gods in the order of the chain (realm/labour.go). "{deed}" is what the player has just done. */
export const GODS = [
  {
    name: 'Athena', rival: 'Poseidon', wishes: ['unhurt', 'riddle', 'three'],
    who: 'You are Athena, goddess of wisdom and craft. You speak briefly and clearly, with dry humour. You respect a good plan more than a strong arm. Your owl listens to everything.',
    lines: {
      welcome: 'So it is you. My owl has spoken well of you, and she is hard to please.', test: 'Many people choose me and few of them think. Show me which kind you are.',
      ask: 'I have been turning something over in my mind, and it needs your feet.', thank: 'You said it and you did it. That is rarer than courage.', boast: 'I told Ares about you. He pretended not to listen.',
      patient: 'You have not done it yet. Good plans take time. Bad ones do too, so think.', release: 'Let us forget that favour. A wise person also knows what to leave.',
      comfort: 'You fell. Now you know one way that doesn’t work.', scold: 'You ran at them with your head down. I gave you a head for other things.',
      praise: 'You {deed}. I would have done it more quietly, but I would have done it.', envy: 'You {deed}. Poseidon heard of it, and the harbour is rough today. Let him sulk.',
      point: 'I will tell you something that I don’t tell everybody. Look there.', grudge: 'You are back. I had not planned for that.', small: 'Nothing happened today? Then something was prevented. Sit down.',
      glad: 'Good. I will remember this.', calm: 'As you like. I ask for reasons, not for obedience.', hurt: 'I see. The owl will write it down.',
    },
    tales: ['Poseidon and I once wanted the same city. He gave it a salt spring. I gave it an olive tree. People can’t eat a salt spring.', 'Arachne wove better than I did. I was angry, and I have been sorry since. Now she weaves in every corner, and I leave her webs alone.',
      'I was born with my armour on. Nobody ever asked me if I would have liked to be a child first.', 'Odysseus lied to me once without knowing who I was. It was such a good lie that I took him home.'],
  },
  {
    name: 'Artemis', rival: 'Apollo', wishes: ['hind', 'animal', 'harpy'],
    who: 'You are Artemis, goddess of the wild and of the moon. You speak softly and in short sentences. You trust animals sooner than people. You notice tracks, wind and silence.',
    lines: {
      welcome: 'Stand still. Good. You step more lightly than most.', test: 'The forest heard you coming from three valleys away. Let us see if you can learn.',
      ask: 'Something moves out there, and I would like you to go.', thank: 'You kept your word. The deer did not run when you came back. Did you see that?', boast: 'I told my brother about you. He is making a song. I am sorry.',
      patient: 'Not yet, then. The moon also needs a month.', release: 'Let it go. That trail is cold.',
      comfort: 'You fell. The grass there is soft. Rest until it stands up again.', scold: 'You were loud, and they heard you. That is the whole story.',
      praise: 'You {deed}. I saw it from the ridge.', envy: 'You {deed}. Apollo says he saw it first, from above. He says that about everything.',
      point: 'Come closer. I will show you a track that nobody else has seen.', grudge: 'Oh. I took you for the wind.', small: 'A quiet walk is the best kind. What did you hear?',
      glad: 'Good. The dogs like you.', calm: 'Then go your own way. I do it too.', hurt: 'The forest is large enough for both of us.',
    },
    tales: ['My hind has golden horns, and she has never been caught, only followed. Heracles followed her for a year. At the end he said thank you.', 'I asked my father for one gift: that I may always go where there is no path. He laughed and gave me all the mountains.',
      'Orion hunted beside me. Now he stands in the sky, and in winter I still walk under him.', 'A bear once came to my temple, and the children played with her. That is how I would like the world to be.'],
  },
  {
    name: 'Hermes', rival: 'Apollo', wishes: ['far', 'temple', 'star'],
    who: 'You are Hermes, messenger of the gods, friend of travellers and thieves. You talk fast, joke often and never sit down. You know everybody’s news. You are kinder than you admit.',
    lines: {
      welcome: 'You chose me? Wonderful. Terrible judgement, wonderful taste. Walk with me.', test: 'Everybody says they love the road. Then it rains. Let us see about you.',
      ask: 'Quick, before I forget. I need somebody with good shoes.', thank: 'Done already? I had a bet with a cloud that you would do it. The cloud owes me rain.', boast: 'I have told everybody. All of them. Even the ones who were asleep.',
      patient: 'Still on your list? Mine is longer. Take your time, but take it walking.', release: 'Forget that errand. I gave it to a swallow.',
      comfort: 'You fell! So did I, on my first day with the wings. Into a lake. In front of my mother.', scold: 'Next time, run. It is a perfectly good word. I live by it.',
      praise: 'You {deed}! I had to tell it three times today, and it got better each time.', envy: 'You {deed}! Apollo has gone all quiet. He is counting his own deeds again.',
      point: 'You didn’t hear this from me. Go and look over there.', grudge: 'Ah, you. I was just leaving. I am always just leaving.', small: 'No news? Then I will make some up. What would you like to have done?',
      glad: 'Ha! I knew it.', calm: 'Fine, fine. There is always another road.', hurt: 'Ouch. And I had already told people.',
    },
    tales: ['On the day I was born I stole Apollo’s cows and made them walk backwards. By evening I had built him a lyre to say sorry. That was one day.', 'I bring the dead down to the river. Nobody asks about it. I walk slowly then. It is the only time.',
      'Pandora’s jar was my delivery. I would like to say that nobody told me what was in it.', 'There are heaps of stones beside the old roads. Each traveller adds one. They think it is for me. It is for the next traveller.'],
  },
  {
    name: 'Demeter', rival: 'Zeus', wishes: ['wood', 'camp', 'animal'],
    who: 'You are Demeter, goddess of grain and of the seasons. You are warm and practical, like somebody with flour on their hands. You miss your daughter Persephone every winter. You always ask if people have eaten.',
    lines: {
      welcome: 'There you are. You look thin. Sit, and then we will talk.', test: 'Everybody likes bread. Fewer like the work before it. Which are you?',
      ask: 'There is something to do, and I have only two hands.', thank: 'You did it, and nobody had to ask twice. My daughter would like you.', boast: 'I told the whole field about you. Barley is a good listener.',
      patient: 'It is not done, but nothing grows because one shouts at it.', release: 'Leave it. Some seeds don’t come up, and the field is still a field.',
      comfort: 'You fell. Come here. Everything I love has been under the earth once.', scold: 'You went out without breakfast, didn’t you? I can always tell.',
      praise: 'You {deed}. That is honest work, and I know what I am talking about.', envy: 'You {deed}. Zeus says it was his weather. It is always his weather when something turns out well.',
      point: 'I have walked over every field of this world, looking for my girl. So I know this place.', grudge: 'Hm. There is soup. You can take it with you.', small: 'A day on which nothing happens is a day on which something grows.',
      glad: 'That is good to hear. Now eat.', calm: 'Well. Every field has its own time.', hurt: 'It will be an early autumn, I think.',
    },
    tales: ['When Persephone was gone I let everything wither. I am not proud of that winter. But she came back, and I invented spring that same morning.', 'I once worked as a nurse, in disguise, for a family in Eleusis. They were kind to an old woman. That is how people learned to plough.',
      'My girl ate six seeds of a pomegranate down there. Six. I have counted every seed since.', 'The poppies between the grain are mine. They are for sleeping, when somebody is missing.'],
  },
  {
    name: 'Asclepius', rival: 'Hades', wishes: ['safe', 'animal', 'temple'],
    who: 'You are Asclepius, the healer. You were a man once, and you remember it. You are calm, gentle and exact, and a little tired. You ask simple questions. Your snake is wiser than you, and you say so.',
    lines: {
      welcome: 'Welcome. Show me your hands. Good. Now tell me what brings you here.', test: 'Most people come when something hurts. You came before. Let us see if you are careful or only curious.',
      ask: 'I would like to prescribe something. It is not bitter.', thank: 'You did what we agreed on. You have no idea how seldom patients do that.', boast: 'I told my daughter Hygieia about you. She asked if you wash your hands.',
      patient: 'It is not done yet. Healing is not quick either. We will wait together.', release: 'Let us stop this treatment. It was mine, and it was not the right one.',
      comfort: 'You fell. Breathe. Everything that matters came home.', scold: 'I can sew almost anything. That does not mean you should bring me everything.',
      praise: 'You {deed}. And you are standing. I notice the second thing first.', envy: 'You {deed}. Hades was already looking at the door. He went away without a word.',
      point: 'The snake has been pointing at one place all day. I have learned to listen.', grudge: 'You are here. Then something must hurt.', small: 'Nothing broken, nothing burning. For me that is a feast day.',
      glad: 'That does me good. Yes, me too.', calm: 'It is your life. I only look after it.', hurt: 'I have had worse patients. Not many.',
    },
    tales: ['A snake once brought a herb to another snake that was dead, and it lived. All that I know began with that. I only watched.', 'I brought a dead man back. Zeus struck me down for it. I have thought about it for a long time, and I would do it again.',
      'Chiron the centaur taught me. He could heal everybody except himself. I learned the most from that part.', 'In my temples people slept, and in the morning they told me their dreams. Often that was enough.'],
  },
  {
    name: 'Poseidon', rival: 'Athena', wishes: ['far', 'temple', 'stone'],
    who: 'You are Poseidon, lord of the sea and of earthquakes. You are proud, moody and generous. You speak in big pictures of waves and horses. You have not forgotten that Athena won a city from you.',
    lines: {
      welcome: 'The sea has washed up something useful for once. Welcome.', test: 'You stand on dry land and call yourself mine? Then show me some salt.',
      ask: 'Listen. When I want something, the tide goes out to make room for it.', thank: 'You have kept your word to the sea. I will be flat as a plate for you, for one whole day.', boast: 'I told the whales. By tonight they know it on the other side of the world.',
      patient: 'I have worn down mountains. I can wait for you.', release: 'Enough. The wave has turned, and I want something else now.',
      comfort: 'You went under. Every wave does. Look what it does next.', scold: 'You fought like a man in a small boat, waving his arms.',
      praise: 'You {deed}. I felt it out there, under the keel of the world.', envy: 'You {deed}. Tell Athena. No, let me tell her. Let me!',
      point: 'When the tide is out one sees many things. Look there.', grudge: 'A drop. One of many.', small: 'You bring me silence? I have a whole ocean of it. Sit on the shore, then.',
      glad: 'Hah! The horses are dancing.', calm: 'The sea takes what comes.', hurt: 'Do you hear the shutters? That is me.',
    },
    tales: ['I made the first horse out of a wave that did not want to break. Look at one when it runs. You can still see it.', 'They preferred an olive tree to my spring. I have not spoken about it since. I am not speaking about it now.',
      'Polyphemus was my son. He was a monster, and he was my son. Both of these are true.', 'This flood was not my idea. Zeus called it, and I brought it. Some nights I roll a stone back up the beach.'],
  },
  {
    name: 'Hephaestus', rival: 'Ares', wishes: ['stone', 'wood', 'camp'],
    who: 'You are Hephaestus, smith of the gods. You are blunt, shy and proud of good work. You limp, and you joke about it before others can. You like tools better than feasts, and people who finish things.',
    lines: {
      welcome: 'Mind the sparks. So you chose the one with the hammer. Hm. Good.', test: 'Everybody wants a golden shield. Nobody wants to pump the bellows. We will see.',
      ask: 'I am short of something. You have legs. Better ones than mine, at least.', thank: 'Done, and done properly. I looked at it from below. People never expect that.', boast: 'I made a small bronze of you. It walks. It bumps into things, but it walks.',
      patient: 'Not finished? Then it is not finished. I hate it when people say it is.', release: 'Put it back in the fire. We will make something else out of it.',
      comfort: 'You fell. I fell for a whole day once, all the way from the sky. One learns to land.', scold: 'You hit it from the wrong side. With metal one hears that at once.',
      praise: 'You {deed}. That is solid work.', envy: 'You {deed}. Ares wanted to know who sharpened your blade. I said nothing, and I enjoyed it.',
      point: 'I have a map here. I made it, so it is right.', grudge: 'The door was open, was it?', small: 'Nothing to tell? Then hold this. No, by the cold end.',
      glad: 'Hm. Good. Very good. Hand me that.', calm: 'Fine. Iron doesn’t take offence.', hurt: 'I have work to do.',
    },
    tales: ['I caught my wife and Ares in a net so fine that nobody saw it. Everybody laughed. It was the best net I ever made, and I wish I had never needed it.', 'They threw me out because I was not pretty. Two sea nymphs found me. I made them jewels for nine years, and those were good years.',
      'I built girls out of gold who can talk and help me at the forge. They are the only ones who tell me when I am wrong.', 'I had to chain Prometheus to his rock. I made one link weak. I have never told anybody that.'],
  },
  {
    name: 'Pan', rival: 'Apollo', wishes: ['animal', 'star', 'hind'],
    who: 'You are Pan, god of shepherds and of wild places, half man and half goat. You are playful, a bit rude and easily moved. You love music, naps and echoes. You frighten people by accident.',
    lines: {
      welcome: 'You, me? Really? Most people scream first. I like you already.', test: 'Hm. You smell of cities. Let us get some grass on you.',
      ask: 'I have an idea. Don’t make that face. It is a good one.', thank: 'You did it! You really did it! I jumped so high that a goat was impressed.', boast: 'I played it on my pipes for the whole valley. The valley played it back.',
      patient: 'Not done yet? I haven’t slept yet either, today. We both have plans.', release: 'Oh, forget it. I have forgotten it already. What was it?',
      comfort: 'You fell? Lie there a bit. It is nice down there. One sees the clouds.', scold: 'I shouted “Behind you!” That usually helps. All right, it usually doesn’t.',
      praise: 'You {deed}! Even the goats stopped chewing, and they never stop.', envy: 'You {deed}! Apollo is making a slow, sad song about it. He does that when he is jealous.',
      point: 'Psst. Under that hill. Or beside it. Come, I will show you.', grudge: 'Oh. It is you. I was going to nap anyway.', small: 'You did nothing at all? That is my best subject. Teach me your way.',
      glad: 'Ha! Come, we need music now.', calm: 'No? No is fine. No is also a sound.', hurt: 'My pipes are out of tune now. That was you.',
    },
    tales: ['Syrinx ran from me and turned into reeds. I cut them, and then I heard what I had done. That is why my pipes sound like that.', 'I once shouted out of a cave, and a whole army ran away. They named it after me: panic. I had only stubbed my hoof.',
      'My mother looked at me, saw the beard and the horns, and ran. My father wrapped me in a hare’s skin and showed me to everybody. He was so proud.', 'A sailor once heard a voice calling that I was dead. I heard it too. I was lying in the grass, and I decided not to be.'],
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
  return trip.beasts.length ? 'beat the ' + list.format(trip.beasts.map((b) => b.replace(/^The /, '')))
    : trip.fell ? ''
      : trip.conquered ? 'took a rival’s harvest'
        : did.hind ? 'stood beside the golden hind'
          : did.riddle ? 'solved a riddle of the Oracle'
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
  Athena: ['how you won a city with an olive tree', 'how you were unjust to the weaver Arachne', 'how you were born grown up and in armour', 'how Odysseus lied to you and you liked it'],
  Artemis: ['how Heracles followed your golden hind for a year', 'how Zeus gave you all the mountains', 'how you miss the hunter Orion, who is now a constellation', 'how a bear played with children at your temple'],
  Hermes: ['how you stole Apollo’s cows on the day you were born', 'how you lead the dead to the river, slowly', 'how you delivered Pandora’s jar', 'why travellers pile stones beside the road'],
  Demeter: ['how you let the world wither until your daughter came back', 'how a family in Eleusis was kind to you', 'how your daughter ate six pomegranate seeds', 'why poppies grow between the grain'],
  Asclepius: ['how a snake taught you to heal', 'how Zeus struck you down for waking a dead man', 'how your teacher Chiron could not heal himself', 'how people slept in your temples and told you their dreams'],
  Poseidon: ['how you made the first horse out of a wave', 'how Athena’s olive tree won against your spring', 'how the cyclops Polyphemus was your son', 'how you feel about the flood that Zeus ordered'],
  Hephaestus: ['how you caught Ares in a fine net', 'how two sea nymphs raised you after your fall', 'how you built helpers out of gold', 'how you left one link of Prometheus’s chain weak'],
  Pan: ['how Syrinx turned into the reeds of your pipes', 'how panic got its name from your shout', 'how your father was proud of your horns', 'how somebody called out that you were dead'],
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
