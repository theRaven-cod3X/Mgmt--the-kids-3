// The written lines of the Dog and the Cat, the two characters of the game who stand for order and for chaos, and of Mother
// Earth. The player hears them only through Pip, who puts on a costume. This file is the one source of these lines. Pip's
// model may choose one of them by its number and writes nothing. The voices, the moments and the numbers are also meant
// for the chain, so a number is never used again for another line: new lines go to the end of a list. All of it is made
// up for this game and is no old folklore.
export const SPEAKERS = { 2: { name: 'Pip as the dog', who: 'You are the Dog. You stand for order. You are loyal, brief and a little too serious.' }, 3: { name: 'Pip as the cat', who: 'You are the Cat. You stand for chaos. You are quick and cheeky, and nothing is your fault.' }, 4: { name: 'Mother Earth', who: '' },
  5: { name: 'Pip as the rat', who: 'You are the Rat. You are quick, thrifty and a little proud.' }, 6: { name: 'Pip as the ox', who: 'You are the Ox. You are calm and patient.' }, 7: { name: 'Pip as the tiger', who: 'You are the Tiger. You are brave, with one sore point.' },
  8: { name: 'Pip as the rabbit', who: 'You are the Rabbit. You are light and clever.' }, 9: { name: 'Pip as the dragon', who: 'You are the Dragon. You are grand and kind.' }, 10: { name: 'Pip as the snake', who: 'You are the Snake. You are quiet and wise.' },
  11: { name: 'Pip as the horse', who: 'You are the Horse. You are restless and friendly.' }, 12: { name: 'Pip as the goat', who: 'You are the Goat. You are gentle and good in company.' }, 13: { name: 'Pip as the monkey', who: 'You are the Monkey. You are cheeky and helpful.' },
  14: { name: 'Pip as the rooster', who: 'You are the Rooster. You are punctual and loud.' }, 15: { name: 'Pip as the pig', who: 'You are the Pig. You are kind and never in a hurry.' } };
export const DOG = 2, CAT = 3, EARTH = 4;
/** The voices of the twelve animals of the zodiac. Their dog is the Dog. */
export const VOICE = { rat: 5, ox: 6, tiger: 7, rabbit: 8, dragon: 9, snake: 10, horse: 11, goat: 12, monkey: 13, rooster: 14, dog: DOG, pig: 15 };
/** When somebody speaks. 1 to 13 belong to the whole game, and from 20 on to the city. */
export const MOMENTS = { start: 1, before: 2, stays: 3, doubles: 4, settled: 5, wrong: 6, ready: 7, city: 8, law: 9, trouble: 10, home: 11, temple: 12, wish: 13, wild: 14, press: 20, stall: 21, fish: 22, street: 23, sent: 24, played: 25, comes: 30, helps: 31, year: 32, race: 33, twelve: 34 };
export const STORY = [
  'In the beginning there was only Mother Earth, asleep under the water.', 'She breathed in, and everything stood still. She breathed out, and everything ran.',
  'From the breath that stood still came the first dog. He lay down beside her and kept watch.', 'From the breath that ran came the first cat. She was gone before anybody could name her.',
  'Where only the dog was, nothing grew. Where only the cat was, nothing stayed.', 'So Mother Earth laid a board between them and said: play. Every world is one of their games.',
];
/** The old tale of the race, told when the first animal of the zodiac comes to a city. The last sentence is made up for this game. */
export const TALE = [
  'Long ago the Jade Emperor looked for names for the years. He called the animals to a race across a wide river.', 'The rat rode on the ox and jumped off first. The tiger fought the current, and the rabbit rode on a log.',
  'The dragon came late, because he had stopped to bring rain. The snake came on the horse’s hoof and startled it.', 'The goat, the monkey and the rooster shared a raft. The dog had played in the water, and the pig had stopped to eat.',
  'The cat was not there. Some say that the rat forgot to wake her.', 'Since then the twelve have walked along the rivers. Now and then they like a town so much that they stay.',
];
const LINES = {
  [DOG]: {
    1: ['I was first. I have been sitting here ever since.'],
    2: ['Put your cells close together. They like company.', 'I will count for you. That is not boring. It is counting.'],
    3: ['Look, it stays. I could watch this block all day.'],
    4: ['There is more ground now. I will need a longer walk.'],
    5: ['It is quiet here now. This can become land.'],
    6: ['One answer was wrong. We counted again, and now it is right.'],
    7: ['It stands still. All of it. I am so proud that I must sit down.'],
    8: ['A city needs a fence, a well and a dog. You have the dog.'],
    9: ['A law is a promise that everybody can read.'],
    10: ['Trouble comes tomorrow. Today we get ready.'],
    11: ['You are back. I waited at the door. I was not worried.'],
    12: ['Quiet here, please. Somebody older than us is speaking.'],
    13: ['You said it, and you did it. That is all I ever wanted.'],
    14: ['It is moving. I barked at it. It is still moving.'],
    20: ['Good that you are here. I have counted the houses. All of them are still there.', 'This one belongs to nobody. So I watch over it.', 'I chased the cat today. It was for her own good.', 'I heard a noise. It was me. I am still looking into it.'],
    21: ['Somebody ran through the stall. I will find out who. It may have been me.'],
    22: ['Three fish are missing. I have written down all three names.'],
    23: ['The street is for carts. I told them so while running.'],
    24: ['Order is back. You may pet me now.'],
    25: ['I will look the other way. Once.'],
    30: ['I could have been first. But there was so much water, and it was so good.'], 31: ['I know where everything is. I buried most of it.'], 32: ['My year. I have told the cats. They nodded. I do not trust it.'],
    34: ['Twelve came. I counted them. Then I counted the cat.'],
  },
  [CAT]: {
    1: ['He was first because I was busy.'],
    2: ['Put them anywhere. That is what I do.', 'Go on, start something. I want to see what it does.'],
    3: ['Very tidy. Shall I sit on it?'],
    4: ['More room! I have already been everywhere.'],
    5: ['It sleeps. Do not wake it. I know I will.'],
    6: ['Even I would not have drawn it like that.'],
    7: ['Finished? Good. Now it can get interesting.'],
    8: ['A city! With so many things on so many edges.'],
    9: ['I like laws. They tell me where to begin.'],
    10: ['Something is coming. I have not decided whether it was me.'],
    11: ['You were away? I have been using your chair.'],
    12: ['Even I walk softly here. Nearly.'],
    13: ['They got what they wanted. Now they will want something else.'],
    14: ['Now that is a board! Nobody knows what it is, least of all me.'],
    20: ['You may look. Touching costs a fish.', 'She belongs to nobody. Nobody has complained.', 'The dog believes that he chases me. I let him. It keeps him fit.', 'I was not there, and it was like that when I came.'],
    21: ['The stall was tired. I helped it lie down.'],
    22: ['What fish? Oh, that fish. No.'],
    23: ['We were here first. The street came later.'],
    24: ['Fine. We were finished anyway.'],
    25: ['Wise. There will be something at your door.'],
    33: ['Twelve places, and nobody woke me. I am not angry. Ask the rat.'],
    34: ['You found all twelve. The thirteenth sat behind you the whole time.'],
  },
  [EARTH]: { 1: ['Play, you two. I am only resting my eyes.'], 7: ['So this is what you made of it. Come, it is warm enough to stand on.'] },
  5: { 30: ['I am small, I am first, and I have already seen your granary.'], 31: ['I count everything in here. Twice with my eyes, once with my teeth.'], 32: ['My year. Fill the stores. I will do the counting.'] },
  6: { 30: ['Good soil. I stopped walking, so it must be good.'], 31: ['Slow is also a speed.'], 32: ['My year. We begin early, and we do not hurry.'] },
  7: { 30: ['I came third. I do not talk about the river.'], 31: ['I know what waits out there. It knows me too.'], 32: ['My year. The wolves have asked for another date.'] },
  8: { 30: ['I came by the short way. There is always one.'], 31: ['Straight ahead is for people who do not know the meadow.'], 32: ['My year. Put on light shoes.'] },
  9: { 30: ['I was late. Somebody needed rain.'], 31: ['That cloud is mine. The others only follow it.'], 32: ['My year. No dry wind. I have spoken to it.'] },
  10: { 30: ['Do not be startled. The horse already did that for all of us.'], 31: ['A warm stone and a quiet day. That helps against nearly everything.'], 32: ['My year. First we rest well, and then we begin.'] },
  11: { 30: ['I was nearly sixth. Ask me anything, but not about the snake.'], 31: ['I know every road here. The best one is the next one.'], 32: ['My year. Let the carts roll.'] },
  12: { 30: ['Three of us crossed on one raft, and nobody pushed. That is the whole secret.'], 31: ['The view is better up here. So is the grass.'], 32: ['My year. The music goes on a day longer.'] },
  13: { 30: ['I held the branch away for the others. I let go of it only once.'], 31: ['I have a riddle for you. I also have your hat.'], 32: ['My year. One more swap a day. What is in that pocket?'] },
  14: { 30: ['I found the raft. I mention it every morning.'], 31: ['Somebody has to say that it is morning. I say it to everybody.'], 32: ['My year. Up, builders! The sun is already at work.'] },
  15: { 30: ['Am I the last? Then there was enough time for lunch.'], 31: ['There are mushrooms under the oak. I left you some. Some.'], 32: ['My year. Sit down, everybody. The table is long.'] },
};
/** One line, by its number from 1, or null. */
export const line = (voice, moment, n) => LINES[voice]?.[moment]?.[n - 1] ?? null;
/** The numbers that fit now. The one said last is left out if there is another. */
export function fitting(voice, moment, last = 0) {
  const all = (LINES[voice]?.[moment] || []).map((_, i) => i + 1), rest = all.filter((n) => n !== last);
  return rest.length ? rest : all;
}
/** The fixed rule, without a model: the lines come one after another. */
export const next = (voice, moment, last = 0) => fitting(voice, moment, last).find((n) => n > last) || fitting(voice, moment, last)[0] || 0;
/** What goes to the model's door: only lines of this file. It answers with the number of one of them. */
export const question = (voice, moment, last) => ({ who: SPEAKERS[voice].who, says: [], remembers: [], written: true, language: 'en', moves: fitting(voice, moment, last).map((n) => ({ id: String(n), does: line(voice, moment, n) })) });

/** The hoods of the other animals: `put` colours squares, and `both` does it on both sides. */
const hood = (put, both, fur, light) => { put(4, 2, fur, 11, 5); put(5, 1, fur, 9, 1); both(1, 5, fur, 3, 4); both(1, 9, light); both(2, 12, light); both(4, 15, light); };
const HOODS = {
  [VOICE.rat](put, both) { hood(put, both, '#8C8794', '#D8D3DC'); both(1, 0, '#8C8794', 4, 4); both(2, 1, '#EFA3A0', 2, 2); put(8, 2, '#F0B63A', 3); both(-1, 14, '#D8D3DC', 4); },
  [VOICE.ox](put, both) { hood(put, both, '#7A4A2B', '#E9DFC8'); both(1, 0, '#E9DFC8', 2, 2); both(2, 2, '#E9DFC8', 2); both(0, 4, '#5E3720', 3, 2); put(7, 1, '#5E3720', 5, 3); put(8, 4, '#C8352F', 3); put(8, 18, '#F0B63A', 3); },
  [VOICE.tiger](put, both) { const dark = '#24130A'; hood(put, both, '#E8892B', '#FFFAEE'); both(2, 1, '#E8892B', 3, 3); both(3, 2, '#FFFAEE'); put(9, 1, dark, 1, 4); put(7, 2, dark, 5); put(8, 4, dark, 3); both(4, 3, dark, 1, 3); both(1, 6, dark, 2); both(1, 8, dark, 2); both(-1, 14, '#FFFAEE', 4); },
  [VOICE.rabbit](put, both) { hood(put, both, '#F3EADC', '#FFFAEE'); both(4, -1, '#F3EADC', 4, 4); both(5, -1, '#EFA3A0', 2, 4); put(8, 3, '#C8352F', 3); both(7, 4, '#2C62B4'); put(8, 19, '#FFFAEE', 3, 2); },
  [VOICE.dragon](put, both) { hood(put, both, '#2F8F5B', '#F0B63A'); both(3, 0, '#F0B63A', 1, 3); both(1, 0, '#F0B63A', 2); both(2, 1, '#F0B63A'); put(8, 0, '#C8352F', 3, 3); put(9, 3, '#C8352F', 1, 3); both(1, 5, '#1F6B43', 2, 4); both(-1, 13, '#F0B63A', 4); both(-1, 14, '#F0B63A', 1, 3); },
  [VOICE.snake](put, both) { hood(put, both, '#4E9B57', '#D9E8B0'); both(0, 4, '#4E9B57', 4, 6); both(1, 5, '#D9E8B0', 1, 4); for (const [x, y] of [[9, 2], [8, 3], [10, 3], [9, 4]]) put(x, y, '#F0B63A'); put(9, 18, '#C8352F', 1, 2); put(8, 20, '#C8352F'); put(10, 20, '#C8352F'); },
  [VOICE.horse](put, both) { hood(put, both, '#A8642F', '#F3E3C3'); both(4, -1, '#A8642F', 2, 4); both(4, 0, '#EFA3A0', 1, 2); put(8, -1, '#3A2418', 3, 5); put(9, 4, '#3A2418', 1, 2); both(0, 9, '#C8352F', 3); put(8, 1, '#3A2418', 4); },
  [VOICE.goat](put, both) { hood(put, both, '#EDE6DA', '#FFFAEE'); both(3, 0, '#8A7A66', 2, 2); both(1, 0, '#8A7A66', 2); both(0, 1, '#8A7A66', 1, 3); both(0, 5, '#CFC4B2', 3, 2); put(8, 19, '#FFFAEE', 3, 2); put(8, 4, '#2C62B4', 3); },
  [VOICE.monkey](put, both) { hood(put, both, '#7B4A2A', '#F0CFA6'); both(-1, 6, '#7B4A2A', 3, 4); both(0, 7, '#F0CFA6', 1, 2); both(5, 5, '#F0CFA6', 4, 2); put(8, 0, '#7B4A2A', 2); put(6, 1, '#C8352F', 7); put(9, 1, '#F0B63A'); },
  [VOICE.rooster](put, both) { hood(put, both, '#FFFAEE', '#F0B63A'); put(6, -1, '#C8352F', 2, 3); put(9, -1, '#C8352F', 2, 3); put(12, 0, '#C8352F', 2, 2); put(6, 1, '#C8352F', 8); put(8, 15, '#F0B63A', 3, 2); put(9, 17, '#F0B63A'); both(7, 18, '#C8352F', 1, 3); },
  [VOICE.pig](put, both) { hood(put, both, '#EFA3A0', '#F9D0CC'); both(2, 0, '#EFA3A0', 3, 3); both(2, 2, '#D98280', 2, 2); put(6, 14, '#D98280', 7); put(6, 15, '#F9D0CC', 7, 3); both(7, 16, '#8A3F40'); put(8, 2, '#79B26B', 3); },
};
/** Pip's face with the costume over it. `face` is wolf.svg as a loaded picture, drawn in squares, and so is the costume. */
export function costume(canvas, face, voice) {
  const c = canvas.getContext('2d'), k = canvas.width / 230, put = (x, y, colour, w = 1, h = 1) => { c.fillStyle = colour; for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) c.fillRect((20.5 + (x + u) * 10) * k, (15.5 + (y + v) * 10) * k, 9 * k, 9 * k); };
  const both = (x, y, colour, w = 1, h = 1) => { put(x, y, colour, w, h); put(19 - x - w, y, colour, w, h); };
  c.clearRect(0, 0, canvas.width, canvas.height); c.drawImage(face, 0, 0, canvas.width, canvas.height);
  c.fillStyle = '#1B1446'; c.fillRect(24 * k, 15 * k, 182 * k, 51 * k); // the wolf's own ears are under the hood
  if (voice === DOG) {
    const fur = '#B9793F', dark = '#8A5630', light = '#F3E3C3';
    put(4, 2, fur, 11, 5); put(5, 1, fur, 9, 1); put(8, 1, light, 3, 6); both(1, 3, dark, 3, 1); both(0, 4, dark, 4, 8); both(1, 12, dark, 2, 1); both(1, 5, fur, 1, 5);
    both(3, 12, light); both(4, 15, light); // the string that holds it
    put(5, 19, '#D8402F', 9); put(9, 19, '#FFC857');
  } else if (HOODS[voice]) HOODS[voice](put, both);
  else {
    const fur = '#E08A34', light = '#FFE9C9', pink = '#E79A9A';
    both(2, 0, fur); both(2, 1, fur, 2); both(2, 2, fur, 3); both(2, 3, fur, 4, 2); both(3, 2, pink); both(3, 3, pink, 2, 2); put(3, 5, fur, 13, 2); put(5, 4, fur, 9, 1); for (const x of [6, 9, 12]) put(x, 4, '#A8541F', 1, 3);
    both(1, 5, fur, 2, 4); both(1, 9, light); both(2, 12, light); both(4, 15, light);
    put(8, 17, pink, 3); both(-1, 13, light, 4); both(-1, 15, light, 4); // whiskers
  }
}
