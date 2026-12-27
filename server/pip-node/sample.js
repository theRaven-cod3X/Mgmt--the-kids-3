// The chain's daily question to a computer that speaks for Pip (tools/dukat-chain/dukat/proof.go). From the number of the
// day follow small choices, made up anew each time, so nobody can keep a list of what the model would say. Every
// computer with the same model gives nearly the same letters. Nothing a person asked is in it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pipTopic } from '../../public/pip-chat.js';
import { CHAIN_FAQ } from './chain-faq.js';
import { NONE, TOPICS } from './answer.js';
import { reply, settings } from './model.js';

const PLACES = 32, MENU = 4;
/** @typedef {'answer' | 'characters' | 'beep'} SampleJob */
export const SAMPLE_JOBS = Object.freeze(/** @type {SampleJob[]} */ (['answer', 'characters', 'beep']));

/** Numbers that follow from a text, the same on every computer. @param {string} text @returns {(most: number) => number} */
export function numbersFrom(text) {
  let count = 0;
  return most => createHash('sha256').update(`${text}\n${count++}`).digest().readUIntBE(0, 6) % most;
}
/** @template T @param {readonly T[]} list @param {number} many @param {(most: number) => number} next @returns {T[]} */
export function drawn(list, many, next) {
  const left = [...list];
  return Array.from({ length: Math.min(many, left.length) }, () => left.splice(next(left.length), 1)[0]);
}

const titles = new Map(TOPICS.map(id => [id, pipTopic(id)?.question ?? CHAIN_FAQ.find(entry => entry.id === id)?.question.en ?? id]));
/** The lessons as [question, topic]. @returns {[string, string][]} */
function lessons() {
  const all = /** @type {[string, string][]} */ ([]);
  for (const language of ['en', 'sk', 'cs']) {
    for (const line of readFileSync(new URL(`./lessons/${language}.txt`, import.meta.url), 'utf8').split('\n')) {
      const cut = line.indexOf(': '), topic = line.slice(0, cut);
      if (cut > 0 && topic !== NONE) for (const question of line.slice(cut + 2).split(';')) if (question.trim()) all.push([question.trim(), topic]);
    }
  }
  return all;
}

const WHO = ['a proud god of the sea, easily offended', 'a cheeky cat who loves disorder', 'a loyal dog who likes rules', 'a calm goddess of wisdom', 'a shy spirit of the forest', 'a loud smith who works all night', 'an old miller who saves every grain', 'a curious water sprite'];
const FACTS = ['The player built a well.', 'The player lost a cart in the mud.', 'The player fed a hungry otter.', 'The player stayed away for nine days.', 'The player won against a stronger rival.', 'The player broke a promise.', 'The player planted twelve apple trees.', 'The player closed the city gate at noon.', 'The player gave away the last bread.', 'The player sailed through a storm.', 'The player forgot a friend’s feast.', 'The player found an old bell.'];
const DEEDS = ['praise the player', 'tease the player', 'ask for a small favour', 'be offended', 'tell an old story', 'warn about a storm', 'invite the player to a feast', 'say nothing and wait', 'thank the player', 'suggest a trip'];

// Beep's plans for tomorrow's lantern games (tools/dukat-chain/mining/beep.go), a, b, c and d in the answer. The model
// chooses one for each animal a world can begin with. What each animal is like today comes from the number of the day.
const PLANS = ['chase the squares that the player draws', 'take the lanterns before the player reaches them', 'spread over the whole board, where nobody expects it', 'crowd out Pip, who helps the player'];
const ANIMALS = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'];
const MOODS = ['sleeps in the middle of the board', 'runs in circles', 'keeps close to the edge', 'guards the lanterns', 'follows Pip everywhere', 'grows fast', 'falls apart quickly', 'stands quite still', 'has many gaps', 'throws gliders in all directions'];
const YESTERDAY = ['The player won easily.', 'The player lost most rounds.', 'The player lit every lantern.', 'Hardly any lantern was lit.', 'Pip helped a lot.', 'Pip was no help.', 'The player drew only a few squares.', 'The player filled the board.'];

// What Beep does to the first planet tomorrow (tools/dukat-chain/dukat/event.go), again a, b, c and d. It is the last letter.
const EVENTS = ['let your guards play cards all night, so they notice the player late', 'give your guards coffee, so they notice the player early', 'send a storm that throws down trees, so the player finds wood', 'think all day and do nothing'];
const WEATHER = ['It is foggy.', 'It is hot.', 'It is windy.', 'It is very quiet.', 'It smells of rain.', 'It snows.'];

/** One request for each animal, in the order of the years, and one for the event. The letter is a choice's place in PLANS or EVENTS, wherever the menu had it.
 * @param {string} seed @returns {{ order: number[], request: object }[]} */
export function beepRequests(seed) {
  const next = numbersFrom(`dukat-beep/1\n${seed}`), yesterday = drawn(YESTERDAY, 1, next)[0];
  /** @param {string} asks @param {object} about @param {string[]} choices */
  const choose = (asks, about, choices) => {
    const order = drawn([...choices.keys()], choices.length, next), system = `You are Beep, the cunning rival in a board game. You love chaos. The player and little Pip play against you. ${asks} Reply with its number only.`;
    return { order, request: {
      messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify({ ...about, plans: order.map((plan, i) => `${i + 1}: ${choices[plan]}`) }) }],
      ...settings, cache_prompt: false, max_tokens: 2, grammar: 'root ::= "1" | "2" | "3" | "4"',
    } };
  };
  return [...ANIMALS.map(animal => choose('Which of the numbered plans fits this world best?', { world: `The ${animal} ${drawn(MOODS, 1, next)[0]}.`, yesterday }, PLANS)),
    choose('Which of the numbered things do you do tomorrow?', { world: `The guards are ${drawn(['bored', 'tired', 'cheerful', 'hungry', 'proud', 'late'], 1, next)[0]}. ${drawn(WEATHER, 1, next)[0]}`, yesterday }, EVENTS)];
}

/** The 32 requests of one day. @param {'answer' | 'characters'} job @param {string} seed */
export function sampleRequests(job, seed) {
  const next = numbersFrom(`dukat-question/1\n${job}\n${seed}`), all = job === 'answer' ? lessons() : [];
  return Array.from({ length: PLACES }, () => {
    let system, about, menu;
    if (job === 'answer') {
      const [question, topic] = all[next(all.length)];
      menu = drawn([topic, ...drawn(TOPICS.filter(id => id !== topic), MENU - 1, next)], MENU, next).map(id => titles.get(id) ?? id);
      system = 'A person asks something. Which of the numbered questions means the same or comes closest? Reply with its number only.';
      about = { asks: question };
    } else {
      menu = drawn(DEEDS, MENU, next);
      system = 'A character in a game does one of the numbered things. Which one fits the character and what happened best? Reply with its number only.';
      about = { character: WHO[next(WHO.length)], happened: drawn(FACTS, 2, next) };
    }
    return {
      messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify({ ...about, choices: menu.map((text, i) => `${i + 1}: ${text}`) }) }],
      // The same words always meet the same empty memory, so what was asked before changes nothing.
      ...settings, cache_prompt: false, max_tokens: 2, grammar: `root ::= ${menu.map((_, i) => `"${i + 1}"`).join(' | ')}`,
    };
  });
}

const VOICES = 3;
/** The day's news: for each piece, the same thing said by the dog, by the cat and by Pip. @param {unknown} menus @returns {menus is string[][]} */
export const newsMenus = menus => Array.isArray(menus) && menus.length > 0 && menus.length <= 5
  && menus.every(menu => Array.isArray(menu) && menu.length === VOICES && menu.every(line => typeof line === 'string' && line.length > 0 && line.length <= 200 && !/\p{C}/u.test(line)));

/** The model picks who tells each piece, as a letter: a dog, b cat, c Pip. It never writes a word, and the same facts always
 * meet the same requests. @param {(body: unknown) => Promise<unknown>} ask @param {string} facts their checksum @param {string[][]} menus */
export async function newsAnswer(ask, facts, menus) {
  const next = numbersFrom(`dukat-news/1\n${facts}`);
  let answer = '';
  for (const menu of menus) {
    const order = drawn([0, 1, 2], VOICES, next);
    const choice = Number(reply(await ask({
      messages: [
        { role: 'system', content: 'Every evening a dog, a cat and a little robot tell the news of their city. Each numbered sentence tells the same fact. Pick the one that sounds best. Reply with its number only.' },
        { role: 'user', content: JSON.stringify({ choices: order.map((voice, i) => `${i + 1}: ${menu[voice]}`) }) },
      ],
      ...settings, cache_prompt: false, max_tokens: 2, grammar: 'root ::= "1" | "2" | "3"',
    })));
    const voice = order[choice - 1];
    if (voice === undefined) throw new Error('The model made no choice.');
    answer += 'abc'[voice];
  }
  return answer;
}

/** @param {(body: unknown) => Promise<unknown>} ask one request to the model @param {SampleJob} job @param {string} seed */
export async function sampleAnswer(ask, job, seed) {
  let answer = '';
  const all = job === 'beep' ? beepRequests(seed) : sampleRequests(job, seed).map(request => ({ order: [0, 1, 2, 3], request }));
  for (const { order, request } of all) {
    const choice = reply(await ask(request));
    if (!choice || !/^[1-4]$/.test(choice)) throw new Error('The model made no choice.');
    answer += 'abcd'[order[Number(choice) - 1]];
  }
  return answer;
}
