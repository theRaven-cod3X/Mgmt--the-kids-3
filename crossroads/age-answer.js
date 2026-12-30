// malign.io/age-answer.html: tells one of Pip's own sites which age group this device keeps. The garden and
// the workshop also get the flying pilot's animal and made-up name, and nobody gets more than that.
// It shows nothing and keeps nothing: it reads the kept age group and sends the visitor straight back (passport-core.js).
import { ageAnswer } from './passport-core.js';
import { keptAge, keptPassport } from './passport-store.js';

location.replace(ageAnswer(location.search, keptAge(), keptPassport()?.passport) || 'https://malign.io/');
