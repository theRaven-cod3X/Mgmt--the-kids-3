// Adult web origins only. The senior entrance redirects to the accessible adult game.
/** @param {string | undefined} host */
export function adultOrigin(host) {
  if (host === 'gameoflife.digital' || host === 'www.gameoflife.digital') return 'https://' + host;
  return host && /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host) ? 'http://' + host : null;
}
