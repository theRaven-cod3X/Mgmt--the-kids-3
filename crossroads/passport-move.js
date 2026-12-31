// Move to a new phone (owner's card, 31 Dec 2026): one pilot's passport as a file, locked with a password of their own. Four
// digits would not protect a file that may lie about, so it wants a longer one; the lock is the journey's (bazi-keep.js).
// The file is made on this device and saved where the pilot saves it. On the other phone the password opens the file, and
// the passport then waits behind its own PIN as before. Nothing is sent, and the old phone keeps its passport.
import { SHORTEST, sealAny, unsealAny } from './bazi-keep.js';
import { bringPassport, safeKept } from './passport-store.js';
import { make } from './tour-kit.js';

/** @param {import('./passport-store.js').Kept} kept @param {string} password @returns {Promise<string>} the file's text */
export const lockedFile = async ({ passport, salt, lock }, password) => JSON.stringify({ pip: 'passport', ...JSON.parse(await sealAny({ passport, salt, lock }, password)) });
/** @param {string} text @param {string} password @returns {Promise<import('./passport-store.js').Kept | null>} */
export const fromFile = async (text, password) => safeKept(await unsealAny(text, password));

/** @param {string} words @param {Partial<HTMLInputElement>} how */
function field(words, how) {
  const label = make('label', 'pp-field', words), input = document.createElement('input');
  Object.assign(input, how);
  label.append(input);
  return { label, input };
}
/** @param {string} words @param {() => Promise<void>} act */
function doing(words, act) {
  const go = /** @type {HTMLButtonElement} */ (make('button', 'go', words));
  go.addEventListener('click', async () => { go.disabled = true; try { await act(); } finally { go.disabled = false; } });
  return go;
}
const saying = () => { const said = make('p', 'said'); said.setAttribute('role', 'alert'); return said; };

export const moves = {
  /** @param {import('./passport-store.js').Kept} kept @returns {HTMLElement[]} */
  save(kept) {
    const said = saying(), one = field('A password of your own', { type: 'password', autocomplete: 'new-password' }), two = field('The same again', { type: 'password', autocomplete: 'new-password' });
    return [make('p', '', 'Save your passport as a locked file, then open it on the other phone with this password and your PIN.'),
      make('p', 'note', 'Nobody can reset this password. Without it the file stays locked.'), one.label, make('p', 'pp-hint', 'At least 8 characters.'), two.label, said,
      doing('Save the locked file', async () => {
        said.textContent = '';
        if (one.input.value.length < SHORTEST) { said.textContent = 'Please use at least 8 characters.'; one.input.focus(); return; }
        if (one.input.value !== two.input.value) { said.textContent = 'The two are not the same.'; two.input.focus(); return; }
        const link = document.createElement('a'), address = URL.createObjectURL(new Blob([await lockedFile(kept, one.input.value)], { type: 'application/json' }));
        one.input.value = two.input.value = '';
        Object.assign(link, { href: address, download: 'pip-passport.json' }).click();
        setTimeout(() => URL.revokeObjectURL(address), 60_000);
        said.textContent = 'Saved. Bring the file to the other phone and open this page there.';
      })];
  },
  /** @param {() => void} done @returns {HTMLElement[]} */
  open(done) {
    const said = saying(), file = field('The file', { type: 'file', accept: '.json,application/json' }), password = field('Your password', { type: 'password', autocomplete: 'off' });
    return [make('p', '', 'Choose the locked file, then type its password.'), file.label, password.label, said,
      doing('Open my passport', async () => {
        said.textContent = '';
        const [chosen] = file.input.files || [], kept = chosen && chosen.size < 100_000 ? await fromFile(await chosen.text(), password.input.value) : null;
        if (!kept) { said.textContent = 'That file and password do not open a passport.'; return; }
        password.input.value = '';
        const went = bringPassport(kept);
        if (went !== 'kept') { said.textContent = went === 'full' ? 'Six passports are on this device already.' : 'This browser would not keep it.'; return; }
        document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'made' }));
        done();
      })];
  },
};

// The passport page listens for this (passport.js); a test in Node has no page.
if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('pip-move', { detail: moves }));
