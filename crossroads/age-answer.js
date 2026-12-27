// malign.io/age-answer.html: tells one of Pip's own sites which age group this device keeps, and nothing else.
// It shows nothing and keeps nothing: it reads the kept age group and sends the visitor straight back (passport-core.js).
import { ageAnswer } from './passport-core.js';
import { keptAge } from './passport-store.js';

location.replace(ageAnswer(location.search, keptAge()) || 'https://malign.io/');
