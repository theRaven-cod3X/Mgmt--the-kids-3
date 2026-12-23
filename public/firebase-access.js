// The optional adult sign-in window. Only the game which opened it can receive an ID token.
// Standalone deletion never returns a proof to an opener. Both paths need a fresh adult choice.
const eraseOnly = location.hash === '#delete' || location.hash === '#delete-large';
const project = 'pip-the-bot-dbd88';
const sdk = 'https://www.gstatic.com/firebasejs/13.5.1/'; // the same version as SDK_VERSION in server/firebase-access.js (a test checks)
/** @type {Window | null} */
const game = window.opener;
const controls = /** @type {HTMLFieldSetElement} */ (document.getElementById('controls'));
const title = /** @type {HTMLElement} */ (document.getElementById('step'));
const status = /** @type {HTMLElement} */ (document.getElementById('status'));
const cancel = /** @type {HTMLButtonElement} */ (document.getElementById('cancel'));
let finished = false, watching = 0;
/** @type {(() => void) | undefined} */
let cleanup;

/** @param {string} text */
function paragraph(text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

/** @param {string} text @param {() => void} click @param {string} [style] */
function button(text, click, style = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + style;
  b.textContent = text;
  b.onclick = click;
  return b;
}

/** @param {string} text @param {string} type @param {AutoFill} autocomplete */
function field(text, type, autocomplete) {
  const label = document.createElement('label'), input = document.createElement('input');
  label.textContent = text;
  input.type = type;
  input.autocomplete = autocomplete;
  input.required = true;
  input.spellcheck = false;
  label.append(input);
  return { label, input };
}

/** @param {string} heading @param {...HTMLElement} children */
function show(heading, ...children) {
  title.textContent = heading;
  status.textContent = '';
  controls.replaceChildren(...children);
  title.focus();
}

function finish() {
  finished = true;
  window.clearInterval(watching);
  window.removeEventListener('message', openFromGame);
  cleanup?.();
  cleanup = undefined;
  show('Return to the game', paragraph('You can close this window.'));
}

function closeAccess() {
  finish();
  window.close();
}

function active() {
  return !finished && (eraseOnly || (game && !game.closed));
}

/** @param {string} message @param {() => Promise<void>} action */
async function run(message, action) {
  if (!active()) return closeAccess();
  if (controls.disabled) return;
  controls.disabled = true;
  status.className = '';
  status.textContent = message;
  try {
    await action();
  } catch (error) {
    if (finished) return;
    // Provider errors can contain private fields. Never render or log the original message.
    const code = error instanceof Object && 'code' in error ? error.code : '';
    status.className = 'problem';
    status.textContent = code === 'auth/popup-closed-by-user' ? 'Google sign-in cancelled.'
      : code === 'auth/popup-blocked' ? 'Allow a pop-up for Google sign-in and try again.'
      : code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements' ? 'Choose a longer, stronger password.'
      : code === 'auth/too-many-requests' ? 'Please wait before trying again.'
      : 'Could not finish this step. Check your details and connection, or try another method.';
  } finally {
    controls.disabled = false;
  }
}

/** @typedef {{ emailVerified: boolean, getIdToken: () => Promise<string> }} User */
/** @typedef {Promise<{ user: User }>} Result */
/** @typedef {{ useDeviceLanguage: () => void }} Auth */
/**
 * Only the modular Auth APIs needed here. Keep this boundary typed without bundling an SDK with the game.
 * @typedef {{
 *   initializeAuth: (app: unknown, options: {persistence: unknown, popupRedirectResolver: unknown}) => Auth,
 *   inMemoryPersistence: unknown, browserPopupRedirectResolver: unknown,
 *   GoogleAuthProvider: new () => {setCustomParameters: (parameters: {prompt: string}) => void},
 *   signInWithPopup: (auth: Auth, provider: object) => Result,
 *   createUserWithEmailAndPassword: (auth: Auth, email: string, password: string) => Result,
 *   signInWithEmailAndPassword: (auth: Auth, email: string, password: string) => Result,
 *   sendEmailVerification: (user: User) => Promise<void>,
 *   sendPasswordResetEmail: (auth: Auth, email: string) => Promise<void>,
 *   signOut: (auth: Auth) => Promise<void>
 * }} Provider
 */
async function start() {
  const response = await fetch('/api/account/firebase/config', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ adult: true }),
    cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error();
  const { projectId, authDomain, appId, apiKey } = await response.json();
  if (projectId !== project || authDomain !== project + '.firebaseapp.com' || !appId || !apiKey || !active()) throw new Error();
  /** @type {{ initializeApp: (config: object) => unknown }} */
  const core = await import(sdk + 'firebase-app.js');
  /** @type {Provider} */
  const provider = await import(sdk + 'firebase-auth.js');
  if (!active()) return;
  const auth = provider.initializeAuth(core.initializeApp({ projectId, authDomain, appId, apiKey }), {
    persistence: provider.inMemoryPersistence, popupRedirectResolver: provider.browserPopupRedirectResolver,
  });
  auth.useDeviceLanguage();
  cleanup = () => { void provider.signOut(auth).catch(() => {}); };
  let removing = eraseOnly;

  /** @param {User} user */
  async function complete(user) {
    if (!active()) return closeAccess();
    if (removing) {
      // Authenticate again in this window. This operation never signs the player into the game.
      show('Delete this Firebase sign-in?',
        paragraph('This permanently removes the sign-in and all its linked methods across apps in the Pip Firebase project, including VIOLET NIGHT and PIP-THE-BOT. Your Google account stays open. Erase your game account first.'),
        button('Keep my sign-in', closeAccess),
        button('Delete my Firebase sign-in', () => run('Deleting…', async () => {
          const check = await fetch('/api/account/firebase/delete', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ adult: true, confirm: true, credential: await user.getIdToken() }),
            cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
          });
          if (check.status === 409) {
            await provider.signOut(auth);
            show('Erase your game account first',
              paragraph('This sign-in still has a game account. Sign in to the game, erase the player in Players, then return to About.'),
              button('Close window', closeAccess));
            return;
          }
          if (!check.ok || (await check.json()).deleted !== true || !active()) throw new Error();
          await provider.signOut(auth);
          finish();
          title.textContent = 'Firebase sign-in deleted';
        }), 'clay'));
      return;
    }
    const credential = await user.getIdToken();
    await provider.signOut(auth);
    if (!active()) return closeAccess();
    game?.postMessage({ type: 'vn-firebase-credential', credential }, location.origin);
    finish(); // The game closes the window once it receives the message.
  }

  const back = () => button('Other methods', methods, 'quiet');
  function methods() {
    show(removing ? 'Verify the sign-in to delete' : 'Choose how to sign in',
      paragraph(removing ? 'Choose your original method. Google can create a sign-in if you use a new account. You will confirm deletion separately.'
        : 'This opens a separate account, even with a Google address you used before. If you saved games with the original Google button, close this window and use that button to find them.'),
      button('Continue with Google', () => run('Waiting for Google…', async () => {
        const google = new provider.GoogleAuthProvider();
        google.setCustomParameters({ prompt: 'select_account' });
        await complete((await provider.signInWithPopup(auth, google)).user);
      }), 'primary'),
      button('Email and password', () => email(false)),
      ...(eraseOnly ? [] : [button(removing ? 'Back to sign-in' : 'Delete a Firebase sign-in', () => {
        removing = !removing;
        methods();
      }, 'quiet')]));
  }

  /** @param {boolean} create */
  function email(create) {
    const address = field('Email address', 'email', 'username');
    const password = field('Password', 'password', create ? 'new-password' : 'current-password');
    const submit = button(create ? 'Create account' : 'Sign in', () => {
      if (!address.input.reportValidity() || !password.input.reportValidity()) return;
      void run('Checking your details…', async () => {
        const login = create ? provider.createUserWithEmailAndPassword : provider.signInWithEmailAndPassword;
        const request = login(auth, address.input.value.trim(), password.input.value);
        password.input.value = '';
        const { user } = await request;
        if (!active()) return closeAccess();
        if (user.emailVerified || removing) return complete(user);
        try {
          await provider.sendEmailVerification(user);
        } finally {
          await provider.signOut(auth);
        }
        show('Check your email', paragraph('Open the verification link in your inbox. Then return here and sign in again.'),
          button('Sign in with email', () => email(false), 'primary'), back());
      });
    }, 'primary');
    address.input.onkeydown = password.input.onkeydown = event => { if (event.key === 'Enter') submit.click(); };
    const reset = button('Reset password', () => {
      if (!address.input.reportValidity()) return;
      void run('Requesting a reset link…', async () => {
        await provider.sendPasswordResetEmail(auth, address.input.value.trim());
        show('Check your email', paragraph('If this address has a password account, look for a reset link in your inbox.'),
          button('Back to email sign-in', () => email(false)), back());
      });
    }, 'quiet');
    show(create ? 'Create an email account' : 'Sign in with email',
      ...(!create && !removing ? [paragraph('If your email is unverified, signing in sends a verification link.')] : []),
      address.label, password.label, submit,
      ...(!removing ? [button(create ? 'Use an existing account' : 'Create an account', () => email(!create))] : []),
      ...(!create ? [reset] : []), back());
  }

  methods();
}

/** @param {MessageEvent} event */
function openFromGame(event) {
  if (!game || event.source !== game || event.origin !== location.origin || event.data?.type !== 'vn-firebase-open') return;
  window.removeEventListener('message', openFromGame);
  if (event.data.large === true) document.documentElement.classList.add('slow');
  watching = window.setInterval(() => { if (game.closed) closeAccess(); }, 1000);
  welcome();
}

function welcome() {
  show(eraseOnly ? 'Delete a Firebase sign-in' : 'Sign in with email or Google',
    paragraph(eraseOnly ? 'Erase the game account first. Verify the Firebase sign-in before deleting it.' : 'You can also play without an account.'),
    paragraph('Google runs this sign-in, with a service called Firebase. It keeps your email address and sign-in details, and may store technical details and dates in this browser.'),
    paragraph('Your email address can pass through the game when you sign in. The game does not keep it. It keeps a code made from your sign-in instead.'),
    button('I am 18 or older', () => run('Connecting to Firebase…', start), 'primary'));
}

if (eraseOnly && window.top === window && location.origin !== 'null') {
  if (location.hash === '#delete-large') document.documentElement.classList.add('slow');
  cancel.hidden = false;
  cancel.onclick = closeAccess;
  window.addEventListener('pagehide', finish, { once: true });
  welcome();
} else if (game && window.top === window && location.origin !== 'null') {
  cancel.hidden = false;
  cancel.onclick = closeAccess;
  window.addEventListener('pagehide', finish, { once: true });
  window.addEventListener('message', openFromGame);
  game.postMessage({ type: 'vn-firebase-ready' }, location.origin);
}
