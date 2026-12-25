// Pip in costume: the card in which he speaks as the Dog or as the Cat, in the city and in the wide world. The lines are in
// lines.js. A Pip on this computer may choose one of them, else they come one after another.
import { MOMENTS, SPEAKERS, STORY, TALE, CAT, DOG, EARTH, costume, fitting, line, next, question } from './lines.js';

const $ = (id) => document.getElementById(id);
const words = (n, text) => { if (n.textContent !== text) n.textContent = text; };
const near = ['127.0.0.1', 'localhost'].includes(location.hostname); // where the wallet page and its Pip can be
const mask = new Image(); mask.src = 'wolf.svg';
/** `quiet` says when he keeps silent, and `after` is called once the player has sent him away. Returns `speak` and `hush`. */
export function speaker(quiet, after) {
  let rests = 0, says = null; // who speaks now, and at which moment
  const spoken = {}; // the line that each said last, by moment
  /** Lets him speak, after a line that says what has happened. `act` is { word, go } for one more button, or { word, href } for a link. */
  async function speak(voice, moment, does = '', act = null) {
    if (quiet()) return;
    const mine = says = { voice, moment }, at = MOMENTS[moment], key = `${voice} ${at}`; let n = 0;
    words($('talk-name'), SPEAKERS[voice].name); words($('talk-does'), does); $('talk-does').hidden = !does; $('talk').hidden = false; lead(act);
    mask.decode().then(() => costume($('talk-face'), mask, voice), () => {});
    if (near && Date.now() > rests && fitting(voice, at, spoken[key]).length > 1) {
      words($('talk-line'), '…');
      try {
        const { ask } = await import('./sign.js'), late = new Promise((done) => { setTimeout(done, 1500, {}); }), picked = await Promise.race([ask('realm/scene', question(voice, at, spoken[key])), late]);
        n = fitting(voice, at, spoken[key]).find((k) => String(k) === picked?.move) || 0;
      } catch { rests = Date.now() + 300000; } // no Pip here
      if (says !== mine) return;
    }
    n ||= next(voice, at, spoken[key]); spoken[key] = n;
    words($('talk-line'), line(voice, at, n));
    $('talk-more').hidden = fitting(voice, at, n).length < 2 && moment !== 'sent' && moment !== 'played';
  }
  function lead(act) { // in the wide world there is no such button
    const b = $('talk-go'), a = $('talk-link'); if (!b) return;
    b.hidden = !act?.go; a.hidden = !act?.href; if (act) words(act.go ? b : a, act.word); if (act?.href) a.href = act.href; b.onclick = act?.go || null;
  }
  const hush = () => { says = null; $('talk').hidden = true; };
  $('talk-more').addEventListener('click', () => { if (says) speak(says.voice, 'press'); });
  $('talk-off').addEventListener('click', () => { hush(); after(); });
  return { speak, hush };
}
/** What one of them says at a moment, with the name before it: two parts of a paragraph. */
export function said(voice, moment) { const b = document.createElement('b'); b.textContent = `${SPEAKERS[voice].name}: `; return [b, `“${line(voice, MOMENTS[moment], 1)}”`]; }
/** The tale of the race, as paragraphs, with the word of the cat. */
export function tale() { return [...TALE.map((text) => { const p = document.createElement('p'); p.textContent = text; return p; }), said(CAT, 'race')].map((x) => { if (!Array.isArray(x)) return x; const p = document.createElement('p'); p.className = 'said'; p.append(...x); return p; }); }
/** The story of how it all began, as paragraphs. */
export function story() {
  const p = (name, ...all) => { const n = document.createElement('p'); n.className = name; n.append(...all); return n; };
  return [...STORY.map((text) => p('', text)), ...[EARTH, DOG, CAT].map((voice) => p('said', ...said(voice, 'start'))), ...[DOG, CAT].map((voice) => p('said', ...said(voice, 'city')))];
}
