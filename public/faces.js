// How a score feels, as a face: from 🤩 (thrilling) down to 😭 (really, really sad). The middle is the angel alien,
// a little green alien with a halo: an even score, and where every new player starts.
const ANGEL_ALIEN = `<svg viewBox="0 0 32 32" aria-hidden="true" class="angel-alien">
  <ellipse cx="16" cy="5" rx="8" ry="2.6" fill="none" stroke="#E3B341" stroke-width="2"/>
  <path d="M10.5 10 L8 6.5 M21.5 10 L24 6.5" stroke="#2E7D4F" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="7.8" cy="6.2" r="1.4" fill="#6FD49A"/><circle cx="24.2" cy="6.2" r="1.4" fill="#6FD49A"/>
  <path d="M16 9.5c6.2 0 10 4.2 10 9.4 0 5.6-4.9 10.6-10 10.6S6 24.5 6 18.9c0-5.2 3.8-9.4 10-9.4z" fill="#6FD49A" stroke="#1E2A44" stroke-width="1.4"/>
  <ellipse cx="11.8" cy="18.6" rx="2.6" ry="3.6" transform="rotate(-18 11.8 18.6)" fill="#1E2A44"/>
  <ellipse cx="20.2" cy="18.6" rx="2.6" ry="3.6" transform="rotate(18 20.2 18.6)" fill="#1E2A44"/>
  <path d="M13.5 25.2q2.5 1.6 5 0" fill="none" stroke="#1E2A44" stroke-width="1.3" stroke-linecap="round"/>
</svg>`;

/** @type {{ face: string | null, name: string }[]} */
export const MOODS = [
  { face: '😭', name: 'really, really sad' },
  { face: '😢', name: 'sad' },
  { face: '🙁', name: 'a little sad' },
  { face: null, name: 'in the middle' }, // the angel alien
  { face: '🙂', name: 'happy' },
  { face: '😄', name: 'very happy' },
  { face: '🤩', name: 'thrilled' },
];
export const MIDDLE = 3;

// 0 (really, really sad) to 6 (thrilled), from wins out of games. Fewer than three games: the middle.
/** @param {number} wins @param {number} games @returns {number} */
export function moodOf(wins, games) {
  if (!games || games < 3) return MIDDLE;
  const share = wins / games;
  return share >= 0.85 ? 6 : share >= 0.7 ? 5 : share >= 0.55 ? 4 : share > 0.45 ? 3 : share > 0.3 ? 2 : share > 0.15 ? 1 : 0;
}

// The face as an element, with its name for screen readers.
/** @param {number} mood @param {(name: string) => string} [describe] @returns {HTMLSpanElement} */
export function faceEl(mood, describe = (name) => name) {
  const span = document.createElement('span');
  span.className = 'mood mood-' + mood;
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', describe(MOODS[mood].name));
  span.title = describe(MOODS[mood].name);
  if (MOODS[mood].face) span.textContent = MOODS[mood].face;
  else span.innerHTML = ANGEL_ALIEN;
  return span;
}
