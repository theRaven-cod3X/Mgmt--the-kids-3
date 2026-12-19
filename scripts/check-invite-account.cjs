// Optional Playwright smoke check: two independent phones, one disposable local server.
// All accounts exist only in this test. Never log invitation links or authentication data.
const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');
let phase='initializing the local server';

async function player(browser, origin, name, errors) {
  const page = await browser.newPage({
    viewport:{width:390,height:844}, hasTouch:true, isMobile:true,
    serviceWorkers:'block', reducedMotion:'reduce', locale:'en',
  });
  page.setDefaultTimeout(10000);
  const calls = [];
  page.on('pageerror', () => errors.push('Browser error'));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) {
      errors.push('Unexpected off-site request');
      return route.abort();
    }
    if (url.pathname === '/seed') return route.fulfill({ contentType:'text/html', body:'<title>Fixture</title>' });
    if (url.pathname.startsWith('/api/invites')) {
      if (url.search || req.method() !== 'POST') errors.push('Expected private POST without a query');
      calls.push(url.pathname);
    }
    if (url.pathname.startsWith('/api/arcade') || url.pathname === '/api/games' && req.method() === 'POST')
      errors.push('Unexpected progress or score request');
    return route.continue();
  });
  const signup = await fetch(origin+'/api/account/password', {
    method:'POST', body:JSON.stringify({name, password:randomBytes(24).toString('hex'), create:true}),
  });
  assert.equal(signup.status,201);
  const {session,userId,expiresAt,tag} = await signup.json();
  const pin = String(randomInt(1000,10000));
  await page.goto(origin+'/seed');
  await page.evaluate(async ({name,pin,session,userId,expiresAt,tag})=>{
    const {store} = await import('./store.js'), {makePin} = await import('./security.js');
    const {readBook} = await import('./arcade-progress.js');
    store.setLanguage('en'); store.markCreditsSeen(); localStorage.setItem('gol.toured','1');
    const owner=store.create(name,'ok','human','25-44');
    const round={version:1,game:'comet',seed:42,actions:[14170],relaxed:false};
    Object.assign(owner, {
      pin:await makePin(pin), session, userId, tag, sessionUntil:expiresAt, team:'green',
      value:'family', share:false, profileTypes:['anonymous'], valueAsked:true, walletSkipped:true,
      humanCheck:{verdict:'unchecked',proof:null,at:new Date().toISOString()},
      arcade:readBook({version:1,pending:{comet:{round,mode:'solo',seconds:7}}}),
    });
    store.save(); store.signOut();
  },{name,pin,session,userId,expiresAt,tag});
  async function pick() {
    await page.locator('.faces .pick').filter({hasText:name}).click();
    await page.locator('#unlock-pin').fill(pin).catch(()=>{throw Error('Could not enter test PIN');});
  }
  async function unlock() {
    await page.goto(origin+'/seed');
    await page.goto(origin);
    await page.locator('#view').getByRole('button',{name:'Choose player',exact:true}).click();
    await pick();
    await page.locator('#view .picks.wide').waitFor();
  }
  await unlock();
  const book = () => page.evaluate(async ()=>(await import('./store.js')).store.list()[0].arcade);
  return {page,userId,unlock,pick,book,calls};
}

async function submit(page, selector, path, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(r=>new URL(r.url()).pathname===path && r.request().method()==='POST'),
    page.locator(selector).click(),
  ]);
  assert.equal(response.status(),status,path);
  // Error responses can be discarded by the caller before Chromium buffers
  // their body. Check the HTTP status here and the visible error in the UI.
  return {sent:response.request().postDataJSON(),received:response.ok() ? await response.json() : null};
}
async function compose(sender, recipient) {
  const {page} = sender;
  await page.evaluate(()=>{location.hash='invite';});
  await page.locator('#invite-game').selectOption('comet');
  await page.locator('[data-invite-mode=private]').click();
  await page.locator('#invite-recipient').fill(recipient.userId);
  const {sent,received} = await submit(page,'#invite-create','/api/invites');
  assert.deepEqual(Object.keys(sent).sort(),['adult','game','recipient','seed']);
  assert.ok(sent.adult===true && sent.game==='comet' && sent.recipient===recipient.userId);
  assert.deepEqual(Object.keys(received).sort(),['code','expiresAt']);
  await page.waitForFunction(()=>document.querySelector('#invite-link')?.value.includes('#join-v1-'));
  const field = page.locator('#invite-link');
  assert.ok(await field.evaluate(node=>node.readOnly));
  const link = await field.inputValue();
  const {privateLink} = await import('../public/invite-code.js');
  assert.ok(link===privateLink(received.code),'link contains only the one-use invitation');
  return {link,game:sent.game,seed:sent.seed,code:received.code};
}
async function accept(recipient, invite, {direct=false, unavailable=false}={}) {
  const {page,calls} = recipient;
  const before = calls.length;
  if (direct) {
    // Stay on loopback, using just the fragment from the real link.
    await page.evaluate(hash=>{location.hash=hash;},new URL(invite.link).hash);
  } else {
    if (new URL(page.url()).hash==='#invite') {
      await page.evaluate(()=>{location.hash='games';});
      await page.locator('#view .scene-arcade').waitFor();
    }
    await page.evaluate(()=>{location.hash='invite';});
    await page.locator('#invite-join').click();
    await page.locator('#invite-input').fill(invite.link);
    await page.locator('#invite-open').click();
  }
  await page.locator('#invite-accept').waitFor();
  assert.ok(new URL(page.url()).hash==='#invite','the private code should be cleared from the address bar');
  assert.equal(calls.length,before,'reading a link must not consume it');
  if (!unavailable) {
    phase='resuming a pending invite after switching players';
    await page.locator('#invite-switch').click();
    await recipient.pick();
    await page.locator('#invite-accept').waitFor();
    assert.equal(calls.length,before,'selecting a player cannot consume an invitation');
    phase='recovering from an expired session';
    await page.route('**/api/invites/accept',route=>route.fulfill({status:401,body:'{}'}),{times:1});
    await submit(page,'#invite-accept','/api/invites/accept',401);
    await page.locator('.iv-panel').getByRole('button',{name:'Choose player',exact:true}).click();
    await recipient.pick();
    await page.locator('#invite-accept').waitFor();
    phase='explicitly accepting the original invite';
  }
  const {sent,received} = await submit(page,'#invite-accept','/api/invites/accept',unavailable?404:200);
  assert.deepEqual(Object.keys(sent).sort(),['adult','code']);
  assert.ok(sent.code===invite.code && sent.adult===true);
  if (unavailable) {
    await page.locator('#invite-status[role=status]').filter({hasText:/expired/}).waitFor();
    assert.equal(await page.locator('#invite-play:visible,.pa-stage').count(),0);
    return;
  }
  assert.deepEqual(received,{game:invite.game,seed:invite.seed});
  return playAsGuest(page,invite);
}
async function playAsGuest(page,invite) {
  await page.locator('#invite-play').click();
  const dialog=page.locator('.pa-dialog[open]');
  await dialog.locator('.pa-stage .pa-comet').waitFor();
  const locked = () => page.evaluate(async ()=>!(await import('./store.js')).store.current());
  assert.equal(await locked(),true,'the account must lock before handing over the board');
  assert.doesNotMatch(await page.locator('#view').innerText(),/Cloud\.Reed|Amber\.Fern/);
  const course=[];
  for(let i=1;i<=5;i++) {
    await dialog.locator('.comet-count [aria-current=step]').filter({hasText:String(i)}).waitFor();
    course.push(await dialog.locator('.comet-field').innerText());
    await dialog.getByRole('button',{name:'Launch',exact:true}).click();
  }
  await dialog.locator('.pa-result').waitFor();
  const {simulate} = await import('../public/arcade-comet.js');
  const score = simulate(invite.seed,Array(5).fill(70*201+100),false).score;
  assert.equal(await dialog.locator('.pa-total').innerText(),String(score));
  assert.doesNotMatch(await dialog.innerText(),/Personal best|Your last game|Save privately|Share score|Leaderboard|Invite/);
  await dialog.locator('.pa-bar').getByRole('button',{name:'Close'}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await locked(),true);
  return course;
}

async function check(browser,origin) {
  const errors=[];
  phase='unlocking the two test players';
  const sender=await player(browser,origin,'Amber.Fern',errors);
  const recipient=await player(browser,origin,'Cloud.Reed',errors);
  const senderBook=await sender.book(), recipientBook=await recipient.book();
  assert.deepEqual(recipientBook.pending.comet.round.actions,[14170]);
  phase='creating the first private invitation';
  const first=await compose(sender,recipient);
  phase='playing the sender’s board';
  await sender.page.locator('#invite-handoff').click();
  const course=await playAsGuest(sender.page,first);
  phase='accepting the pasted invitation and playing';
  assert.deepEqual(await accept(recipient,first),course,'both players must get all five identical targets');
  phase='checking one-use redemption via a direct link';
  await recipient.unlock();
  await accept(recipient,first,{direct:true,unavailable:true});

  phase='creating a new invitation and revoking it';
  await sender.unlock();
  const second=await compose(sender,recipient);
  assert.ok(first.code!==second.code);
  await sender.page.locator('#invite-revoke').click();
  assert.deepEqual(sender.calls,['/api/invites','/api/invites'],'revocation requires confirmation');
  await submit(sender.page,'#invite-confirm','/api/invites/revoke');
  phase='checking the revoked invitation';
  await accept(recipient,second,{unavailable:true});
  phase='checking both private books';
  assert.deepEqual(recipient.calls,Array(3).fill('/api/invites/accept'));
  assert.deepEqual(await sender.book(),senderBook);
  assert.deepEqual(await recipient.book(),recipientBook);
  for (const {page} of [sender,recipient]) {
    const clean = await page.evaluate(codes=>codes.every(code=>!JSON.stringify([localStorage,sessionStorage]).includes(code)),[first.code,second.code]);
    assert.ok(clean,'private codes must not be written to browser storage');
  }
  assert.deepEqual(errors,[]);
  console.log('Private invitations passed: explicit acceptance, same board, guest lock, no progress changes, single use and confirmed revocation.');
}
async function main() {
  const {createServer} = await import('../server/server.js');
  const app = createServer({dbPath:':memory:',requireAccount:true,pipWriter:null,pipChat:null,accountSecret:randomBytes(32).toString('hex')});
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=EXCLUDE 127.0.0.1, MAP * ~NOTFOUND'],
  });
  try {
    await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
    await check(browser,'http://127.0.0.1:'+app.address().port);
  } finally { await browser.close(); app.close(); }
}
main().catch(error=>{
  // Do not echo a generated private link, PIN or session in a browser error report.
  console.error('Failed while '+phase+'. '+error.message.split('\n')[0].replace(/[0-9a-f]{32,}/gi,'[redacted]'));
  process.exitCode=1;
});
