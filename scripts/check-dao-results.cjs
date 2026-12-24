// Optional browser QA. Run with node scripts/check-dao-results.cjs.
// Serve the real guide in an offline context. Only the two public reads use fixtures.
const { chromium } = require('playwright');
const tellYear = require('./tell-year.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { resolve, sep } = require('node:path');
const origin = 'https://dao.example.invalid';
const assets = resolve(__dirname, '../public');
const proposal = {
  id:'caption-replay', round:2, title:'Replay a caption',
  summary:'Should adults be able to repeat the last caption without advancing the tutorial?',
  opensAt:'2026-11-25T12:00:00.000Z', closesAt:'2026-12-09T12:00:00.000Z',
};
const receipts = ['1','2','3','4','a'].map(c => c.repeat(64));
const count = {proposal, totals:{yes:2,no:1,abstain:2}, receipts};

async function check(browser, width, base, report) {
  const page = await browser.newPage({offline:true, serviceWorkers:'block', locale:'en-GB',
    reducedMotion:'reduce', colorScheme:width === 320 ? 'dark' : 'light',
    viewport:{width, height:width === 320 ? 640 : width === 390 ? 844 : 960}});
  page.setDefaultTimeout(7500);
  const el = selector => page.locator(selector);
  const errors = [], reads = [];
  let reply;
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    const path = url.pathname;
    if (url.origin === origin && req.method() === 'GET') {
      if (['/api/dao/v1/ballot/results','/api/dao/v1/overview'].includes(path)) {
        const headers = req.headers();
        if (url.search || headers.cookie || headers.authorization || headers.referer) errors.push('Unexpected request data');
        reads.push(path);
        if (reply) return route.fulfill(reply);
      }
      const file = resolve(assets, '.' + path);
      if (file.startsWith(assets + sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
    }
    errors.push('Unexpected request');
    return route.abort();
  });
  const visit = async section => {
    await page.evaluate(id => { location.hash = id; }, section);
    await el('#'+section).waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const fits = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  const read = async (kind, response, heading, retry = false) => {
    const before = reads.length;
    reply = response;
    const button = el('#load-'+kind);
    await button.evaluate(b => b.scrollIntoView({block:'end',behavior:'instant'}));
    await button.press('Enter');
    await el('#'+kind+'-view[data-state="'+(retry ? 'retry' : 'ready')+'"]').waitFor();
    assert.match(await el('#'+kind+'-status').innerText(), heading);
    assert(await el('#'+kind+'-status').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight));
    assert(await button.evaluate(b => b.getBoundingClientRect().top >= 0));
    assert.deepEqual(reads.slice(before), ['/api/dao/v1/'+(kind === 'count' ? 'ballot/results' : 'overview')]);
    assert.equal(await button.getAttribute('aria-busy'), null);
    assert.equal(await button.evaluate(b => b.matches(':focus-visible')), true);
    assert.equal((await button.innerText()).startsWith('Retry'), retry);
    await fits();
  };
  const download = async (kind, expected) => {
    const pending = page.waitForEvent('download');
    await el('#'+kind+'-view').getByRole('button',{name:/Download public/}).press('Enter');
    const file = await pending;
    assert.deepEqual(JSON.parse(fs.readFileSync(await file.path(), 'utf8')), expected);
    await file.delete();
  };
  const withheld = async kind => assert.equal(await el('#'+kind+'-view :is(dl,input,button)').count(), 0);

  await page.clock.install({time:new Date(proposal.closesAt)});
  await page.clock.setFixedTime(new Date(Date.parse(proposal.closesAt)-1));
  await page.goto(origin+'/dao.html'+(width === 320 ? '?slow=1' : '')+'#treasury');
  await tellYear(page);
  await visit('treasury');
  // The current fragment does not fire hashchange. It must still return to the title.
  const browse = el('#browse'), current = el('#sections a[aria-current]');
  if (width === 1440) {
    await current.focus();
    await page.setViewportSize({width:1024,height:720});
    await page.waitForFunction(() => document.activeElement.id === 'browse');
    await page.setViewportSize({width,height:960});
    await page.waitForFunction(() => document.activeElement.matches('#sections a[aria-current]'));
  } else await browse.press('Enter');
  assert.equal(await current.getAttribute('href'), '#treasury');
  assert(await el('header a, #treasury .panel > a').evaluateAll(nodes =>
    nodes.every(a => a.offsetHeight >= 44 && a.offsetWidth >= 44)));
  const history = await page.evaluate(() => window.history.length);
  await current.press('Enter');
  assert.equal(await browse.getAttribute('aria-expanded'), 'false');
  assert(await el('main h1').evaluate(h => document.activeElement === h && scrollY === 0));
  assert.equal(await page.evaluate(() => window.history.length), history);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'size');
  for (const [name, screen] of [['Purpose','simulator'],['Follow the decision','milestone']]) {
    await el('.view-row a[href="#'+screen+'"]').press('Enter');
    const picker = page.getByRole('combobox',{name,exact:true});
    assert.equal(await picker.locator('option').count(), 4);
    for (const index of [1,2,3,0]) {
      await picker.selectOption({index});
      assert(await picker.evaluate(select => {
        const value = select.nextElementSibling;
        return value.getAttribute('aria-hidden') === 'true' && value.textContent === select.selectedOptions[0].textContent &&
          value.offsetHeight === select.offsetHeight && value.scrollWidth <= value.clientWidth + 1;
      }));
    }
  }
  await el('#milestone').waitFor();
  assert.equal(await el('#simulator').isVisible(), false);
  await el('.view-row a[href="#treasury"]').press('Enter');
  const models = el('#allocations .allocation-model');
  assert.equal(await models.count(), 2);
  assert.deepEqual(await models.locator('b').allTextContents(),
    ['51% · Treasury','49% · Founder','80% · Project','20% · Team']);
  assert.deepEqual(await models.locator('.split-label span').allTextContents(),
    ['5,950,000.17 DUKT','5,716,666.83 DUKT','9,333,333.6 DUKT','2,333,333.4 DUKT']);
  assert.match(await el('.allocation-change').textContent(), /\+29 percentage points.*3,383,333\.43 DUKT/);
  // The earlier split and the plan are labelled as such, with what is not in force yet.
  assert.deepEqual(await models.locator('.model-status').allTextContents(), ['Replaced','Charter draft']);
  assert.match(await el('.allocation-needs').innerText(), /^Not in force yet: the Charter takes effect on 25 April 2027/);
  // Test Beeps, hypothetical DUKT and real money are three separate things.
  assert.deepEqual(await el('.allocation .units dt').allTextContents(), ['Test Beeps','DUKT','Real money']);
  assert.match(await el('.allocation .units').innerText(), /No cash value[\s\S]*not a balance[\s\S]*held, paid or exchanged/);
  assert.match(await el('#simulator .eyebrow').textContent(), /SIMULATOR · ONE BUDGET YEAR · STAYS ON THIS DEVICE/i);
  const [a,b] = await models.evaluateAll(items => items.map(e => e.getBoundingClientRect()));
  assert(width === 1440 ? a.y === b.y && a.right <= b.left : a.bottom <= b.top && b.top-a.bottom < 24);
  assert.deepEqual(await models.locator('.allocation-rate').allTextContents(),
    ['0% yearly inflation at launch','2% yearly inflation in the pilot']);
  await el('#supply-rules summary').press('Enter');
  assert.deepEqual(await el('#supply-totals dt').allTextContents(), ['Charter at 0%','Pilot at 2%']);
  assert.deepEqual(await el('#supply-totals dd').allTextContents(), ['11,666,667 DUKT','12,380,760.353736 DUKT']);
  assert.match(await el('#supply-rules').innerText(), /5% validator pay is based on bonded stake/);
  await fits();
  await el('#supply-rules summary').press('Enter');
  await el('#amendment summary').press('Enter');
  assert.match(await el('#amendment').innerText(), /at least 30 days apart/);
  assert.deepEqual(await el('#amendment dt').allTextContents(),
    ['Two votes','20% turnout','Two thirds in favour','14-day wait']);
  await fits();
  await visit('assembly');
  await el('.pilot-lead summary').press('Enter');
  assert.match(await el('.pilot-lead details').innerText(), /30 days after closing/);
  assert.deepEqual(reads, []);
  await read('count', {json:count}, /hasn’t closed/);
  await withheld('count');
  await page.clock.setFixedTime(new Date(proposal.closesAt));
  await read('count', {json:count}, /ROUND 2.*5 VOTES/i);
  assert.equal(await el('#count-view time').getAttribute('datetime'), proposal.closesAt);
  assert.deepEqual(await el('.result-totals dd').allTextContents(), ['2','1','2']);
  const before = reads.length;
  const input = page.getByLabel('Check a receipt hash on this device');
  const match = el('#receipt-match');
  await input.fill('  '+receipts[4].toUpperCase()+'  ');
  assert.match(await match.innerText(), /inclusion only/);
  await input.fill('a'.repeat(65));
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  await input.fill('f'.repeat(64));
  assert.match(await match.innerText(), /No match in this round/);
  assert.equal(await input.getAttribute('aria-invalid'), 'false');
  await download('count', count);
  await input.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await input.inputValue(), '');
  assert.equal(await match.textContent(), '');
  assert(await input.evaluate(e => e === document.activeElement));
  assert.equal(reads.length, before);
  await input.fill(receipts[4]);
  await visit('training');
  await visit('assembly');
  assert.equal(await input.count(), 0);
  assert.equal(await page.evaluate(hash => [localStorage,sessionStorage].some(s => JSON.stringify(s).includes(hash)) ||
    location.href.includes(hash),receipts[4]), false);
  assert.equal(reads.length, before);
  for (const [response, heading, retry] of [
    [{status:404}, /No published count/, false], [{status:503}, /couldn’t check/, true],
    [{body:'{'}, /couldn’t verify/, true], [{json:{...count,receipts:receipts.slice(1)}}, /couldn’t verify/, true],
    [{json:{...count,debug:true}}, /couldn’t verify/, true],
    [{json:{...count,proposal:{...proposal,opensAt:'2026-12-01T12:00:00.000Z'}}}, /couldn’t verify/, true],
  ]) {
    await read('count', response, heading, retry);
    await withheld('count');
  }

  const snapshot = {...base, validators:{...base.validators, lastApprovedReport:report}};
  await visit('training');
  await read('round', {json:snapshot}, /Reviewed operator/);
  assert.match(await el('#round-view').innerText(), /3108/);
  assert.equal(await el('#round-view .model-status').innerText(), 'Operator summary · Not your device');
  await el('#round-view summary').press('Enter');
  assert.equal(await el('#round-view code').innerText(), report.round);
  await fits();
  await download('round', report);
  for (const [response, heading, retry] of [
    [{json:base}, /No reviewed round/, false], [{status:429}, /unavailable/, true],
    [{body:'{'}, /couldn’t verify/, true],
    [{json:{...snapshot,executable:true}}, /couldn’t verify/, true],
    [{json:{...snapshot,debug:true}}, /couldn’t verify/, true],
    [{json:{...snapshot,treasury:{...base.treasury,inflationBps:0}}}, /couldn’t verify/, true],
    [{json:{...snapshot,treasury:{...base.treasury,team:'0'}}}, /couldn’t verify/, true],
    [{json:{...snapshot,validators:{...snapshot.validators,transferable:true}}}, /couldn’t verify/, true],
    [{json:{...snapshot,validators:{...snapshot.validators,lastApprovedReport:{...report,live:true}}}}, /couldn’t verify/, true],
  ]) {
    await read('round', response, heading, retry);
    await withheld('round');
  }

  for (const [kind, section, data, heading] of [
    ['count','assembly',count,/Advisory result/i], ['round','training',snapshot,/Reviewed operator/],
  ]) {
    await visit(section);
    // WebKit can reject Response.json() with a DOMException named SyntaxError.
    await page.evaluate(() => {
      const original = Response.prototype.json;
      Response.prototype.json = async function () {
        Response.prototype.json = original;
        throw new DOMException('Malformed document', 'SyntaxError');
      };
    });
    await read(kind, {body:'{'}, /couldn’t verify/, true);
    await withheld(kind);
    // Keep an older read alive even after abort. Neither a newer result nor a new page may inherit it.
    const hold = async () => {
      await page.evaluate(() => {
        const original = window.fetch;
        window.fetch = () => new Promise(resolve => {
          window.fetch = original;
          window.finishOlder = () => resolve(new Response('',{status:503}));
        });
      });
      await el('#load-'+kind).press('Enter');
      await el('#'+kind+'-view[data-state="loading"]').waitFor();
      await withheld(kind);
    };
    await hold();
    await read(kind, {json:data}, heading);
    await page.evaluate(() => window.finishOlder());
    assert.match(await el('#'+kind+'-status').innerText(), heading);
    await hold();
    await page.evaluate(() => window.scrollTo(0,0));
    await page.evaluate(() => window.finishOlder());
    await el('#'+kind+'-view[data-state="retry"]').waitFor();
    assert.equal(await page.evaluate(() => scrollY), 0);
    await hold();
    await visit('treasury');
    await page.evaluate(() => window.finishOlder());
    await visit(section);
    assert.equal(await el('#'+kind+'-view').innerText(), '');
    // Hide the previous success as soon as a new read begins. A timeout is a retryable read.
    await read(kind, {json:data}, heading);
    await page.evaluate(() => {
      const original = window.fetch;
      window.fetch = (_, {signal}) => new Promise((resolve, reject) => {
        window.fetch = original;
        signal.addEventListener('abort', () => reject(signal.reason), {once:true});
      });
    });
    await el('#load-'+kind).press('Enter');
    await withheld(kind);
    await page.clock.fastForward(10001);
    await el('#'+kind+'-view[data-state="retry"]').waitFor();
    await withheld(kind);
    assert.match(await el('#load-'+kind).innerText(), /^Retry/);
  }
  assert.deepEqual(errors, []);
  console.log(width+'px passed. Public reads, timing, downloads, local matching, navigation and allocation comparison.');
  await page.close();
}

(async () => {
  delete process.env.DAO_POOL_REPORT_FILE;
  delete process.env.DAO_POOL_REPORT_SHA256;
  const {pilotOverview} = await import('../server/pilot-overview.js');
  const {PILOT_WORLD} = await import('../public/pilot-data.js');
  const report = {
    schema:'pip-pool-summary/v1', status:'verified', mode:'complementary', round:receipts[0],
    generation:132, world:PILOT_WORLD, operators:4, artifact:receipts[1],
    evaluation:{baseLoss:4, candidateLoss:3, tokens:324}, beeps:{earned:3108, transferable:false},
    grant:{previewOnly:true}, live:false,
  };
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  });
  try {
    for (const width of [390,1440,320]) await check(browser, width, pilotOverview(), report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
