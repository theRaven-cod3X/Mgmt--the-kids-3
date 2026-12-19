// Asks every public site whether it is well: node scripts/check-live.mjs
// Plain GET requests from outside, with no credentials and no page contents in the output. Exit code 1 when something is wrong.
import tls from 'node:tls';

const CERT_DAYS = 14; // Caddy renews a certificate about 30 days before it ends; 14 means that renewing has failed
const STATIC = ['malign.io', 'malign.me', 'malign.tech', 'malign.shop', 'shop.malign.me', 'shop.malign.tech', 'shop.gameoflife.digital'];
const HEADERS = ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'referrer-policy'];

/**
 * @param {string} host
 * @returns {Promise<number>} whole days until the certificate ends
 */
export const certificateDays = (host) => new Promise((resolve, reject) => {
  const socket = tls.connect({ host, port: 443, servername: host, timeout: 10_000 }, () => {
    const end = Date.parse(socket.getPeerCertificate().valid_to);
    socket.end();
    resolve(Math.floor((end - Date.now()) / 86_400_000));
  });
  socket.on('timeout', () => socket.destroy(new Error('timeout')));
  socket.on('error', reject);
});

/**
 * @param {string} host
 * @param {{ path?: string, fetchImpl?: typeof fetch, daysLeft?: (host: string) => Promise<number>, json?: boolean }} [options]
 * @returns {Promise<string[]>} what is wrong, in plain words
 */
export async function checkSite(host, { path = '/', fetchImpl = fetch, daysLeft = certificateDays, json = false } = {}) {
  /** @type {string[]} */
  const wrong = [];
  try {
    const answer = await fetchImpl(`https://${host}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    if (answer.status !== 200) wrong.push(`answers ${answer.status}`);
    for (const name of HEADERS) if (!answer.headers.get(name)) wrong.push(`lacks ${name}`);
    if (json) await answer.json(); else await answer.arrayBuffer();
  } catch {
    wrong.push('does not answer properly');
  }
  try {
    const days = await daysLeft(host);
    if (!(days >= CERT_DAYS)) wrong.push(`certificate ends in ${days} days`);
  } catch {
    wrong.push('certificate could not be checked');
  }
  return wrong;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const sites = [{ host: 'gameoflife.digital', path: '/api/config', json: true }, ...STATIC.map((host) => ({ host }))];
  let bad = 0;
  for (const { host, ...options } of sites) {
    let wrong = await checkSite(host, options);
    if (wrong.length) { // a restart takes a second: look twice before raising the alarm
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      wrong = await checkSite(host, options);
    }
    if (wrong.length) bad++;
    console.log(`${wrong.length ? 'WRONG' : 'ok   '} ${host}${wrong.length ? `: ${wrong.join(', ')}` : ''}`);
  }
  process.exitCode = bad ? 1 : 0;
}
