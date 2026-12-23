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
      : code === 'auth/invalid-verification-code' ? 'Check the six digits and try again.'
      : code === 'auth/code-expired' ? 'This code has expired. Request a new code.'
      : 'Could not finish this step. Check your details and connection, or try another method.';
  } finally {
    controls.disabled = false;
  }
}

/** @typedef {{ emailVerified: boolean, getIdToken: () => Promise<string> }} User */
/** @typedef {Promise<{ user: User }>} Result */
/** @typedef {{ useDeviceLanguage: () => void }} Auth */
/** @typedef {{ clear: () => void }} Captcha */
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
 *   RecaptchaVerifier: new (auth: Auth, box: HTMLElement, options: {size: string}) => Captcha,
 *   signInWithPhoneNumber: (auth: Auth, phone: string, verifier: Captcha) => Promise<{confirm: (code: string) => Result}>,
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
  let removing = eraseOnly, nextMessage = 0;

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
      paragraph(removing ? 'Choose your original method. Google or phone can create a sign-in if you use a new account. You will confirm deletion separately.'
        : 'Google and phone can create a Firebase account. If you played with the original Google button, go back and use it to keep your old games.'),
      button('Continue with Google', () => run('Waiting for Google…', async () => {
        const google = new provider.GoogleAuthProvider();
        google.setCustomParameters({ prompt: 'select_account' });
        await complete((await provider.signInWithPopup(auth, google)).user);
      })),
      button('Email and password', () => email(false)),
      button('Phone number', phone),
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
    password.input.onkeydown = event => { if (event.key === 'Enter') submit.click(); };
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

  function phone() {
    const number = field('Phone number with country code', 'tel', 'tel');
    number.input.pattern = '\\+[1-9][0-9]{6,14}';
    number.input.title = 'Enter +, the country code and your number, using digits only.';
    const box = document.createElement('div');
    box.id = 'captcha';
    const send = button('Send one text message', () => {
      if (!number.input.reportValidity()) return;
      if (Date.now() < nextMessage) {
        status.textContent = 'Please wait a minute before requesting another text.';
        return;
      }
      void run('Complete the security check to receive a code.', async () => {
        const verifier = new provider.RecaptchaVerifier(auth, box, { size: 'compact' });
        try {
          nextMessage = Date.now() + 60000;
          const sms = await provider.signInWithPhoneNumber(auth, number.input.value, verifier);
          if (!active()) return closeAccess();
          const code = field('Six-digit code', 'text', 'one-time-code');
          code.input.inputMode = 'numeric';
          code.input.pattern = '[0-9]{6}';
          code.input.maxLength = 6;
          const confirm = button('Check code', () => {
            if (!code.input.reportValidity()) return;
            void run('Checking your code…', async () => {
              const request = sms.confirm(code.input.value);
              code.input.value = '';
              await complete((await request).user);
            });
          }, 'primary');
          code.input.onkeydown = event => { if (event.key === 'Enter') confirm.click(); };
          show('Check your messages', code.label, confirm, button('Request another code', phone), back());
        } finally {
          verifier.clear();
          box.replaceChildren();
        }
      });
    }, 'primary');
    show('Sign in by text', paragraph('By choosing Send, you agree to receive a verification text. Message and data rates may apply. Google stores your number for spam and abuse prevention and uses reCAPTCHA for a security check.'),
      number.label, send, box, back());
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
  show(eraseOnly ? 'Delete a Firebase sign-in' : 'Sign in or manage access',
    paragraph(eraseOnly ? 'Erase the game account first. Verify the Firebase sign-in before deleting it.' : 'Online sign-in is optional. You can play locally without an account.'),
    paragraph('Continuing connects to Google’s Firebase Authentication. Google stores your sign-in details. The SDK may store technical and date information in this browser. The proof sent to the game can contain your email or phone number. The game keeps a coded identifier instead.'),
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
