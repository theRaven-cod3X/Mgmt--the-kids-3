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
  return { config: { projectId, apiKey, appId, authDomain: project + '.firebaseapp.com' }, ...auth };
}

// The browser kit the sign-in window loads, by exact version: the window (public/firebase-access.js) names the same
// folder, and a test keeps the two together. 13.5.1 was the newest on 22 Dec 2026. Version 13 breaks only the AI
// calls, which this game does not use. Since 12.15.0 the kit sends the page's origin with its requests, so a web
// API key restricted to this website works.
export const SDK_VERSION = '13.5.1';
// Keep the SDK and reCAPTCHA permissions off every ordinary game page.
export const accessPolicy = [
  "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  "script-src 'self' https://www.gstatic.com/firebasejs/" + SDK_VERSION + "/ https://apis.google.com/ https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ https://www.recaptcha.net/recaptcha/",
  "style-src 'self'", "style-src-attr 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: https://www.gstatic.com/recaptcha/",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://www.google.com/recaptcha/ https://www.recaptcha.net/recaptcha/",
  "frame-src https://" + project + ".firebaseapp.com https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/ https://www.recaptcha.net/recaptcha/",
].join('; ');
