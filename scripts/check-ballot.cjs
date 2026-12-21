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
  let proof = null, closed = false, challenges = 0, casts = 0, last, lostReply = false, proofDown = false, statusDown = false, proofStatus = 0;
  const reads = {status:0, results:0, proof:0};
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
        const op = path.slice(root.length);
        if (op in reads) reads[op]++;
        if(path===root+'status' && statusDown) return route.fulfill({status:503,json:{}});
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
          // The vote is stored, but the answer never arrives.
          if(lostReply) return route.fulfill({status:503,json:{}});
          return reply({receipt});
        }
        if(path===root+'results' && unavailable) return route.fulfill({status:503,json:{}});
        if(path===root+'results') return reply({proposal,totals,receipts:[proof.receipt,...['1','2','3','4'].map(n=>n.repeat(64))].sort()});
        if(path===root+'proof' && proofDown) return route.fulfill({status:503,json:{}});
        if(path===root+'proof' && proofStatus) return route.fulfill({status:proofStatus,json:{error:'fixture'}});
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
    // Wait for the request itself, then two frames, instead of a fixed delay.
    const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const press=async(locator,op)=>{
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/dao/v1/ballot/'+op)),locator.press('Enter')]);
      await frames();
    };
    const focused=locator=>locator.evaluate(e=>e===document.activeElement);
    const review=async()=>{
      await summary.click();
      await button('Abstain').click();
      // Choosing only opens the review: unchecked, signing disabled, focus on the consent box,
      // with the wallet, the exact answer and the whole statement in one group.
      assert.equal(await button('Sign and submit').isDisabled(),true);
      const group=box.getByRole('group');
      assert.equal(await box.getByRole('checkbox').isChecked(),false);
      assert.equal(await box.getByRole('checkbox').evaluate(e=>e===document.activeElement),true);
      const text=await group.innerText();
      for (const part of [member.address,'Review vote · Abstain','until 30 days after closing']) assert.ok(text.includes(part),part);
      assert.ok((await box.innerText()).includes('cannot move funds, release software or change the Charter'));
      await box.getByRole('checkbox').check();
      assert.deepEqual(await page.evaluate(()=>{const w=innerWidth;return document.documentElement.scrollWidth<=w?[]:[...document.querySelectorAll("*")].filter(e=>e.getBoundingClientRect().right>w+0.5).map(e=>e.tagName+"."+e.className+" "+Math.round(e.getBoundingClientRect().right)).slice(0,6);}),[]);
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
    assert.equal(await summary.evaluate(e=>e===document.activeElement),true);
    await page.evaluate(()=>{window.released=true;window.release();});
    await review();
    assert.equal(casts,0);
    // Uncertain submission: only the status is read again, never a new challenge, signature or cast.
    lostReply=true;
    await button('Sign and submit').click();
    await button('Check vote status').waitFor();
    assert.equal(casts,1);
    // A failed status check keeps its announced message and its own button, and still reads only the status.
    statusDown=true;
    const status=button('Check vote status');
    let mark={...reads};
    const first=await box.getByRole('alert').elementHandle();
    await status.focus();
    await press(status,'status');
    await box.getByRole('alert').filter({hasText:'could not confirm your vote'}).waitFor();
    assert.equal(await first.evaluate(e=>e.isConnected),false);
    assert.equal(await focused(status),true);
    assert.deepEqual([reads.status-mark.status,reads.results-mark.results,reads.proof-mark.proof,challenges,casts],[1,0,0,2,1]);
    statusDown=false;
    lostReply=false;
    const before={...reads};
    await button('Check vote status').click();
    await button('Download private receipt').waitFor();
    assert.deepEqual([reads.status-before.status,reads.results-before.results,reads.proof-before.proof,challenges,casts],[1,0,0,2,1]);
    assert.ok((await box.innerText()).includes(proposal.title));
    assert.match(await box.locator('.ballot-deadline time').getAttribute('datetime'),/^\d{4}-\d\d-\d\dT/);
    const save=async(name='Download private receipt')=>{
      const got=page.waitForEvent('download');
      await button(name).click();
      const file=await got;
      assert.deepEqual(JSON.parse(readFileSync(await file.path(),'utf8')),proof);
      await file.delete();
    };
    await save();
    await summary.click();
    closed=true;
    unavailable=true;
    // The round has now closed: move the page's clock past the closing time.
    await page.evaluate(()=>{const now=Date.now;window.shift=700000;Date.now=()=>now()+window.shift;});
    await summary.click();
    // A1: the public count fails. The vote stays recorded, totals stay hidden and only results are read again.
    const count=button('Check public count again');
    await count.waitFor();
    await box.getByRole('alert').filter({hasText:'public count'}).waitFor();
    assert.equal(await box.locator('.ballot-counts').count(),0);
    assert.ok((await box.innerText()).includes('Vote recorded'));
    mark={...reads};
    await count.focus();
    await press(count,'results');
    await box.getByRole('alert').filter({hasText:'public count'}).waitFor();
    assert.deepEqual([reads.status-mark.status,reads.results-mark.results,reads.proof-mark.proof],[0,1,0]);
    assert.equal(await count.evaluate(e=>e===document.activeElement),true);
    await save();
    unavailable=false;
    mark={...reads};
    await count.click();
    await box.locator('.ballot-counts').waitFor();
    assert.deepEqual([reads.status-mark.status,reads.results-mark.results],[0,1]);
    assert.ok((await box.innerText()).includes('Your receipt appears in this round.'));
    assert.equal(await button('Sign and submit').count(),0);
    // A2: the private file fails. Totals and the recorded vote stay; only the proof is read again.
    proofDown=true;
    await button('Download private receipt').click();
    const again=button('Retry download');
    await again.waitFor();
    await box.getByRole('alert').filter({hasText:'pip-ballot.json'}).waitFor();
    assert.equal(await again.evaluate(e=>e===document.activeElement),true);
    assert.equal(await box.locator('.ballot-counts').count(),1);
    mark={...reads};
    await again.focus();
    await press(again,'proof');
    await box.getByRole('alert').filter({hasText:'pip-ballot.json'}).waitFor();
    assert.deepEqual([reads.status-mark.status,reads.results-mark.results,reads.proof-mark.proof],[0,0,1]);
    assert.equal(await again.evaluate(e=>e===document.activeElement),true);
    proofDown=false;
    await save('Retry download');
    await button('Download private receipt').waitFor();
    const reopen=async()=>{
      await summary.click();
      await summary.click();
      await box.locator('.ballot-counts').waitFor();
    };
    // Access to the file ends for good: 404 (erased after the review) and 403 (withdrawn or rejoined) offer no retry,
    // keep the verified totals and move keyboard focus to a visible note.
    for (const [code,text] of [[404,'no longer available'],[403,'no longer has access']]) {
      proofStatus=code;
      mark={...reads};
      const file=button('Download private receipt');
      await file.focus();
      await press(file,'proof');
      const note=box.getByRole('status').filter({hasText:text});
      await note.waitFor();
      assert.deepEqual([await button('Retry download').count(),await button('Download private receipt').count()],[0,0]);
      assert.equal(await box.locator('.ballot-counts').count(),1);
      assert.equal(await focused(note),true);
      assert.notEqual(await note.evaluate(e=>getComputedStyle(e).outlineStyle),'none');
      assert.deepEqual([reads.status-mark.status,reads.results-mark.results,reads.proof-mark.proof,challenges,casts],[0,0,1,2,1]);
      await reopen();
    }
    // 401: signed out on the server. The private view clears and asks to sign in again.
    proofStatus=401;
    await button('Download private receipt').click();
    await button('Sign in').waitFor();
    assert.equal(await box.locator('.dao-address').count(),0);
    proofStatus=0;
    // The open view crosses the review deadline: the file is no longer offered, and nothing is requested.
    await summary.click();
    const ends=Date.parse(proposal.closesAt)+30*86400000;
    await page.evaluate(end=>{window.shift=0;window.shift=end-3000-Date.now();},ends);
    await summary.click();
    await button('Download private receipt').waitFor();
    mark={...reads};
    await box.getByRole('status').filter({hasText:'no longer available'}).waitFor({timeout:6000});
    assert.equal(await button('Download private receipt').count(),0);
    assert.equal(reads.proof-mark.proof,0);
    assert.ok((await box.innerText()).includes('Vote recorded'));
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
  console.log('Passed offline wallet consent, cancellation, lost reply and failed status check, private download, count and file retries, inclusion, ended file access, sign-out, review deadline and closing at both widths');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
