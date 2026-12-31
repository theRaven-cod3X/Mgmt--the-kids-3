// passport-trip.html, on malign.io and on malign.me/makers/: one stop of the passport's trip between the two
// (passport-trip.js). It shows nothing of the passport and goes on at once.
import { nextStop } from './passport-trip.js';

const { hash } = location;
history.replaceState(null, '', location.pathname); // sealed or not, it does not stay in the address
location.replace(await nextStop(location.origin, hash).catch(() => 'https://malign.io/'));
