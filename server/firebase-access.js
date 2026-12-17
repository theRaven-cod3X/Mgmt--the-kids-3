// The browser configuration is public. Do not copy a service account, server key or credentials into it.
import { createFirebaseAuth } from './firebase-auth.js';

const project = 'pip-the-bot-dbd88';
/** @param {Record<string, string | undefined>} env */
export function firebaseAccess(env) {
  const { FIREBASE_AUTH_PROJECT_ID: projectId, FIREBASE_AUTH_WEB_API_KEY: apiKey, FIREBASE_AUTH_APP_ID: appId } = env;
  if (!projectId && !apiKey && !appId) return null;
  if (projectId !== project || !appId || !/^1:\d+:web:[\w-]+$/.test(appId) || !apiKey || !/^[\w-]+$/.test(apiKey)) {
    throw new Error('Check the Firebase Auth web app settings for Pip before starting the game.');
  }
  const auth = createFirebaseAuth({ projectId, apiKey: env.FIREBASE_AUTH_SERVER_API_KEY || apiKey, appId });
  return { config: { projectId, apiKey, appId, authDomain: project + '.firebaseapp.com' }, verify: auth.verify };
}

// No CORS or webview exception for this exchange. Android signs in through the adult browser.
/** @param {string | undefined} host */
export function firebaseOrigin(host) {
  if (host === 'gameoflife.digital' || host === 'www.gameoflife.digital') return 'https://' + host;
  return host && /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host) ? 'http://' + host : null;
}

// Keep the SDK and reCAPTCHA permissions off every ordinary game page.
export const accessPolicy = [
  "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  "script-src 'self' https://www.gstatic.com/firebasejs/12.6.0/ https://apis.google.com/ https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ https://www.recaptcha.net/recaptcha/",
  "style-src 'self'", "style-src-attr 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: https://www.gstatic.com/recaptcha/",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://www.google.com/recaptcha/ https://www.recaptcha.net/recaptcha/",
  "frame-src https://" + project + ".firebaseapp.com https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/ https://www.recaptcha.net/recaptcha/",
].join('; ');
