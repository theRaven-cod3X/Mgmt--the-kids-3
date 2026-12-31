// malign.io/age-answer.html: tells one of Pip's own sites which age group this device keeps. The garden and
// the workshop also get the flying pilot's animal and made-up name, and nobody gets more than that.
// It shows nothing and keeps nothing: it reads the kept age group and sends the visitor straight back (passport-core.js).
// The garden and the workshop may bring their marks along after the # (readMarks in navigation.js): which of their games
// this pilot has played, yes or no. They become stamps here, and the visitor goes on to the page they tapped.
import { isMakers, readMarks } from './navigation.js';
import { ageAnswer } from './passport-core.js';
import { keptAge, keptPassport, marksKept } from './passport-store.js';
import { safeStop } from './passport-trip.js';

const brought = readMarks(location.hash), to = brought ? safeStop(brought.to) : '';
if (brought) marksKept(brought.name, brought.got);
// ?from=mars: malign.me fetches the new stamps from here at once (looksToMars).
const onward = to && isMakers(new URL(to).hostname, new URL(to).pathname) ? to.replace(/(?:\?slow=1)?(?=#|$)/, (slow) => slow ? slow + '&from=mars' : '?from=mars') : to;
location.replace(onward || ageAnswer(location.search, keptAge(), keptPassport()?.passport) || 'https://malign.io/');
