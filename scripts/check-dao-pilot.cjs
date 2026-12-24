// Optional browser QA. All traffic stays on this local in-memory game and the static examples.
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
(async()=>{
  const {createServer}=await import('../server/server.js');
  const app=createServer({dbPath:':memory:',pipWriter:null,pipChat:null,ballotJournal:null});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  const root='http://127.0.0.1:'+app.address().port+'/';
  const browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  const capture=process.argv[2];
  try {
    for(const width of [390,1440,320]){
      const page=await browser.newPage({viewport:{width,height:width===1440?1000:840},reducedMotion:'reduce',colorScheme:width===320?'dark':'light'});
      page.setDefaultTimeout(25000);
      const issues=[],requests=[];
      page.on('pageerror',err=>issues.push(err.message));
      await page.route('**/*',r=>{
        const req=r.request();
        if(!req.url().startsWith(root)||req.method()!=='GET'){issues.push('Non-local request');return r.abort();}
        if(req.url().includes('/api/'))requests.push(req.url().slice(root.length));
        return r.continue();
      });
      const visit=async id=>{
        await page.evaluate(id=>location.hash=id,id);
        await page.locator('#'+id).waitFor();
        await page.evaluate(()=>document.fonts.ready);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
        if(capture)await page.screenshot({path:join(capture,id+'-'+width+'.png')});
      };
      await page.goto(root+'dao.html'+(width===320?'?slow=1':'')+'#treasury');
      await tellYear(page);
      await visit('treasury');
      const heading = s=>page.locator('.lab').filter({has:page.getByRole('heading',{name:s})});
      await visit('simulator');
      const budget=heading('Can the treasury afford it?');
      await budget.locator('select').selectOption('author');
      await budget.getByText(/only after the handover/).waitFor();
      await budget.getByLabel('Start of vote').fill('2030-04-25');
      await budget.getByText('600 DUKT').first().waitFor();
      await budget.getByLabel('Requested DUKT').fill('99999999');
      await budget.getByText(/Check the date/).waitFor();
      await visit('milestone');
      const grants=heading('A music lesson for everyone');
      for(const index of [1,2,3]){
        await grants.locator('select').selectOption(String(index));
        assert.ok((await grants.locator('dd').nth(1).textContent())===(index===2?'1,200 DUKT':'600 DUKT'));
      }
      const download=page.waitForEvent('download');
      await grants.getByText('Download sample report').click();
      assert.equal((await download).suggestedFilename(),'pip-grant-example.json');
      await visit('validators');
      for(let i=0;i<3;i++){
        await page.getByText('Life continues',{exact:true}).click();
        await page.getByText('Check the world history').click();
        assert.equal(await page.locator('#world-action code').count(),i+1);
        if(i!==2)await page.getByText('Grow this world',{exact:false}).click();
      }
      assert.equal(await page.locator('#world-action code').last().textContent(),'9f4204dd1f92c805f7166cdf3ca7aafaf6cbb52be06822f0959cd6cdaabb4f1d');
      await page.getByText('Start over',{exact:true}).click();
      await page.getByText('Edit your drawing').click();
      const cell=page.getByRole('button',{name:'Row 1, column 1',exact:true});
      const before=await cell.getAttribute('aria-pressed');
      await cell.press('Space');
      assert.notEqual(await cell.getAttribute('aria-pressed'),before);
      assert.deepEqual(requests,[]);
      await visit('training');
      await page.locator('#load-round').click();
      await page.locator('#round-view').getByText(/No reviewed round|Nodes/).first().waitFor();
      await visit('constitution');
      await visit('assembly');
      await page.locator('#load-count').click();
      await page.getByText(/No published count/).waitFor();
      assert.deepEqual(requests,['api/dao/v1/overview','api/dao/v1/ballot/results']);
      assert.deepEqual(issues,[]);
      await page.close();
      console.log(width,'passed. Budgets, receipts, signers, world replay, offline boundaries and navigation.');
    }
  }finally{await browser.close();app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
