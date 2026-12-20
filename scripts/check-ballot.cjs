// Optional offline UI test. All requests use synthetic fixtures. No wallet app, session, network or funds.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { existsSync, readFileSync } = require('node:fs');
const { delimiter, join, resolve, sep } = require('node:path');
const origin = 'https://ballot.example.invalid', assets = resolve(__dirname, '../public');

async function check(browser,width) {
  const { encode } = await import('../public/bech32.js');
  const { ballotMessage, ballotReceipt, BALLOT_MS } = await import('../public/ballot-words.js');
  const address = encode('cosmos',Array(32).fill(3));
  const signed = {publicKey:Buffer.alloc(33,2).toString('base64'),signature:Buffer.alloc(64,3).toString('base64')};
  const proposal = {id:'sample',round:2,title:'A synthetic motion',summary:'Test the advisory ballot?',opensAt:new Date(Date.now()-10000).toISOString(),
    closesAt:new Date(Date.now()+600000).toISOString()};
  let unavailable = false, upcoming = true;
  const member = {address,handle:'Fixture',name:null,joinedAt:'2026-01-01'};
  const context = await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width,height:810}});
  let proof = null, closed = false, challenges = 0, casts = 0, last;
  const errors = [], totals = {yes:2,no:1,abstain:2};
  try {
    await context.route('**/*',async route=>{
      const req=route.request(), url = new URL(req.url()), path=url.pathname;
      if(url.origin===origin && path==='/') return route.fulfill({ contentType:'text/html', body:
        '<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/styles.css"><details open><summary>Wallet</summary><div id="mount"></div></details>' });
      if(url.origin===origin && path.startsWith('/api/')) {
        const reply = json => route.fulfill({json});
        if(path==='/api/dao/membership') return reply({days:30,playDays:7});
        if(path==='/api/dao/profiles/'+address) return reply(member);
        const root = '/api/dao/v1/ballot/';
        if(path===root+'status') return reply({enabled:true,proposal,phase:upcoming?'upcoming':closed?'closed':'open',
          eligible:!proof && !closed && !upcoming,receipt:proof?.receipt||null,totals:closed?totals:null});
        if(path===root+'challenge'){
          challenges++;
          const now=Date.now(), ticket={nonce:String(challenges).padStart(32,'0'),
            issuedAt:new Date(now).toISOString(),expiresAt:new Date(now+BALLOT_MS).toISOString()};
          last=ballotMessage({address,proposal,choice:req.postDataJSON().choice,...ticket});
          return reply({...ticket,message:last});
        }
        if(path===root+'cast') {
          casts++;
          const receipt = await ballotReceipt({message:last,...signed});
          proof={message:last,...signed,receipt};
          return reply({receipt});
        }
        if(path===root+'results' && unavailable) return route.fulfill({status:503,json:{}});
        if(path===root+'results') return reply({proposal,totals,receipts:[proof.receipt,...['1','2','3','4'].map(n=>n.repeat(64))].sort()});
        if(path===root+'proof') return reply(proof);
      }
      const file = resolve(assets,'.'+path);
      if(url.origin===origin && file.startsWith(assets+sep) && existsSync(file)) return route.fulfill({path:file});
      errors.push(path); return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',()=>errors.push('Script error'));
    page.setDefaultTimeout(7500);
    await page.goto(origin);
    await page.evaluate(async ({member,signed})=>{
      const {membershipView}=await import('./membership-view.js');
      const ac=new AbortController();
      window.leap={getKey:async()=>({bech32Address:member.address}),signArbitrary:async()=>{
        if(!window.released) await new Promise(resolve=>{window.release=resolve;});
        return {pub_key:{value:signed.publicKey},signature:signed.signature};
      }};
      document.getElementById('mount').append(membershipView({address:member.address,provider:'leap',
        session:'fixture',nickname:'',nameToken:'',member,ready:true,current:()=>true,canSign:()=>true,
        login:()=>{},commit:()=>{},signal:ac.signal}));
    },{member,signed});
    const box=page.locator('.advisory'), summary=box.locator('summary');
    const button=name=>box.getByRole('button',{name,exact:true});
    const review=async()=>{
      await summary.click();
      await button('Abstain').click();
      assert.equal(await button('Sign and submit').isDisabled(),true);
      await box.getByRole('checkbox').check();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    };
    await summary.click();
    await box.getByText('Voting has not started.').waitFor();
    assert.ok((await box.innerText()).includes(proposal.title));
    assert.ok((await box.innerText()).includes('UTC'));
    await summary.click();
    upcoming=false;
    await review();
    assert.equal(challenges,0);
    await button('Sign and submit').click();
    await page.waitForFunction(()=>!!window.release);
    await button('Cancel').click();
    await page.evaluate(()=>{window.released=true;window.release();});
    await review();
    assert.equal(casts,0);
    await button('Sign and submit').click();
    await button('Download private receipt').waitFor();
    assert.equal(casts,1);
    const save=async()=>{
      const got=page.waitForEvent('download');
      await button('Download private receipt').click();
      const file=await got;
      assert.deepEqual(JSON.parse(readFileSync(await file.path(),'utf8')),proof);
      await file.delete();
    };
    await save();
    await summary.click();
    closed=true;
    unavailable=true;
    await summary.click();
    await button('Try again').waitFor();
    await save();
    unavailable=false;
    await button('Try again').click();
    await box.locator('.ballot-counts').waitFor();
    assert.equal(await button('Sign and submit').count(),0);
    await save();
    await page.locator('body > details > summary').click();
    await box.locator('.dao-address').waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}
async function main(){
  const executablePath=process.env.CHROMIUM_PATH || (process.env.PATH || '').split(delimiter).map(dir=>join(dir,'chromium')).find(existsSync);
  const browser=await chromium.launch({executablePath,args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  try {for(const width of [360,1280]) await check(browser,width);} finally {await browser.close();}
  console.log('Passed offline wallet consent, cancellation, private download, inclusion and closing at both widths');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
