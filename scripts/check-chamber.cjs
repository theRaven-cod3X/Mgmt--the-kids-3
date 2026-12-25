// Optional browser QA. Run with a local Playwright and Chromium installation.
// The game uses real session, signature and membership checks on loopback.
// Only the two wallet extensions and Firebase provider are simulated.
const assert = require('node:assert/strict');
const tellYear = require('./tell-year.cjs');
const crypto = require('node:crypto');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

async function run() {
  const { createServer } = await import('../server/server.js');
  const { createSqliteStore } = await import('../server/storage/sqlite.js');
  const { addressOf, publicKeyFor, signHash, personalHash } = await import('../server/eth.js');
  const { addressFromPublicKey, adr036SignDoc } = await import('../server/dao.js');
  const eth = crypto.randomBytes(32), ethAddress = addressOf(publicKeyFor(eth));
  const pair = crypto.generateKeyPairSync('ec', { namedCurve:'secp256k1' });
  const { x, y } = pair.publicKey.export({format:'jwk'});
  const pk = Buffer.concat([Buffer.from([Buffer.from(y,'base64url')[31] & 1 ? 3 : 2]),Buffer.from(x,'base64url')]);
  const cosmos = addressFromPublicKey(pk,'cosmos'), uid = crypto.randomUUID();
  const server = createServer({
    store:createSqliteStore({ dbPath:':memory:' }), accountSecret:crypto.randomUUID(), requireAccount:true,
    pipChat:null, pipWriter:null, officeDomain:'gameoflife.digital', chamberGenesis:Date.now()-400*86400000,
    chamberRehearsal:true, firebase:{config:{projectId:'demo-standalone'},
      async verify(proof,{reserve}) { return proof === 'offline' && reserve(uid) ? uid : null; } },
  });
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const context = await browser.newContext({ locale:'en', reducedMotion:'reduce', serviceWorkers:'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    let errors = 0, calls = 0;
    page.on('pageerror',()=>errors++);
    await context.route('**/*',route=>{
      const url = new URL(route.request().url());
      if (url.origin !== origin) { errors++; return route.abort(); }
      if (url.pathname.startsWith('/api/')) calls++;
      if (url.pathname === '/firebase-access.html') {
        return route.fulfill({ contentType:'text/html', body:
          '<script>window.onmessage=e=>{if(e.origin===location.origin && e.data.type==="vn-firebase-open")' +
          'opener.postMessage({type:"vn-firebase-credential",credential:"offline"},location.origin)};' +
          'opener.postMessage({type:"vn-firebase-ready"},location.origin)</script>' });
      }
      return route.continue();
    });

    for (const [width,lang] of [[1440,'en'],[390,'en'],[360,'ar'],[320,'de'],[840,'sk']]) {
      await page.setViewportSize({width,height:820});
      const before = calls;
      await page.goto(origin+'/chamber.html'+(width<390?'?slow=1':'')+'#senate');
      await page.locator('.hero h1 + .pl-land').waitFor({state:'attached'});
      assert.equal(calls,before);
      await tellYear(page);
      await page.selectOption('.language',lang);
      const seats = page.locator('.chamber-seat');
      await seats.first().waitFor();
      assert.equal(await seats.count(),27);
      await seats.nth(4).click();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await page.locator('.split .menu').selectOption({index:26});
      assert.equal(await seats.last().getAttribute('aria-pressed'),'true');
      for (const id of ['senate','assembly','motions','imperator','account','desk']) {
        await page.locator('.tab[href="#'+id+'"]').click();
        await page.locator('.tab[aria-current][href="#'+id+'"]').waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),lang+' '+id);
      }
      await page.goBack();
      await page.locator('.tab[href="#account"][aria-current]').waitFor();
      await page.reload();
      await page.locator('#age-door').waitFor();
      assert.equal(await page.locator('.tab').count(),0);
    }
    // The two voices: led to from the Assembly, readable while the desk is away, on the smallest screens too.
    await context.route('**/api/chamber*',route=>route.abort());
    for (const [width,height,lang,query] of [[320,640,'de','?slow=1'],[568,320,'ar','?slow=1'],[320,640,'ur',''],[1280,800,'en','']]) {
      await page.setViewportSize({width,height});
      await page.goto('about:blank');
      await page.goto(origin+'/chamber.html'+query+'#voices');
      await tellYear(page);
      await page.selectOption('.language',lang);
      await page.locator('.voice').nth(2).waitFor();
      assert.equal(await page.locator('.voices h1').count(),1);
      assert.equal(await page.locator('.tab[href="#assembly"][aria-current]').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),lang+' voices');
      if (process.env.PICTURES) await page.screenshot({path:process.env.PICTURES+'/voices-'+lang+'-'+width+'.png',fullPage:true});
    }
    await context.unroute('**/api/chamber*');
    await page.locator('.voices a[href="#assembly"]').click();
    await page.reload();
    await tellYear(page);
    if (process.env.PICTURES) await page.waitForTimeout(500).then(()=>page.screenshot({path:process.env.PICTURES+'/assembly.png',fullPage:true}));
    await page.locator('main a[href="#voices"]').click();
    await page.locator('.voices').waitFor();
    await page.exposeFunction('metaSign',msg=>'0x'+signHash(personalHash(Buffer.from(msg.slice(2),'hex').toString('utf8')),eth).toString('hex'));
    await page.exposeFunction('daoSign',msg=>({ pub_key:{value:pk.toString('base64')},
      signature:crypto.sign('sha256',adr036SignDoc(cosmos,msg),{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64') }));
    await page.addInitScript(({cosmos,ethAddress})=>{
      window.ethereum = { isMetaMask:true, on:(event,cb)=>window[event]=cb, removeListener:event=>delete window[event],
        request:({method,params})=>method==='personal_sign'?window.metaSign(params[0]):Promise.resolve([ethAddress]) };
      window.keplr = {enable:async()=>{},getKey:async()=>({bech32Address:cosmos}),signArbitrary:(_,__,msg)=>window.daoSign(msg)};
    },{cosmos,ethAddress});
    const btn = name=>page.getByRole('button',{name,exact:true});
    const confirm = async name=>{
      await btn(name).click();
      await btn('Confirm').click();
      await page.locator('#notice:not(:empty)').waitFor();
      assert.equal(await page.locator('#notice').textContent(),'Recorded');
    };
    await page.goto('about:blank');
    await page.goto(origin+'/chamber.html#account');
    await tellYear(page);
    await btn('Sign in with MetaMask').click();
    await btn('Join the community').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog[open]').count(),0);
    await confirm('Join the community');
    await btn('Leave the community').waitFor();
    await page.locator('.tab[href="#senate"]').click();
    await page.locator('.menu').selectOption('music');
    await confirm('Follow seat');
    await page.locator('.tab[href="#account"]').click();
    await page.getByText('Vacant · Music').click();
    await btn('Unfollow seat').waitFor();
    await page.locator('.tab[href="#account"]').click();
    await confirm('Join the DAO');
    await btn('Leave the DAO').waitFor();
    await page.locator('summary').click();
    await btn('Show').click();
    assert.equal((await page.locator('code').textContent()).length,64);
    await page.locator('.tab[href="#motions"]').click();
    await confirm('Submit motion');
    assert.equal(await page.getByText('Signatures · 1 / 10').count(),1);
    assert.equal(await page.locator('code').count(),0);
    await page.locator('.tab[href="#account"]').click();
    await confirm('Leave the DAO');
    await btn('Join the DAO').waitFor();
    await page.evaluate(()=>window.accountsChanged([]));
    await btn('Sign in with MetaMask').waitFor();
    assert.equal(await page.locator('code').count(),0);
    await btn('Sign in with Firebase').click();
    await btn('Join the community').waitFor();
    assert.equal(await btn('Leave the community').count(),0);
    await confirm('Join the community');
    await btn('Leave the community').waitFor();
    await btn('Sign out').click();
    await btn('Sign in with MetaMask').waitFor();
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,'']);
    assert.equal(errors,0);
    console.log('Chamber passed at five widths with isolated sign-ins, memberships, follows, motion and locks.');
  } finally { await browser.close(); server.close(); }
}
run().catch(error=>{ console.error(error.name + ' in chamber QA at ' + error.stack?.match(/check-chamber\.cjs:\d+/)?.[0]); process.exitCode = 1; });
