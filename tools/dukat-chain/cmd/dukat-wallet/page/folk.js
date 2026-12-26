// The citizens of the city to try who have a name. Each has a character, a wish, friends and rivals, and decides what to do
// next from a few fair moves. The rules here work without any model: the seed of the city picks, and a written line is said.
// If a Pip runs on this computer, his model may pick the move and find the words instead (city.js asks for it).

import { KINDS, STAGES, close, doing, fed, holds, pass, people, room, supply } from './city-rules.js';
import { chance } from './today.js';

const DAY = 1440;
const PAUSE = 600; // minutes between two decisions in the whole city
const WAITS = 2 * DAY; // so long somebody waits for an answer
const PACKS = DAY / 2; // from saying farewell to the boat
const GIVES_UP = 8 * DAY; // before a wish is dropped that nobody promised
const AWAY = 3 * DAY; // before somebody thinks of coming back
const BEST = 6, FACTS = 10, LOG = 40;
const FROM = [10, 18, 28, 40, 55, 72, 92, 115, 140, 170]; // so many people live here when the next one gets a name

const one = (city, kind) => city.items.some((i) => i.kind === kind && !i.left);
const by = (kind, far) => ({ kind, far, done: (city, home) => city.items.some((i) => i.kind === kind && !i.left && close(i, home, far)) });
const any = (kind) => ({ kind, done: (city) => one(city, kind) });
/** What somebody can wish for. `kind` is the building it takes, and `fits` says when the wish makes sense. */
export const WISHES = {
  well: { text: 'a well close by', ...by('well', 9) }, orchard: { text: 'an orchard close by', ...by('orchard', 5) }, shrine: { text: 'a shrine close by', ...by('shrine', 9) },
  masks: { text: 'a ring for the masks', ...any('masks') }, fishery: { text: 'a fishing house on the beach', ...any('fishery') }, quay: { text: 'a landing place for travellers', ...any('quay') }, brewery: { text: 'a brewhouse', ...any('brewery') },
  tower: { text: 'a gate tower', ...any('tower') }, granary: { text: 'a granary', ...any('granary') }, flax: { text: 'a field of blue flax', ...any('flax') }, bloomery: { text: 'an iron works', ...any('bloomery') },
  amber: { text: 'people who look for amber', ...any('amber') }, moot: { text: 'a moot under the linden', ...any('moot') }, temple: { text: 'a great temple', ...any('temple') }, dike: { text: 'a dike against the high water', ...any('dike') },
  party: { text: 'a feast', done: (city) => city.party > 0, fits: (city) => city.best > 0 },
  law: { text: 'a law that everybody knows', done: (city) => Boolean(city.polis?.law), fits: (city) => city.best > 0 },
  space: { text: 'more room around the house', done: (city, home) => doing(city, home).word !== 'crowded', fits: () => true },
  company: { text: 'neighbours at the fence', done: (city, home) => doing(city, home).word !== 'lone', fits: () => true },
};

/** Ten people. `look` is the colour of the hair, the clothes and the skin, and what the hair is like. `{wish}` and `{other}` are filled in. `gift` is what they bring when a wish came true. */
export const FOLK = [
  { id: 'bohus', name: 'Bohuš', trade: 'potter', look: ['#5A3A22', '#D8733A', '#E3A57C', 'beard'], gift: ['stone', 10], wishes: ['space', 'orchard', 'well', 'bloomery'],
    who: 'You are Bohuš, a potter in a small town on the river. You are gruff, exact and secretly soft-hearted. You judge people by their cups. You hate noise before breakfast.',
    lines: { hello: 'Bohuš. Potter. I need clay, a wheel and to be left alone, in that order.', ask: 'I don’t ask for much. But {wish}, that I would ask for.', remind: 'I said it once already: {wish}. I am not saying it louder.', thank: 'You did it. I made you a cup. The handle is on the left, because you are.', invite: 'I wrote to my cousins that one can live here. They are already packing. Sorry.',
      help: 'Your people were building it crooked. I straightened it. Don’t thank me.', party: 'I opened a jar of beer. Then everybody came. I had only wanted to test the jar.', friend: '{other} drinks from my cup and does not put it down hard. We get on.', quarrel: '{other} called my best jug “a nice pot”. A pot!', peace: '{other} brought me clay from the good place. So. That is settled.', speak: 'Listen to {other}, will you? They want {wish}, and they are too polite to shout. I am not.',
      cross: 'Everything here is badly fired: the bricks, the plans and the people who make them.', leave: 'I am wrapping my wheel in straw. There is a boat tomorrow.', back: 'The clay on the other bank was worthless. Don’t say anything.', stroll: 'I walked through the city and counted cracked jars. Eleven.', yes: 'Hm. We will see.', no: 'I thought so.', glad: 'Hm. You too.' } },
  { id: 'milka', name: 'Milka', trade: 'baker', look: ['#8A3F1D', '#E9B23C', '#F2C09A', 'bun'], gift: ['grain', 20], wishes: ['well', 'granary', 'orchard', 'moot'],
    who: 'You are Milka, a baker in a small town on the river. You are warm, loud and curious, and you know everybody’s news. You feed people first and ask questions after. You get up when the stars are out.',
    lines: { hello: 'I am Milka, and you must be hungry. Everybody in a new place is hungry.', ask: 'I have been thinking, with my hands in the dough: we need {wish}.', remind: 'I am only saying it because the whole street says it: {wish}!', thank: 'I cried a little into the dough. It is good bread. Take it, all of it!', invite: 'I told my sister about you. She told her street. They will be here before the bread is cold.',
      help: 'I brought the builders something to eat. You would not believe how fast people work after that.', party: 'I only wanted to share one honey cake. Now there are forty people in the lane, and somebody is singing.', friend: '{other} carried my flour up the hill without being asked. I like people like that.', quarrel: '{other} said that my bread was “a bit dark”. I have not slept.', peace: '{other} came and ate two loaves without a word. That is an apology where I come from.', speak: 'You must do something for {other}. They need {wish}. Look at that face!',
      cross: 'I am not angry. I am telling everybody that I am not angry.', leave: 'The oven is cold. I never let it go cold. That tells you everything.', back: 'I missed the smell of this place. And nobody there knew any gossip.', stroll: 'I went round with a basket. Now I know who is in love and who burns the porridge.', yes: 'I knew it! I will tell everybody.', no: 'Oh. Well. Eat something anyway.', glad: 'Come here, let me look at you.' } },
  { id: 'radim', name: 'Radim', trade: 'old fisherman', look: ['#DADFE3', '#3B7EA8', '#D9996C', 'beard'], gift: ['fish', 15], wishes: ['fishery', 'quay', 'dike', 'shrine'],
    who: 'You are Radim, an old fisherman in a small town on the river. You are slow, cheerful and full of stories that grow each time. You compare everything to fish and weather. Your knees know when it rains.',
    lines: { hello: 'Radim. I was here before the houses. Well, almost. Well, I came yesterday.', ask: 'A man of my age has few wishes left. One of them is {wish}.', remind: 'I can wait. I once waited nine days for a catfish. But {wish} would be nice before I am a hundred.', thank: 'Look at that. I will tell people that I built it. By next year I will believe it.', invite: 'I told them down the river how it is here. I may have mentioned water sprites. They are coming.',
      help: 'I showed the young ones the knot. With the right knot everything goes up twice as fast.', party: 'I told the one about the catfish. When I looked up, the whole street sat there with cups.', friend: '{other} laughed at the right place in the story. Nobody ever finds the right place.', quarrel: '{other} says the fish was not that big. I was there! The fish was there!', peace: '{other} and I sat on the shore until neither of us knew what it had been about.', speak: 'Go and see {other}. Quiet waters. They would like {wish}, and will never tell you.',
      cross: 'The wind has turned, I tell you. And it blows from the market square.', leave: 'My boat is caulked. When a boat is ready, one goes.', back: 'I rowed down the whole river. Do you know what I found? This place, from the other side.', stroll: 'I sat on a wall today. A good wall. I can recommend it.', yes: 'Good. My knees say that it will work out.', no: 'Then the tide is out. It comes back.', glad: 'Sit down. I will tell you about the catfish.' } },
  { id: 'ludmila', name: 'Ľudmila', trade: 'master builder', look: ['#24130A', '#7A5AA0', '#C98F62', 'long'], gift: ['stone', 20], wishes: ['granary', 'temple', 'tower', 'dike'],
    who: 'You are Ľudmila, a master builder in a small town on the river. You are ambitious, precise and impatient. You see what a place could be before you see what it is. You draw in the dust while you talk.',
    lines: { hello: 'Ľudmila. I build. You have a lot of sky here, and nothing standing in it.', ask: 'I have drawn it already. You only have to say yes: {wish}.', remind: 'The drawing is getting old. {wish}. We could have begun yesterday.', thank: 'It stands. It is straight. I walked around it four times, and I am happy. Take the stone that was left.', invite: 'I have sent for my crew. They bring their families and their own hammers.',
      help: 'I went to the site at dawn and moved two beams. That saves you half the time.', party: 'We put the last stone on, and somebody had mead. I danced. Forget that you heard it.', friend: '{other} asked why the arch holds. And then listened to the answer!', quarrel: '{other} leaned a ladder against wet plaster. My wet plaster.', peace: '{other} helped me to plaster it again. It is better than before. The wall too.', speak: '{other} wants {wish}. I have looked at it, and it can be done. What are we waiting for?',
      cross: 'Whoever plans like this should live in it. In all of it. In the rain.', leave: 'In Veľgrad they are looking for somebody who builds. Here they are looking for reasons.', back: 'Veľgrad is finished. Beautiful, and finished. Here something is still missing, so I am back.', stroll: 'I measured the main road with steps. It is not straight. It is charming. It should be straight.', yes: 'I will fetch the measuring rope.', no: 'Then I will draw it bigger.', glad: 'Good. And now look at this drawing.' } },
  { id: 'janko', name: 'Janko', trade: 'shepherd', look: ['#C98F55', '#8FBF5A', '#F2C09A', 'curls'], gift: ['flax', 12], wishes: ['orchard', 'masks', 'party', 'space'],
    who: 'You are Janko, a young shepherd in a small town on the river. You are dreamy, gentle and often late. You play the flute, and you name your sheep after beans and peas. Cities make you a little nervous.',
    lines: { hello: 'Hello. I am Janko. That one is Goroš. He bites, but he means well.', ask: 'Goroš and I were wondering about {wish}. Mostly Goroš.', remind: 'I didn’t want to disturb you. It is only … {wish}. I can come back later.', thank: 'I wrote a tune for it. It has no words, only a part where the sheep come in.', invite: 'Two friends from the hills heard the flute and followed it. They would like to stay.',
      help: 'I couldn’t do much. But I played while they worked, and suddenly it was done.', party: 'I practised in the lane, and people began to dance. I practised for five hours.', friend: '{other} sat with me and said nothing for the whole evening. It was a very good talk.', quarrel: '{other} calls my flute “that noise”. Goroš was very hurt.', peace: '{other} asked me to play again, only quieter. I can do quieter.', speak: 'I think {other} is sad. It may be about {wish}. Sheep get like that too.',
      cross: 'I am not playing today. You will notice how quiet it is.', leave: 'The hills are calling. That is not a saying. I can hear them from my roof.', back: 'The hills were very beautiful and very empty. Is my roof still free?', stroll: 'I lost Hrach and Bôb near the market. If you meet two sheep, be polite.', yes: 'Really? I have to tell the sheep.', no: 'That is all right. I am used to weather.', glad: 'That is the nicest thing today, and today had a rainbow.' } },
  { id: 'zora', name: 'Zora', trade: 'poet', look: ['#7E1F2B', '#D8455A', '#EFC3A0', 'long'], gift: ['beer', 10], wishes: ['shrine', 'party', 'masks', 'brewery'],
    who: 'You are Zora, a poet in a small town on the river. You are witty, proud and generous with praise and with blame. You turn everything into a verse and leave the best line for the end. You sleep until noon.',
    lines: { hello: 'Zora. I collect cities. So far this one is a first line. Let us see if a poem comes.', ask: 'Every city lacks one word. This one lacks {wish}.', remind: 'I have rhymed it by now: {wish}. You don’t want to hear the rhyme. Or perhaps you do.', thank: 'I have written you into the fourth verse. You come off well. Almost too well.', invite: 'I read about you in three towns. Some of my listeners have followed me. They clap a lot.',
      help: 'I read to the builders. They hurried, so that it would end. One takes what one gets.', party: 'I said that I would read only one poem. It became a night.', friend: '{other} interrupted me with a better word. I have been in awe since then.', quarrel: '{other} fell asleep. In the third verse. The third!', peace: '{other} knows the third verse by heart now. We have both suffered enough.', speak: 'Give {other} {wish}, and I will write you an ode. Refuse, and I will write one too.',
      cross: 'I have written something about the mayor. It is short, and everybody already knows it.', leave: 'The poem about this place has its last line. It goes: “And then she left.”', back: 'It turned out that it was not the last line. It was only the end of a verse.', stroll: 'I looked for a rhyme for “market” all day. There is none. Don’t trust anybody who says so.', yes: 'That was a promise with a good rhythm. Keep it.', no: 'A short no. At least it scans.', glad: 'I will allow that. Say it again, slower.' } },
  { id: 'samo', name: 'Samo', trade: 'merchant', look: ['#3B2A1A', '#1F8A96', '#B97F55', 'curls beard'], gift: ['beer', 12], wishes: ['quay', 'amber', 'granary', 'law'],
    who: 'You are Samo, a merchant in a small town on the river. You are smooth, funny and always counting, but you keep your word. You swap goods, never coins. You believe that everybody wants something.',
    lines: { hello: 'Samo! Trader, traveller, friend of the house. Of which house? That is what I am here to find out.', ask: 'Let us talk like sensible people. I bring trade, and you bring {wish}.', remind: 'I have made a note of it: {wish}. My notes never get lost. Sadly.', thank: 'A person who delivers! I have not seen one in years. Here, from my own store.', invite: 'I have mentioned you to three captains. Two of them have cousins. The cousins are on their way.',
      help: 'I know somebody who knows somebody with a cart. It is as good as finished.', party: 'I was tasting beer with two neighbours. Word got round. It always does.', friend: '{other} got the better of me in a swap. I have to keep such a person close.', quarrel: '{other} counted my jars again. In front of people!', peace: '{other} and I have agreed that we both won. It is the best kind of deal.', speak: 'Between us: {other} would do a lot for {wish}. I only mention it.',
      cross: 'I am counting what this city costs me in patience. I need a second tally stick.', leave: 'Nothing personal. The river is good, and the accounts are not.', back: 'I have compared. Seven towns. I would rather not say how you did, or it gets expensive.', stroll: 'I walked round the market and bought nothing. Everybody was nervous. A lovely day.', yes: 'Shake on it. No, the other hand, that one is full of honey.', no: 'That was your first offer. I can wait.', glad: 'Flattery! I take that too.' } },
  { id: 'bystra', name: 'Bystra', trade: 'healer', look: ['#5C6670', '#FFFFFF', '#8A5A3C', 'bun'], gift: ['flax', 10], wishes: ['well', 'shrine', 'orchard', 'company'],
    who: 'You are Bystra, a healer in a small town on the river. You are calm, observant and direct. You see at once what is wrong with somebody and usually say it. You trust clean water, sleep and linden tea.',
    lines: { hello: 'Bystra. I am a healer. You sleep too little. We can talk about the rest later.', ask: 'I can treat coughs. Or you give us {wish}, and there will be fewer of them.', remind: 'It has not healed by itself: we still need {wish}.', thank: 'Two mothers came today, only to say that everybody is well. That is your work.', invite: 'I wrote to my old teacher that people listen here. She is sending her best students.',
      help: 'Three of your builders had bad backs. Now they don’t. You will see it in the walls.', party: 'I ordered the whole street a day of rest and linden tea. They followed it exactly, for once.', friend: '{other} asked how I am. Nobody asks a healer that.', quarrel: '{other} treats a fever with onions. I had to raise my voice.', peace: '{other} and I have agreed on onions with soup. It cannot hurt.', speak: 'I am worried about {other}. No herb helps against that. {wish} would.',
      cross: 'Something is wrong here, and it is not in the water.', leave: 'I go where people listen to me. That is not pride. It saves lives.', back: 'They were all healthy there. I was bored. You look tired. I am staying.', stroll: 'I counted coughs on my way. Four. Last week it was nine.', yes: 'Good. Then you may sleep now.', no: 'You should say that to the children. But all right.', glad: 'Thank you. And now drink some water.' } },
  { id: 'vratko', name: 'Vratko', trade: 'old soldier', look: ['#8D8F93', '#3B4F8A', '#C98F62', 'beard'], gift: ['timber', 15], wishes: ['tower', 'law', 'space', 'fishery'],
    who: 'You are Vratko, an old soldier in a small town on the river. You are loyal, brief and more tired of war than you say. You keep order, and you grow beans. You never sit with your back to a door.',
    lines: { hello: 'Vratko. I have seen eleven sieges. I came here for the beans.', ask: 'Report: all quiet. Request: {wish}.', remind: 'Second request: {wish}. In the army there was no third.', thank: 'Request met. In thirty years that happened twice.', invite: 'Some of the old company would like to put down their shields somewhere. I told them where.',
      help: 'I held the ladder. For six hours. Nobody fell.', party: 'The old company sang. All eleven sieges, one verse each. People stayed until the last wall.', friend: '{other} walks on my blind side without being asked. One notices that.', quarrel: '{other} trod on the beans. Twice. The second time was no accident.', peace: '{other} has planted new beans. In rows. Matter closed.', speak: '{other} will not complain. So I do: {wish}. Soon.',
      cross: 'I have obeyed bad orders before. I had hoped that I was done with it.', leave: 'My bag is packed. It always is. Today I am picking it up.', back: 'I could not sleep there. Too quiet at the wrong hours. Is anybody looking after the gate?', stroll: 'Walked the walls that we don’t have. All in order.', yes: 'Understood. I will count on it.', no: 'Understood.', glad: 'Hm. At ease.' } },
  { id: 'kvetka', name: 'Kvetka', trade: 'weaver', look: ['#A8622E', '#2F8F83', '#E3A57C', 'long'], gift: ['flax', 12], wishes: ['flax', 'moot', 'well', 'company'],
    who: 'You are Kvetka, a weaver in a small town on the river. You are quick, sharp-tongued and fair. You see patterns in cloth and in people. You remember every promise, and who made it.',
    lines: { hello: 'Kvetka. I weave. What people tell me goes into the cloth, so be careful what you say.', ask: 'I have left a gap in the pattern. {wish} belongs there.', remind: 'The gap in the pattern is still there. It still says {wish}.', thank: 'The pattern is complete, and it is good. This piece is for you. Don’t wash it hot.', invite: 'Four weavers from my old town saw the pattern and asked where it was made. Now they are here.',
      help: 'I untangled the ropes on the site. You had been pulling at the wrong end for days.', party: 'We hung all the cloth in the lane to dry. It looked like a feast, so it became one.', friend: '{other} noticed the one wrong thread, and only told me. That is taste.', quarrel: '{other} said my colours were “brave”. I know what that means.', peace: '{other} wears the brave colours now. Every day. I have won so hard that I am touched.', speak: '{other} doesn’t say it, but I see it in how they walk: {wish}. Somebody should do something.',
      cross: 'I am weaving a big one of the market square. You are in it. It is not a good likeness.', leave: 'I have cut the thread. One does not do that lightly.', back: 'I kept seeing this place in the cloth. In the end I followed it.', stroll: 'I watched who walks with whom today. I could tell you things. I won’t.', yes: 'I am weaving that in. In red.', no: 'I am weaving that in too.', glad: 'That was well said. Who helped you?' } },
];
const OF = Object.fromEntries(FOLK.map((f) => [f.id, f]));

/** The part of a saved city that is about its people, made anew if it is missing or can't be read. */
export function folkOf(city, seed = 1) {
  const f = city.folk, number = Number.isFinite;
  const fine = f && [f.seed, f.next, f.count].every(number) && Array.isArray(f.log) && f.log.every((l) => number(l.at) && typeof l.text === 'string') && f.ties && typeof f.ties === 'object' && Array.isArray(f.all)
    && f.all.every((c) => Object.hasOwn(OF, c.id) && [c.home, c.heart, c.away, c.kept].every(number) && [c.had, c.facts, c.past].every((l) => Array.isArray(l) && l.every((t) => typeof t === 'string')) && (!c.wish || Object.hasOwn(WISHES, c.wish.id)) && (!c.now || typeof c.now.words === 'string'));
  if (!fine) city.folk = { seed, next: city.minutes + 60, count: 0, all: [], ties: {}, log: [], due: null };
  return city.folk;
}
export const nameOf = (c) => OF[c.id].name;
export const personOf = (c) => OF[c.id];
export const here = (city) => city.folk.all.filter((c) => !c.away);
const homeOf = (city, c) => city.items.find((i) => i.id === c.home && i.kind === 'home');
const pair = (a, b) => [a.id, b.id].sort().join();
export const tie = (city, a, b) => city.folk.ties[pair(a, b)] || 0;
export const bind = (city, a, b, n) => { city.folk.ties[pair(a, b)] = Math.max(-2, Math.min(2, n)); };
export const feels = (c) => (c.heart < 2 ? 'angry with you' : c.heart < 3 ? 'losing patience with you' : c.heart < 4 ? 'making up their mind about you' : c.heart < BEST ? 'glad to live here' : 'at home here for good');
const heart = (c, by) => { c.heart = Math.max(0, Math.min(BEST, c.heart + by)); };
const learn = (c, text) => { c.facts = [...c.facts, text.slice(0, 160)].slice(-FACTS); };
const tell = (city, text) => { city.folk.log = [...city.folk.log, { at: city.minutes, text }].slice(-LOG); return text; };
const cheer = (city, home, far, by) => { for (const h of city.items) if (h.kind === 'home' && !h.left && h.people && (h === home || close(h, home, far))) h.mood = Math.max(0, Math.min(100, h.mood + by)); };
const luck = (city, c, what, n) => chance(city.folk.seed, c.id, city.folk.count, what) % n;

/** The homes that have room for one more neighbour with a name. */
const free = (city) => { const held = new Set(here(city).map((c) => c.home)); return city.items.filter((i) => i.kind === 'home' && !i.left && i.people > 0 && !held.has(i.id)); };
const able = (city, id) => { const w = WISHES[id]; return w.kind ? (KINDS[w.kind].stage || 0) <= city.best : w.fits(city); };
/** What somebody could wish for now: first what suits them, later anything. */
const wishing = (city, c, home) => { const open = (id) => able(city, id) && !WISHES[id].done(city, home) && !c.had.includes(id), own = OF[c.id].wishes.filter(open); return own.length ? own : Object.keys(WISHES).filter(open); };
/** Some just don't get on. Who that is differs from city to city. */
export const clash = (city, a, b) => chance(city.folk.seed, 'clash', pair(a, b)) % 3 === 0;

/** Once an hour or so: who comes, whose wish came true, who sails away, and who wants to decide something. Returns news. */
export function stir(city) {
  const f = folkOf(city), news = [], now = city.minutes;
  for (const c of here(city)) {
    let home = homeOf(city, c);
    if (!home || !home.people) { // their home is gone, so they look for another
      home = free(city)[0];
      if (!home) { c.away = now; c.now = null; c.wish = null; heart(c, -1); news.push(tell(city, `${nameOf(c)} found no home here any more and sailed away.`)); continue; }
      c.home = home.id; learn(c, 'You lost your home and had to move to another one.');
    }
    if (c.wish && WISHES[c.wish.id].done(city, home)) {
      const { id, promised } = c.wish;
      heart(c, promised ? 2 : 1); c.kept += promised ? 1 : 0; c.had = [...c.had, id]; c.wish = null; c.glad = id; c.now = null;
      learn(c, `The city now has what you had wished for: ${WISHES[id].text}.${promised ? ' The mayor had promised it.' : ''}`);
    }
    if (c.wish && !c.wish.promised && now - c.wish.at > GIVES_UP) { c.had = [...c.had, c.wish.id]; learn(c, `You gave up your wish: ${WISHES[c.wish.id].text}.`); c.wish = null; }
    if (c.sails && now >= c.sails) { c.away = now; c.sails = 0; c.now = null; c.wish = null; news.push(tell(city, `${nameOf(c)} has sailed away.`)); for (const o of here(city)) if (tie(city, c, o) > 0) { heart(o, -1); learn(o, `Your friend ${nameOf(c)} sailed away.`); } continue; }
    if (c.now && !c.now.said && now - c.now.at > WAITS) c.now = { ...c.now, said: 'late' };
  }
  const left = FOLK.filter((p) => !f.all.some((c) => c.id === p.id)), home = free(city)[0];
  if (left.length && home && people(city) >= FROM[f.all.length]) {
    const p = left[chance(f.seed, 'who', f.all.length) % left.length], places = free(city);
    const c = { id: p.id, home: places[chance(f.seed, 'where', p.id) % places.length].id, heart: 3, kept: 0, away: 0, sails: 0, wish: null, had: [], glad: '', past: [], facts: [`You moved to this ${STAGES[city.best].name.toLowerCase()}.`], now: null };
    f.all.push(c); f.count++;
    news.push(tell(city, `${p.name}, a${/^[aeiou]/.test(p.trade) ? 'n' : ''} ${p.trade}, has moved in.`));
    settle(city, c, { id: 'hello', line: p.lines.hello });
  }
  if (f.due || now < f.next) return news;
  // Whoever has most to say comes first: a wish that came true, then those who have been quiet longest.
  const can = f.all.filter((c) => (c.away ? now - c.away > AWAY && c.heart > 0 && free(city).length : !c.sails && !(c.now && !c.now.said)));
  if (!can.length) return news;
  const next = can.find((c) => c.glad) || can.sort((a, b) => (a.turn || 0) - (b.turn || 0) || chance(f.seed, a.id, f.count) - chance(f.seed, b.id, f.count))[0];
  f.next = now + PAUSE; f.count++;
  next.turn = f.count;
  f.due = { id: next.id };
  return news;
}
/** Who wants to decide something now, or null. */
export const due = (city) => { const f = city.folk; return f?.due ? f.all.find((c) => c.id === f.due.id) || null : null; };

/** The fair moves of somebody, three at most, in an order that a seed shuffles. */
export function menu(city, c) {
  const p = OF[c.id], home = homeOf(city, c), all = [];
  const say = (id, does, more = {}) => all.push({ id, does, line: p.lines[id].replace('{other}', more.other ? OF[more.other].name : '').replace('{wish}', more.wish ? WISHES[more.wish].text : '').replace(/(^|[.!?…] )([a-z])/g, (_, a, b) => a + b.toUpperCase()), ...more });
  if (c.away) {
    const mood = city.items.filter((i) => i.kind === 'home' && i.people), content = mood.reduce((n, i) => n + i.mood, 0) / Math.max(1, mood.length);
    if (content >= 50) say('back', 'Say that you have come back to the city, because you missed it.');
    all.push({ id: 'stay-away', does: 'Stay where you are for now.', line: '' });
    return all;
  }
  if (!home) return [{ id: 'stroll', does: 'Take a walk.', line: p.lines.stroll }];
  const others = here(city).filter((o) => o !== c && !o.sails), other = others[luck(city, c, 'other', others.length || 1)], bond = other && tie(city, c, other);
  const wishes = wishing(city, c, home), wish = wishes[luck(city, c, 'wish', wishes.length || 1)];
  const site = city.items.some((i) => i.left > 60 && i.kind !== 'road') || city.items.some((i) => i.hurt);
  if (c.glad) { say('thank', `Thank the mayor to their face for the wish that you had made: ${WISHES[c.glad].text}. Say that you have brought them a gift.`); say('invite', `Say that friends of yours will move here, now that the city has what you had wished for: ${WISHES[c.glad].text}.`); }
  if (c.heart <= 1 && !c.glad) say('leave', 'Say that you will leave the city on the next boat.');
  if (c.wish && !c.glad) { say('remind', `Remind the mayor that you still wish for this: ${WISHES[c.wish.id].text}.`, { wish: c.wish.id }); if (c.heart < 3 || home.mood < 40) say('cross', 'Tell the mayor that you and your neighbours are annoyed, without an insult.'); } else if (wish && !c.glad) say('ask', `Ask the mayor of the city for ${WISHES[wish].text}.`, { wish });
  if (site && !c.glad && c.heart >= 3) say('help', 'Tell how you lent a hand in the city today.');
  if (c.glad) return shuffled(city, c, all);
  if (other && bond < 0) say('peace', `Tell how you and ${OF[other.id].name} made peace.`, { other: other.id });
  if (other && (bond > 0 || (!bond && !clash(city, c, other))) && bond < 2) say('friend', `Tell how you and ${OF[other.id].name} became better friends.`, { other: other.id });
  if (other && bond <= 0 && bond > -2 && (clash(city, c, other) || home.mood < 40)) say('quarrel', `Grumble to the mayor about ${OF[other.id].name}, with whom you quarrelled.`, { other: other.id });
  if (other?.wish && bond > 0) say('speak', `Ask the mayor to give ${OF[other.id].name} what they wish for: ${WISHES[other.wish.id].text}.`, { other: other.id, wish: other.wish.id });
  if (home.mood >= 60 && c.heart >= 3) say('party', 'Tell about the small feast in your street last night.');
  say('stroll', 'Tell what you saw on a walk through the city.');
  return shuffled(city, c, all);
}
function shuffled(city, c, all) {
  const fresh = all.filter((m) => !c.past.includes(m.id)), fair = fresh.length ? fresh : all; // nobody does the same thing again and again
  return fair.map((m) => [chance(city.folk.seed, c.id, city.folk.count, m.id), m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m).slice(0, 3); // with more, a model takes the most obvious one each time
}
/** What the seed picks when no model answers. */
export const pick = (city, c, moves) => moves[luck(city, c, 'pick', moves.length)];
/** What goes to the model's door (server/pip-node). Only words of the game's own are in it. */
export const question = (city, c, moves) => ({ who: `${OF[c.id].who} You are ${feels(c).replace('with you', 'with the mayor').replace('about you', 'about the mayor').replace('their mind', 'your mind')}. You speak to the mayor of the city. Call the mayor you, never he or she.`,
  says: [OF[c.id].lines.stroll, OF[c.id].lines.party, OF[c.id].lines.cross], remembers: c.facts, moves: moves.map(({ id, does }) => ({ id, does })), language: 'en' });

/** Somebody does what they decided. `words` are the model's, if there are any. Returns news. */
export function settle(city, c, move, words) {
  const f = city.folk, name = nameOf(c), news = [], home = homeOf(city, c), other = f.all.find((o) => o.id === move.other), with2 = other && nameOf(other);
  const say = (text) => news.push(tell(city, text));
  if (f.due?.id === c.id) f.due = null;
  if (move.id === 'stay-away') { c.away = city.minutes; return news; } // thinks about it again in some days
  c.past = [...c.past, move.id].slice(-3); c.now = { id: move.id, words: words || move.line, own: Boolean(words), at: city.minutes, wish: move.wish, other: move.other };
  switch (move.id) {
    case 'ask': c.wish = { id: move.wish, at: city.minutes, promised: false }; say(`${name} wishes for ${WISHES[move.wish].text}.`); break;
    case 'remind': if (city.minutes - c.wish.at > 2 * DAY) heart(c, c.wish.promised ? -1 : -0.5); break;
    case 'thank': { const [good, n] = OF[c.id].gift, most = room(city); city.goods[good] = Math.max(city.goods[good], Math.min(most, city.goods[good] + n)); c.glad = ''; say(`${name} brought ${n} ${good} as a thank-you.`); break; }
    case 'invite': { let came = 0; for (const h of city.items) if (came < 4 && h.kind === 'home' && !h.left && h.people < holds(city, h) && fed(city) && supply(city, h)) { h.people++; came++; } c.glad = ''; say(came ? `${came === 1 ? 'A friend' : `${came} friends`} of ${name} moved in.` : `Friends of ${name} came, but found no free home.`); break; }
    case 'help': {
      const hurt = city.items.find((i) => i.hurt), site = city.items.filter((i) => i.left > 60 && i.kind !== 'road').sort((a, b) => b.left - a.left)[0];
      if (hurt) { hurt.hurt = 0; say(`${name} lent a hand, and the ${KINDS[hurt.kind].name.toLowerCase()} works again.`); }
      else if (site) { site.left = Math.ceil(site.left - Math.min(240, site.left / 2)); say(`${name} helped to build. The ${KINDS[site.kind].name.toLowerCase()} is ready sooner.`); }
      break;
    }
    case 'party': cheer(city, home, 9, 10); say(`A small feast in the street of ${name}. The neighbours are in a good mood.`); break;
    case 'friend': bind(city, c, other, tie(city, c, other) + 1); learn(other, `You and ${name} became better friends.`); say(`${name} and ${with2} are ${tie(city, c, other) > 1 ? 'close friends' : 'friends'}.`); break;
    case 'quarrel': bind(city, c, other, tie(city, c, other) - 1); cheer(city, home, 0, -6); { const h = homeOf(city, other); if (h) cheer(city, h, 0, -6); } learn(other, `You and ${name} quarrelled.`); say(`${name} and ${with2} have quarrelled.`); break;
    case 'peace': bind(city, c, other, 1); learn(other, `You and ${name} made peace.`); say(`${name} and ${with2} have made peace.`); break;
    case 'speak': say(`${name} spoke up for ${with2}.`); break;
    case 'cross': cheer(city, home, 6, -5); say(`${name} complains, and the neighbours nod.`); break;
    case 'leave': c.sails = city.minutes + PACKS; say(`${name} wants to leave on the next boat.`); break;
    case 'back': c.away = 0; c.home = (free(city)[0] || home)?.id ?? c.home; c.heart = Math.max(3, c.heart); say(`${name} has come back.`); break;
    default:
  }
  const did = { thank: 'You brought the mayor a gift.', invite: 'You invited friends to live here.', help: 'You lent a hand in the city.', party: 'You had a small feast in your street.', friend: `You and ${with2} became better friends.`, quarrel: `You quarrelled with ${with2}.`, peace: `You made peace with ${with2}.`, speak: `You spoke up for ${with2}.`, cross: 'You complained about the mayor.', leave: 'You said that you will leave.', back: 'You left the city and came back.', ask: move.wish && `You asked the mayor for ${WISHES[move.wish].text}.`, remind: 'You reminded the mayor of your wish.' }[move.id];
  if (did) learn(c, did);
  return news;
}

/** All that a player can say, for the log of a city on the chain (moves.js). New words only at the end. */
export const SAYS = ['yes', 'no', 'right', 'peace', 'sorry', 'stay', 'go', 'glad'];
/** What the player can say to somebody now: { id, say }. */
export function answers(c) {
  const n = c.now;
  if (!n || n.said || c.away) return [];
  if (['ask', 'remind', 'speak'].includes(n.id)) return [{ id: 'yes', say: 'I will see to it' }, { id: 'no', say: 'Not now' }];
  if (n.id === 'quarrel') return [{ id: 'right', say: 'You are right' }, { id: 'peace', say: 'Make peace, please' }];
  if (n.id === 'cross') return [{ id: 'sorry', say: 'I hear you' }, { id: 'no', say: 'That is how it is' }];
  if (n.id === 'leave') return [{ id: 'stay', say: 'Please stay' }, { id: 'go', say: 'Fair winds' }];
  return [{ id: 'glad', say: 'Good to have you here' }];
}
/** The player answers. Returns news. */
export function reply(city, c, id) {
  const can = answers(c).find((a) => a.id === id), f = city.folk, name = nameOf(c), news = [];
  if (!can) return news;
  const lines = OF[c.id].lines, n = c.now, other = f.all.find((o) => o.id === n.other), end = (line, fact) => { c.now = { ...n, said: id, say: can.say, end: lines[line] }; if (fact) learn(c, fact); };
  if (id === 'yes') { const whose = n.id === 'speak' ? other : c; if (whose?.wish) { whose.wish.promised = true; whose.wish.at = city.minutes; learn(whose, `The mayor promised you ${WISHES[whose.wish.id].text}.`); } if (n.id === 'speak') heart(c, 0.5); end('yes'); }
  if (id === 'no') { heart(c, -0.5); end('no', 'The mayor turned you down.'); }
  if (id === 'right') { heart(c, 1); if (other) { heart(other, -1); learn(other, `The mayor took the side of ${name} against you.`); } end('glad', `The mayor took your side against ${other ? nameOf(other) : 'somebody'}.`); }
  if (id === 'peace' && other) { const calm = c.heart >= 2 && luck(city, c, 'calm', 3) > 0; if (calm) { bind(city, c, other, 0); news.push(tell(city, `${name} and ${nameOf(other)} shook hands.`)); } end(calm ? 'yes' : 'no', calm ? `You shook hands with ${nameOf(other)}, because the mayor asked.` : 'The mayor asked you for peace, and you were not ready.'); }
  if (id === 'sorry') { heart(c, 0.5); end('yes', 'The mayor listened to your complaint.'); }
  if (id === 'stay') { const stays = c.kept > 0 || luck(city, c, 'stay', 2) === 0; if (stays) { c.sails = 0; c.heart = Math.max(2, c.heart); news.push(tell(city, `${name} stays after all.`)); } end(stays ? 'glad' : 'no', stays ? 'The mayor asked you to stay, and you did.' : 'The mayor asked you to stay, but it was too late.'); }
  if (id === 'go') end('glad', 'The mayor wished you fair winds.');
  if (id === 'glad') { heart(c, 0.25); end('glad', 'The mayor said it is good to have you here.'); }
  return news;
}
/** Those who said something that matters and wait for an answer. */
export const waiting = (city) => here(city).filter((c) => answers(c).length > 1 || (answers(c).length && ['hello', 'thank', 'back'].includes(c.now.id)));
/** Who lives in a home, if it is somebody with a name. */
export const livesIn = (city, home) => here(city).find((c) => c.home === home?.id);

/** What a block has drawn for a city of the chain counts from its midnight on: the number for its luck, and its owner's animal. */
function turn(city) {
  const n = city.turn; if (!n || city.minutes < n.at) return;
  city.polis.seed = n.seed; if (n.spirit) city.spirit = n.spirit; else delete city.spirit; delete city.turn;
}
/** Lets time go by for the city and its people. With `slow`, a decision is left to whoever asks a model for it: see `due`. */
export function live(city, minutes, slow) {
  const news = [];
  folkOf(city);
  for (let left = minutes; left > 0;) {
    turn(city);
    const step = Math.min(left, 60 - city.minutes % 60);
    news.push(...pass(city, step));
    left -= step;
    if (city.minutes % 60) continue;
    news.push(...stir(city));
    if (!slow) decide(city);
  }
  return news;
}
/** The one whose turn it is does something: what a model picked from the menu, if that is still possible, else what the seed picks. */
export function decide(city, picked, words) {
  const c = due(city);
  if (!c) return [];
  const moves = menu(city, c), same = picked && moves.find((m) => m.id === picked.id && m.other === picked.other && m.wish === picked.wish);
  return settle(city, c, same || pick(city, c, moves), same && words);
}
