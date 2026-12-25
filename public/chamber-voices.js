// A short page about how the members decide: a Stoic, a Cynic and whoever reads it. The owner chose these words
// (25 Dec 2026), so they stay as they are.
import { t } from './speak.js';
import { el, go, icon, panel, title, hint } from './chamber-ui.js';

/** The way in, from the Assembly's room. */
export const voicesDoor = () => panel(title('Two voices and a choice','assembly'),go('voices','Open'));

/** @param {string} glyph @param {string} who @param {string} words @param {string} [source] */
const voice = (glyph, who, words, source) => el('section','panel voice',el('div','seal',icon(glyph)),el('h2','',t(who)),
  el('p','',t(words)),source && hint(source));

export function voicesRoom() {
  return el('div','stack voices',
    el('div','between context',el('h1','',t('Two voices and a choice'))),
    el('div','split',
      voice('senate','The Stoic says:','Keep your word. Do your part for the city. What does not help the swarm does not help the bee.','(after Marcus Aurelius, VI.54)'),
      voice('globe','The Cynic says:','Who told you so? Do you need it? A coin is only a coin. I am a citizen of the world.','(told of Diogenes)')),
    voice('assembly','And you?','You hear both, and then you decide. One member, one vote. Two neighbours keep a cell alive. The third brings a new one to life.'),
    el('div','row',go('assembly','Assembly')));
}
