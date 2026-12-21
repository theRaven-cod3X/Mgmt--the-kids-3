// The compute lab works on the first five prepared questions only: Pip, Beep, how to play,
// teams and the rules of Life. The game's other prepared answers are not part of its catalogue.
import { PIP_FAQ } from '../../public/pip-chat.js';

export const LAB_TOPICS = Object.freeze(['name', 'beep', 'rules', 'teams', 'life']);
export const LAB_FAQ = Object.freeze(PIP_FAQ.filter(({ id }) => LAB_TOPICS.includes(id)));
