// Optional check of every page in a browser that Playwright does not drive, above all Safari's engine on Linux (WebKitGTK).
// It speaks plain WebDriver, so Firefox (geckodriver) works too. Start the driver first, then:
//   xvfb-run -s '-screen 0 1400x1000x24' WebKitWebDriver --port=4444 & node scripts/check-browsers.mjs webkit [folder for pictures] [part of an address]
//   geckodriver --port 4444 & node scripts/check-browsers.mjs firefox
// Every page opens at a phone's and a computer's size. It must have a heading, no error, no blocked file and nothing wider than
// the screen; then up to PRESSES of its buttons are pressed, until one leads away (PRESSES=none: only the three games at the end).
// WebKitGTK's window is never narrower than about 450 pixels, so 320 is for the Playwright checks. Ubuntu's build shows no AVIF pictures. A local https server stands in for the sites: nothing goes online.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer as plain } from 'node:http';
import { createServer } from 'node:https';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const root = join(import.meta.dirname, '..'), [browser = 'webkit', pictures, only = ''] = process.argv.slice(2);
const driver = process.env.WEBDRIVER || 'http://127.0.0.1:4444', PRESSES = Number(process.env.PRESSES ?? 25);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.avif': 'image/avif', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.pdf': 'application/pdf' };
const policy = readFileSync(join(root, 'deploy/vps-setup.sh'), 'utf8').match(/header @page Content-Security-Policy "([^"]+)"/)?.[1] ?? '';
/** What the page tells us: its own errors, gathered before its first script runs. Two notices of the browser's own are left out:
 * a size measured again in the next frame, and a page's entrance cut short. */
const LISTENER = `(() => { const all = window.wrongs = []; const say = (x) => { if (!/ResizeObserver loop|view ?transition/i.test(x) && all.length < 20) all.push(String(x).slice(0, 300)); };
addEventListener('error', (e) => say(e.message ? e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno : 'not loaded: ' + (e.target.src || e.target.href)), true);
addEventListener('unhandledrejection', (e) => say('unhandled: ' + (e.reason?.stack ? e.reason + ' ' + e.reason.stack.split('\\n')[0] : e.reason)));
addEventListener('securitypolicyviolation', (e) => say('blocked: ' + e.violatedDirective + ' ' + e.blockedURI));
window.alert = window.print = () => {}; window.confirm = () => false; window.prompt = () => null; window.open = () => null; })();`;
const SITES = { 'malign.io': ['crossroads'], 'malign.me': ['playground'], 'malign.tech': ['playground'], 'gameoflife.digital': ['public'], 'malign.shop': ['shop-adults', 'playground'] };

const secrets = mkdtempSync(join(tmpdir(), 'pip-browsers-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=malign.io', '-addext', 'subjectAltName=DNS:malign.io,DNS:malign.me,DNS:malign.tech,DNS:malign.shop,DNS:gameoflife.digital', '-keyout', join(secrets, 'key'), '-out', join(secrets, 'cert')], { stdio: 'ignore' });
const site = createServer({ key: readFileSync(join(secrets, 'key')), cert: readFileSync(join(secrets, 'cert')) }, (req, res) => {
  const { hostname, pathname } = new URL(req.url ?? '/', `https://${req.headers.host}`), folders = SITES[/** @type {keyof typeof SITES} */ (hostname)];
  if (pathname === '/wrongs-listener.js') return void res.writeHead(200, { 'content-type': 'text/javascript' }).end(LISTENER);
  const games = hostname === 'malign.tech' && pathname.startsWith('/games/'), makers = games || hostname === 'malign.me' && pathname.startsWith('/makers/'), garden = hostname === 'malign.tech' && pathname.startsWith('/garden/');
  const path = decodeURIComponent(pathname).replace(/^\/(?:makers|garden|games)\//, '/').replace(/\/$/, games ? '/games.html' : hostname === 'malign.tech' && !garden ? '/teens.html' : garden ? '/kids.html' : '/index.html');
  const file = (folders ? [...(makers ? ['crossroads'] : folders), 'public'] : []).map((folder) => join(root, folder, path)).find((one) => one.startsWith(root) && existsSync(one) && statSync(one).isFile());
  if (!file) return void res.writeHead(404, { 'content-type': 'text/plain' }).end('');
  const type = TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] ?? 'application/octet-stream', page = type.startsWith('text/html');
  res.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff', ...(page && hostname !== 'gameoflife.digital' ? { 'content-security-policy': policy } : {}) });
  res.end(page ? readFileSync(file, 'utf8').replace(/<head[^>]*>/, '$&<script src="/wrongs-listener.js"></script>') : readFileSync(file));
});
await new Promise((done) => site.listen(0, '127.0.0.1', () => done(0)));
const at = /** @type {import('node:net').AddressInfo} */ (site.address()).port;
const proxy = plain((_, res) => void res.writeHead(502).end()).on('connect', (req, socket) => { // the sites are here; every other address is nowhere
  if (!((req.url ?? '').split(':')[0] in SITES)) return void socket.end('HTTP/1.1 502 no\r\n\r\n');
  const there = connect(at, '127.0.0.1', () => { socket.write('HTTP/1.1 200 ok\r\n\r\n'); there.pipe(socket); socket.pipe(there); });
  there.on('error', () => socket.destroy()); socket.on('error', () => there.destroy());
});
await new Promise((done) => proxy.listen(0, '127.0.0.1', () => done(0)));
const way = `127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (proxy.address()).port}`;

/** @param {string} method @param {string} path @param {object} [body] @returns {Promise<any>} */
async function ask(method, path, body) {
  const answer = await fetch(driver + path, { method, ...(method === 'POST' ? { body: JSON.stringify(body ?? {}), headers: { 'content-type': 'application/json' } } : {}), signal: AbortSignal.timeout(70000) });
  const { value } = await answer.json();
  if (!answer.ok) throw new Error(`${value.error}: ${value.message}`);
  return value;
}
const options = browser === 'webkit' ? { browserName: 'MiniBrowser', 'webkitgtk:browserOptions': { binary: process.env.BROWSER_PATH || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation', `--proxy=http://${way}`] } }
  : { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'], prefs: { 'network.proxy.type': 1, 'network.proxy.ssl': '127.0.0.1', 'network.proxy.ssl_port': Number(way.split(':')[1]) }, ...(process.env.BROWSER_PATH ? { binary: process.env.BROWSER_PATH } : {}) } };
const open = async () => {
  const { sessionId } = await ask('POST', '/session', { capabilities: { alwaysMatch: { ...options, acceptInsecureCerts: true, pageLoadStrategy: 'normal', timeouts: { pageLoad: 20000, script: 60000 } } } });
  const on = `/session/${sessionId}`;
  return { go: (/** @type {string} */ url) => ask('POST', on + '/url', { url }), run: (/** @type {string} */ script, /** @type {any[]} */ ...args) => ask('POST', on + '/execute/async', { script: `const done = arguments[arguments.length - 1], args = [...arguments]; (async () => { ${script} })().then(done, (e) => done('failed: ' + e));`, args }),
    size: (/** @type {number} */ width, /** @type {number} */ height) => ask('POST', on + '/window/rect', { x: 0, y: 0, width, height }), shot: async (/** @type {string} */ name) => writeFileSync(name, Buffer.from(await ask('GET', on + '/screenshot'), 'base64')), close: () => ask('DELETE', on) };
};

const list = (/** @type {string} */ folder) => readdirSync(join(root, folder)).filter((name) => name.endsWith('.html') && !/^(?:passport-trip|garden-moved|index|sso|app-sign-in|firebase-access|age-answer)\.html$/.test(name));
const MAKERS = /^(?:muse|hero|artists|music|passport|bazi)/;
const pages = ['malign.io/', ...list('crossroads').map((name) => MAKERS.test(name) ? `malign.me/makers/${name}` : `malign.io/${name}`), 'malign.me/', 'malign.tech/', 'malign.tech/garden/',
  ...list('playground').filter((name) => !/^(?:kids|teens)\.html$/.test(name)).map((name) => `${/teens|ideas/.test(name) ? 'malign.tech' : 'malign.me'}/${name}`), 'gameoflife.digital/', ...list('public').map((name) => `gameoflife.digital/${name}`), ...list('shop-adults').map((name) => `malign.shop/${name}`)].filter((one) => one.includes(only));
if (pictures) mkdirSync(pictures, { recursive: true });
/** What the drivers say when a page leaves while it is being read. */
const AWAY = /unload|navigat/;
let bad = 0;
const report = (/** @type {number} */ width, /** @type {string} */ page, /** @type {string[]} */ wrong) => { bad++; console.log(`${width} ${page}\n  ${[...new Set(wrong)].join('\n  ')}`); };
const version = await ask('GET', '/status').catch(() => { throw new Error(`No WebDriver answers at ${driver}`); });
void version;
for (const [width, height] of process.env.PRESSES === 'none' ? [] : [[390, 844], [1280, 800]]) {
  let one = await open();
  await one.size(width, height);
  for (const page of pages) {
    const wrong = [];
    let pressing = false;
    try {
      await one.go(`https://${page}`);
      const look = () => one.run(`await document.fonts.ready; await new Promise((f) => setTimeout(f, 700)); const e = document.documentElement;
        return { width: innerWidth, over: e.scrollWidth - e.clientWidth, head: [...document.querySelectorAll('h1, h2')].some((h) => h.getClientRects().length), words: document.body.innerText.trim().length, wrongs: window.wrongs ?? ['no listener'], where: location.href };`);
      let seen = null; // some pages step aside at once: to malign.io for the passport and back, or to the same page in the visitor's language
      for (let i = 0; i < 5 && !seen; i++) seen = await look().catch((error) => { if (i > 3 || !AWAY.test(error.message)) throw error; return new Promise((done) => setTimeout(done, 800)); });
      if (!seen) throw new Error('it never comes to rest');
      if (typeof seen === 'string') throw new Error(seen);
      if (seen.over > 1) wrong.push(`${seen.over} pixels wider than ${seen.width}`);
      if (!seen.head || seen.words < 40) wrong.push(`no heading or hardly a word (${seen.words})`);
      if (pictures) await one.shot(join(pictures, `${width}-${page.replace(/[^\w.-]+/g, '_')}.png`));
      wrong.push(...seen.wrongs);
      pressing = true;
      const pressed = await one.run(`const before = window.wrongs.length, names = []; addEventListener('click', (e) => { if (e.target.closest?.('a[href]')) e.preventDefault(); }, true);
        for (let i = 0; i < args[0]; i++) { const top = [...document.querySelectorAll('dialog[open]')].pop() ?? document; const all = [...top.querySelectorAll('button, summary, [role=button]')].filter((b) => b.getClientRects().length && !b.disabled && !names.includes(b)); const b = all[(i * 7) % all.length]; if (!b) break; names.push(b); b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await new Promise((f) => setTimeout(f, 60)); }
        await new Promise((f) => setTimeout(f, 300)); const e = document.documentElement; return { pressed: names.length, over: e.scrollWidth - e.clientWidth, wrongs: window.wrongs.slice(before) };`, PRESSES);
      if (typeof pressed === 'string') throw new Error(pressed);
      if (!pressed) throw new Error('unload'); // Firefox answers with nothing when a button leads away
      if (pressed.over > 1) wrong.push(`after ${pressed.pressed} presses ${pressed.over} pixels wider than the screen`);
      wrong.push(...pressed.wrongs.map((/** @type {string} */ w) => `after a press: ${w}`));
    } catch (error) {
      if (pressing && AWAY.test(/** @type {Error} */ (error).message)) { if (wrong.length) report(width, page, wrong); continue; } // a button that leads to another page
      wrong.push(`stopped: ${/** @type {Error} */ (error).message.slice(0, 300)}`); await one.close().catch(() => {}); one = await open(); await one.size(width, height);
    }
    if (wrong.length) report(width, page, wrong);
  }
  await one.close().catch(() => {});
}
// Four things played from start to end: the candles of the party, a whole passport, the quiz with the flight to the landing, and
// the passport's cabin: a picture from the garden is hung, the lanterns light up, and the locked file for a new phone opens again.
const HELP = `const see = async (what, n = 0) => { for (const end = Date.now() + 9000; Date.now() < end; await new Promise((f) => setTimeout(f, 40))) { const one = [...document.querySelectorAll(what)].filter((x) => x.getClientRects().length && !x.disabled)[n]; if (one) return one; } throw new Error('never there: ' + what); };
const press = async (what, n) => { const one = await see(what, n); one.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await new Promise((f) => setTimeout(f, 120)); return one; };
const fill = async (what, text) => { const one = await see(what); one.value = text; one.dispatchEvent(new Event('input', { bubbles: true })); one.dispatchEvent(new Event('change', { bubbles: true })); };`;
const PLAYS = {
  'party': ['malign.io/party.html', `for (let i = 0; i < 7; i++) await press('.candle:not(.out)'); const said = document.querySelector('#party-said').innerText; if (!/birthday/.test(said)) throw new Error('candles still burn: ' + said); return said;`],
  'passport': ['malign.io/#crew', `await press('#passport-panel .pass-cards button'); await fill('#passport-panel input[type=number]', '10'); await press('#passport-panel .pass-go');
    await see('#passport-panel .pass-who, #passport-panel .pass-day'); if (document.querySelector('#passport-panel .pass-day')) await press('#passport-panel .pass-cards button', 1);
    const animal = (await see('#passport-panel .pass-won')).innerText; await press('#passport-panel .pass-go');
    for (let star = 1; star <= 7; star++) { await see('.pass-star'); const one = [...document.querySelectorAll('.pass-star')].find((x) => x.textContent.includes(star)); one.dispatchEvent(new MouseEvent('click', { bubbles: true })); await new Promise((f) => setTimeout(f, 250)); }
    await see('.pass-beast'); await press('#passport-panel .pass-go'); await press('.pass-cards[data-count="3"] button'); await press('#passport-panel .pass-go');
    for (const digit of '24682468') { await see('.pass-keys button'); [...document.querySelectorAll('.pass-keys button')].find((x) => x.textContent.includes(digit)).click(); await new Promise((f) => setTimeout(f, 150)); }
    await see('#passport-panel .pass-book'); if (!localStorage.getItem('pip.passport')) throw new Error('no passport kept'); return animal;`],
  'quiz and landing': ['malign.io/#kids', `await press('#paths [data-key=kids]'); for (let i = 0; i < 6; i++) { await press('#check .quiz-options button', (5 - i % 3) % 3); await press('#check .quiz-next'); } const end = (await see('#check .quiz-line [aria-current] b')).textContent; if (end !== 'Maligned') throw new Error('the smiley stands at ' + end);
    await press('#skip-check'); for (let i = 0; i < 40 && !document.querySelector('#tour-end')?.getClientRects().length; i++) { for (const id of ['open-stop', 'home-skip']) { const b = document.getElementById(id); if (b?.getClientRects().length) b.click(); } await new Promise((f) => setTimeout(f, 300)); } await see('.tour-tile'); return end + ', ' + document.querySelectorAll('.tour-tile').length + ' games';`],
  'cabin': ['malign.io/passport.html#hang-' + '0'.repeat(60) + '1f3c', `await see('#passport input.pin'); if (!document.body.innerText.includes('Your picture hangs in the cabin now.')) throw new Error('the picture is not hung');
    await fill('#passport input.pin', '4821'); await press('#passport button.go'); await see('.cb-room'); const lit = document.querySelectorAll('.cb-lamp.lit').length; if (document.querySelectorAll('.cb-lamp').length !== 12 || lit < 1) throw new Error('lanterns: ' + lit);
    const made = []; const keep = URL.createObjectURL; URL.createObjectURL = (blob) => { made.push(blob); return keep.call(URL, blob); }; HTMLAnchorElement.prototype.click = () => {};
    const button = async (text) => { for (let i = 0; i < 200; i++) { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === text && x.getClientRects().length); if (b) return b; await new Promise((f) => setTimeout(f, 40)); } throw new Error('no button: ' + text); };
    document.querySelector('.pp-tabs [data-page=grown]').click(); (await button('Move to a new phone')).click(); await see('.pp-field input', 1); document.querySelectorAll('.pp-field input').forEach((one) => { one.value = 'blue river stone'; one.dispatchEvent(new Event('input', { bubbles: true })); });
    (await button('Save the locked file')).click(); for (let i = 0; i < 200 && !made.length; i++) await new Promise((f) => setTimeout(f, 50)); if (!made.length) throw new Error('no locked file');
    const text = await made[0].text(); if (/kids|worlds|stamps/.test(text)) throw new Error('the file is not locked'); const { fromFile } = await import('/passport-move.js'); if (await fromFile(text, 'wrong password') || (await fromFile(text, 'blue river stone'))?.passport.age !== 'kids') throw new Error('the file does not open as it should'); return lit + ' lanterns lit, a locked file of ' + text.length + ' letters';`,
    `const core = await import('/passport-core.js'), store = await import('/passport-store.js'); localStorage.clear(); store.keepAge('kids'); store.keepPassport({ ...core.newPassport({ lang: 'en', age: 'kids', name: [4, 7], animal: 4, element: 'water' }), stamps: ['pilot', 'builder'] }, await core.lockFor('4821'));`],
};
for (const [name, [page, steps, before]] of only ? [] : Object.entries(PLAYS)) {
  const one = await open();
  try {
    await one.size(390, 844);
    await one.go('https://malign.io/heroes.html');
    if (name !== 'passport' && !before) await one.run("localStorage.setItem('pip.age', 'kids');"); // the passport asks for it
    if (before) { await one.go('https://malign.io/map.html'); await one.run(before); }
    await one.go(`https://${page}`);
    const said = await one.run(`${HELP} const said = await (async () => { ${steps} })(); if (window.wrongs.length) throw new Error(window.wrongs.join(' | ')); return 'played: ' + said;`);
    if (!String(said).startsWith('played: ')) throw new Error(said);
    console.log(`The ${name} ${said}`);
    if (pictures) await one.shot(join(pictures, `played-${name.replaceAll(' ', '-')}.png`));
  } catch (error) { report(390, `the ${name}`, [/** @type {Error} */ (error).message]); if (pictures) await one.shot(join(pictures, `stopped-${name.replaceAll(' ', '-')}.png`)).catch(() => {}); }
  await one.close().catch(() => {});
}
proxy.close(); site.close(); site.closeAllConnections();
rmSync(secrets, { recursive: true, force: true });
console.log(bad ? `${bad} of ${pages.length * 2} visits in ${browser} have something to look at.` : process.env.PRESSES === 'none' ? `The games are fine in ${browser}.` : `All ${pages.length * 2} visits in ${browser} are fine.`);
process.exit(bad ? 1 : 0);
