import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { chamberWords } from '../public/chamber-words.js';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
// The owner chose these words. A change here needs the owner's word first.
const words = ['Two voices and a choice', 'The Stoic says:',
  'Keep your word. Do your part for the city. What does not help the swarm does not help the bee.',
  '(after Marcus Aurelius, VI.54)', 'The Cynic says:',
  'Who told you so? Do you need it? A coin is only a coin. I am a citizen of the world.',
  '(told of Diogenes)', 'And you?',
  'You hear both, and then you decide. One member, one vote. Two neighbours keep a cell alive. The third brings a new one to life.'];

test('the two voices keep their words, in every language', () => {
  const page = read('chamber-voices.js');
  for (const line of words) assert.ok(page.includes(`'${line}'`), line);
  const languages = Object.values(chamberWords);
  assert.equal(languages.length, 34);
  for (const language of languages) for (const line of words) assert.ok(language[line] && language[line] !== line, line);
});

test('only the chamber leads to the two voices', () => {
  const leads = readdirSync(new URL('../public/', import.meta.url)).filter(name => /\.(js|html)$/.test(name))
    .filter(name => /chamber-voices|#voices/.test(read(name)));
  assert.deepEqual(leads, ['chamber.js']);
});
