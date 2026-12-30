// The Android app (Tauri) serves the game's files itself and calls the adult API.
/** @type {ReadonlySet<string>} */
export const APP_ORIGINS = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']);

// Adult web origins only. The old seniors name redirects to the same game.
/** @param {string | undefined} host */
export function adultOrigin(host) {
  if (!host) return null;
  if (/^(?:www\.)?gameoflife\.digital(?::443)?$/.test(host)) return 'https://' + host.replace(/:443$/, '');
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(?::([1-9]\d{0,4}))?$/.exec(host);
  if (!local || Number(local[2]) > 65535) return null;
  return 'http://' + host.replace(/:80$/, '');
}

// These domains, including their shops, shortcuts and Raven editions,
// have their own files in Caddy. None should ever fall through to the
// adult app, even for an initial page load without an Origin header.
/** @param {string | undefined} host */
export function separatePipSite(host) {
  return !!host && /(?:^|\.)malign\.(?:me|tech|io|shop)\.?(?::\d+)?$/i.test(host);
}

const privateRoutes = new Set(['account', 'app', 'human', 'session', 'players', 'player-ids', 'nickname', 'pip', 'chamber', 'scores', 'invites', 'visitors']);
const protectedWrites = new Set(['mosaics', 'dao', 'books']);

// Keep foreign pages and misrouted youth hosts out before parsing data or
// contacting an identity provider. Origin is a browser boundary, never proof
// of age or identity. Firebase and Pip still apply their own stricter checks.
/** @param {import('node:http').IncomingMessage} req @param {string[]} parts */
export function adultSurface(req, parts) {
  const route = parts[1];
  const read = req.method === 'GET' || req.method === 'HEAD';
  const restricted = privateRoutes.has(route) || (route === 'dao' && (parts[2] === 'challenge' || parts[2] === 'v1' || parts[2] === 'wallets')) ||
    (route === 'oidc' && (parts[2] === 'preview' || parts[2] === 'authorize')) ||
    (!read && protectedWrites.has(route));
  if (!restricted) return true;

  const site = adultOrigin(req.headers.host);
  if (!site || (req.headersDistinct.host?.length ?? 0) !== 1) return false;
  const origin = req.headers.origin;
  if (route === 'invites' && origin !== site) return false;
  if (origin && APP_ORIGINS.has(origin)) return !(route === 'account' && parts[2] === 'firebase');
  const source = req.headers['sec-fetch-site'];
  if (source !== undefined && source !== 'same-origin') return false;
  if (origin !== undefined) return origin === site;

  // Browsers can omit Origin on same-origin reads. Originless writes are
  // reserved for direct local tools, never a request through the public proxy.
  return read || (site.startsWith('http:') && source === undefined &&
    !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || ''));
}
