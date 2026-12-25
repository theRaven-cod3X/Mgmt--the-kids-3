// The written lines of the Dog and the Cat, the two characters of the game who stand for order and for chaos, and of Mother
// Earth. The player hears them only through Pip, who puts on a costume. This file is the one source of these lines. Pip's
// model may choose one of them by its number and writes nothing. The voices, the moments and the numbers are also meant
// for the chain, so a number is never used again for another line: new lines go to the end of a list. All of it is made
// up for this game and is no old folklore.
export const SPEAKERS = { 2: { name: 'Pip as the dog', who: 'You are the Dog. You stand for order. You are loyal, brief and a little too serious.' }, 3: { name: 'Pip as the cat', who: 'You are the Cat. You stand for chaos. You are quick and cheeky, and nothing is your fault.' }, 4: { name: 'Mother Earth', who: '' } };
export const DOG = 2, CAT = 3, EARTH = 4;
/** When somebody speaks. 1 to 13 belong to the whole game, and from 20 on to the city. */
export const MOMENTS = { start: 1, before: 2, stays: 3, doubles: 4, settled: 5, wrong: 6, ready: 7, city: 8, law: 9, trouble: 10, home: 11, temple: 12, wish: 13, wild: 14, press: 20, stall: 21, fish: 22, street: 23, sent: 24, played: 25 };
export const STORY = [
  'In the beginning there was only Mother Earth, asleep under the water.', 'She breathed in, and everything stood still. She breathed out, and everything ran.',
  'From the breath that stood still came the first dog. He lay down beside her and kept watch.', 'From the breath that ran came the first cat. She was gone before anybody could name her.',
  'Where only the dog was, nothing grew. Where only the cat was, nothing stayed.', 'So Mother Earth laid a board between them and said: play. Every world is one of their games.',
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
  },
  [EARTH]: { 1: ['Play, you two. I am only resting my eyes.'], 7: ['So this is what you made of it. Come, it is warm enough to stand on.'] },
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
  } else {
    const fur = '#E08A34', light = '#FFE9C9', pink = '#E79A9A';
    both(2, 0, fur); both(2, 1, fur, 2); both(2, 2, fur, 3); both(2, 3, fur, 4, 2); both(3, 2, pink); both(3, 3, pink, 2, 2); put(3, 5, fur, 13, 2); put(5, 4, fur, 9, 1); for (const x of [6, 9, 12]) put(x, 4, '#A8541F', 1, 3);
    both(1, 5, fur, 2, 4); both(1, 9, light); both(2, 12, light); both(4, 15, light);
    put(8, 17, pink, 3); both(-1, 13, light, 4); both(-1, 15, light, 4); // whiskers
  }
}
