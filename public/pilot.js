// Public, local exercises. Network reads are explicit and use no account credentials.
import { el } from './elements.js';
import { API_URL } from './config.js';
import { RULES } from './governance.js';
import { MONEY, supplyAfter, formatDukat as dkt } from './economy.js';
import { PILOT, pilotSnapshot, pilotLedger } from './treasury-pilot.js';
import { DAY, EXAMPLE, budget, isCount, isReport, workPreview, WORKER_CAP, REVIEW_CAP, countEvidence, reportEvidence, treasuryComparison } from './pilot-data.js';
import { worldLab } from './world-lab.js';

/** @param {string} id */
function node(id) {
  const part = document.getElementById(id);
  if (!part) throw Error('Missing DAO panel');
  return part;
}
/** @param {string} text */
const p = text => el('p',{text});
/** @param {string} title @param {string} tag @param {string} screen The screen of its room that shows it */
const card = (title,tag,screen) => el('article',{class:'panel lab',id:screen,'data-view':screen},[el('div',{class:'eyebrow',text:tag}),el('h2',{text:title})]);
/** @param {string} text @param {HTMLElement} input */
const field = (text,input) => el('label',{class:'entry'},[text,input]);
// Native pickers clip long values on narrow screens. Let the visible value wrap
// while the select handles opening, selection, focus and the accessible name.
/** @param {string} text @param {HTMLSelectElement} select */
function choice(text,select) {
  const value=el('span',{'aria-hidden':'true'});
  const reflect=()=>{ value.textContent=select.selectedOptions[0].textContent; };
  select.addEventListener('input',reflect);
  select.addEventListener('change',reflect);
  reflect();
  return field(text,el('span',{class:'choice'},[select,value]));
}
/** @param {string} value */
const money = value => /** @type {HTMLInputElement} */ (el('input',{type:'text',inputmode:'decimal',maxlength:15,value,autocomplete:'off'}));
/** @param {number} at */
const date = at => new Date(at).toISOString().slice(0,10);
/** @param {number} at */
const longDay = at => new Intl.DateTimeFormat('en-GB', {dateStyle:'long', timeZone:'UTC'}).format(at);
/** @param {number} at */
const calendar = at => /** @type {HTMLInputElement} */ (el('input',{type:'date',min:date(EXAMPLE),max:'2100-12-31',value:date(at)}));
/** @param {number} value @param {number} max */
const range = (value,max) => /** @type {HTMLInputElement} */ (el('input',{type:'range',min:0,max,value}));
/** @param {string[][]} pairs */
const facts = pairs => el('dl',{class:'figures'},pairs.map(([label,value]) => el('div',{},[el('dt',{text:label}),el('dd',{text:value})])));
/** @param {string} text @param {()=>void} action */
const press = (text,action) => el('button',{class:'outline',type:'button',text,onclick:action});
/** @param {string} name @param {unknown} data */
function save(name,data) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,(_,v)=>typeof v === 'bigint' ? String(v) : v,2)+'\n'],{type:'application/json'}));
  const link=el('a',{href:url,download:name+'.json'});
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function schedule() {
  const panel=card('When does the team unlock?','Daily vesting · Example dates','team');
  const start=calendar(EXAMPLE), timeline=range(365,1096), out=el('div',{role:'status'});
  function refresh() {
    const genesis=start.valueAsNumber;
    if (!start.validity.valid || !Number.isFinite(genesis)) { out.textContent='Select a genesis date.';return; }
    const s = pilotSnapshot(genesis,genesis+timeline.valueAsNumber*DAY);
    timeline.max=String(s.totalDays);
    const day = longDay(genesis+s.elapsedDays*DAY);
    timeline.setAttribute('aria-valuetext',day);
    out.replaceChildren(el('strong',{text:day+' · day '+s.elapsedDays+' of '+s.totalDays.toLocaleString('en-GB')}),
      facts([['Released',dkt(s.vested)],['Locked',dkt(s.locked)],['Fully vested',longDay(s.end)]]));
  }
  panel.append(field('Example genesis',start),field('Move through the three years',timeline),out,
    p('An Assembly-approved roster can include the author. The team pool cannot be staked. Its clock starts at actual genesis, even after a delay.'));
  panel.addEventListener('input',refresh);
  refresh();
  return panel;
}

function simulate() {
  const panel=card('Can the treasury afford it?','Simulator · One budget year · Stays on this device','simulator');
  const kind=/** @type {HTMLSelectElement} */(el('select',{}, [
    el('option',{value:'member',text:'Field grant · adult member'}),el('option',{value:'author',text:'Author milestone'}),
    el('option',{value:'senator',text:'Field grant · sitting senator'}),el('option',{value:'project',text:'General project expense'}),
  ]));
  const at=calendar(EXAMPLE), amount=money('1200'), used=money('0');
  const out=el('div',{role:'status'}), limits=pilotSnapshot(EXAMPLE,EXAMPLE);
  /** @type {Record<string,string>} */
  const errors = {
    handover:'The author may receive milestone grants only after the handover on 25 April 2030.',
    senator:'Serving senators cannot receive a field grant.',
    'adult-wallet':'An adult member with a wallet is required.',
    amount:'One grant can use at most a quarter of its field’s budget.',
    ceiling:'This would exceed the annual spending ceiling.',
  };
  function refresh() {
    const proposal = budget(amount.value,used.value,at.valueAsNumber,
      /** @type {'member'|'author'|'senator'|'project'} */(kind.value));
    if (!proposal) { out.textContent='Check the date, amount and prior commitments. Use up to six decimal places and stay within the available treasury.';return; }
    const {balance,kind:route,reason,remaining,proposed,field:grant,parts}=proposal;
    out.replaceChildren(facts([['Uncommitted balance',dkt(balance)],['Annual headroom',dkt(remaining)],
      ...(grant?[['Limit per grant',dkt(limits.perGrant)]]:[])]));
    if(reason!=='eligible') { out.append(el('output',{text:errors[reason]}));return; }
    out.append(el('output',{text:route==='ordinary'?'Requires an ordinary Assembly vote and at least seven days of waiting.':
      'Requires two Charter votes at least 30 days apart and a 14-day wait.'}),
      facts([['Balance if adopted',dkt(proposed)],...(grant?[['At execution',dkt(parts.first)],['After delivery',dkt(parts.second)]]:[])]));
  }
  panel.append(choice('Purpose',kind),field('Start of vote',at),
    field('Requested DUKT',amount),field('Already committed this year in DUKT',used),out,
    el('small',{text:'Based on the proposed opening treasury and a fresh field budget. Every milestone needs a separate vote, public delivery and independent review.'}));
  panel.addEventListener('input',refresh);
  refresh();
  return panel;
}

function grants() {
  const panel=card('A music lesson for everyone','Milestone history · Example only','milestone');
  const progress=/** @type {HTMLSelectElement} */ (el('select',{},[
    el('option',{value:0,text:'Motion proposed'}),el('option',{value:1,text:'Approved, waited and confirmed'}),
    el('option',{value:2,text:'Lesson published and reviewed'}),el('option',{value:3,text:'Delivery refused by jury'}),
  ]));
  const at=PILOT.handover+14*DAY;
  /** @param {number} time */
  const confirmations=time=>[1,2,4].map(seat=>({seat,at:time,decision:1,roster:1}));
  /** @type {import('./treasury-pilot.js').Decision} */
  const grant={id:1,type:'programme',vote:{members:200,at,votes:{yes:30,no:10}},queuedAt:at,at:at+7*DAY,
    confirmations:confirmations(at+7*DAY),seat:'music',
    grants:[{member:0,role:'author',work:'lesson',open:true,reviewer:3,reviewedAt:PILOT.handover,amount:1_200_000_000n}]};
  const out=el('div',{role:'status'});
  function report() {
    const index=Number(progress.value);
    /** @type {(import('./treasury-pilot.js').Decision|import('./treasury-pilot.js').Completion)[]} */
    const events=index?[grant]:[];
    if(index>1) events.push({type:'completion',at:at+20*DAY,programme:1,member:0,published:index===2,struck:index===3,
      reviewer:3,confirmations:confirmations(at+20*DAY).map(c=>({...c,deliveryFor:0}))});
    const {committed,paid,reserved,remaining}=pilotLedger(PILOT.project,events);
    const free=PILOT.project-paid-reserved;
    out.replaceChildren(facts([['Committed this year',dkt(committed)],['Distributed',dkt(paid)],['Awaiting delivery',dkt(reserved)],
      ['Unreserved treasury',dkt(free)],['Annual room',dkt(remaining)]]));
    return {version:1,exampleOnly:true,unit:'udukat',events,committed,paid,reserved,free,remaining};
  }
  panel.append(p('After handover, the author proposes a 1,200 DUKT lesson. A separate reviewer checks the public lesson before the final half can be released.'),
    choice('Follow the decision',progress),out,
    el('small',{text:'This example reserves the full award. A refused instalment stays in the treasury and counts against this year’s limit.'}),
    press('Download sample report',()=>save('pip-grant-example',report())));
  progress.onchange=report;
  report();
  return panel;
}

// Compare two allocations of one supply with the shared helper. Amounts stay in whole udukat until display.
/** @param {bigint} pilotTotal */
function showAllocations(pilotTotal) {
  const { supply, draftTreasury, draftFounder, pilotProject, pilotTeam, projectDelta } = treasuryComparison();
  if (supply !== PILOT.supply || draftTreasury + draftFounder !== supply || pilotProject + pilotTeam !== supply) {
    node('allocations').textContent = 'The two allocations could not be compared.';
    return;
  }
  /** @param {bigint} portion */
  const percent = portion => Number(portion * 10000n / supply) / 100;
  const rate = new Intl.NumberFormat('en', {style:'percent', maximumFractionDigits:2});
  const founding = rate.format(MONEY.inflation);
  const example = rate.format(PILOT.inflationBps / 10_000);
  /** @param {string} title @param {string} status @param {string} first @param {bigint} amount @param {string} second
   * @param {bigint} rest @param {string} inflation */
  function split(title, status, first, amount, second, rest, inflation) {
    const bar = el('div', {class:'ratio', 'aria-hidden':'true'});
    bar.style.setProperty('--share', percent(amount) + '%');
    return el('div', {class:'allocation-model'}, [
      el('h3', {}, [title, ' ', el('span', {class:'model-status', text:status})]), bar,
      el('div', {class:'split-label tw:flex tw:flex-wrap tw:justify-between'}, [
        el('div', {}, [el('b', {text:percent(amount)+'% · '+first}), el('span', {text:dkt(amount)})]),
        el('div', {}, [el('b', {text:percent(rest)+'% · '+second}), el('span', {text:dkt(rest)})]),
      ]),
      el('div', {class:'allocation-rate', text:inflation}),
    ]);
  }
  node('allocations').replaceChildren(
    split('Earlier split', 'Replaced', 'Treasury', draftTreasury, 'Founder', draftFounder, founding+' yearly inflation at launch'),
    split('The plan from 25 April 2027', 'Charter draft', 'Project', pilotProject, 'Team', pilotTeam, example+' yearly inflation in the pilot'),
    el('p', {class:'allocation-change tw:flex tw:flex-wrap'}, [
      el('strong', {text:'+' + percent(projectDelta) + ' percentage points'}),
      el('span', {text:dkt(projectDelta) + ' more for the project'}),
    ]),
    el('p', {class:'allocation-needs'}, [el('b', {text:'Not in force yet: '}),
      'the Charter takes effect on 25 April 2027, and there is no coin on any chain. The total supply is the same in both.']));
  node('supply-totals').replaceChildren(
    el('div', {}, [el('dt', {text:'Charter at '+founding}), el('dd', {text:dkt(supplyAfter(supply,3))})]),
    el('div', {}, [el('dt', {text:'Pilot at '+example}), el('dd', {text:dkt(pilotTotal)})]));
}

function treasury() {
  const s=pilotSnapshot(EXAMPLE,EXAMPLE);
  showAllocations(s.supplyAfterThreeYears);
  const fields=card('The yearly envelope','Proposed limits · 27 equal fields','limits');
  fields.append(facts([['Yearly ceiling · 20%',dkt(s.annualLimit)],['All field grants · 5%',dkt(s.grantPool)],['One field',dkt(s.perField)],
    ['Largest field grant',dkt(s.perGrant)]]),p('Field grants count toward the yearly ceiling. Unallocated fractions stay in the treasury.'),
    el('a',{href:'#change',text:'Review the amendment process →'}));
  node('treasury-work').append(el('div',{class:'lab-grid'},[fields,schedule(),simulate(),grants()]));
}

function work() {
  const pilot=card('Four nodes, six people','Private training pool','training');
  pilot.append(p('Two trainers work from the same starting model. Two coordinators replay the results. An external controller completes the three-person committee. An independent auditor checks the record.'),
    el('ol',{},[
      'Operators review licences separately. The signed plan fixes the tasks, dataset and expiry.',
      'Each trainer submits the exact assigned update.',
      'All three committee members must approve the same candidate.',
      'An auditor checks the evidence before human release review.',
    ].map(text=>el('li',{text}))),
    el('details',{},[el('summary',{text:'What is the AI learning?'}),p('One experiment learns the next cells of generated worlds. A separate language exercise learns public answers and follow-up questions. Game resolution uses the exact Life rules, even if training stops.')]),
    el('details',{},[el('summary',{text:'Who secures the chain?'}),p('The chain design requires a licence, a personal bond of 1,000 DUKT and an eligible adult member outside the Senate. Stake secures consensus. Work earns no extra vote. A training receipt cannot prove physical GPU use.')]));
  const panel=card('Estimate a contribution','Simulator · Test Beeps · No cash value','contribution');
  const batches=range(1,Math.min(Math.floor(WORKER_CAP/2664),Math.floor(REVIEW_CAP/444)));
  const amount=money('100'), out=el('div',{role:'status'});
  function change() {
    const sample=workPreview(batches.valueAsNumber,amount.value);
    if (!sample) { out.textContent='Enter a nonnegative amount inside the Computing field budget.';return; }
    const {points,total,reviewPoints,estimate,over}=sample;
    out.replaceChildren(facts([['Approved batches',batches.value],['Per trainer',points.toLocaleString('en-GB')+' Beeps'],['Per reviewer',reviewPoints.toLocaleString('en-GB')+' Beeps'],['Total awarded',total.toLocaleString('en-GB')+' Beeps']]),
      el('output',{text:over?'This estimate exceeds the grant limit.':dkt(estimate)+' per trainer if every point is pledged and the Assembly approves.'}));
  }
  panel.append(field('Hypothetical batches in one month',batches),field('Example monthly grant budget in DUKT',amount),out,
    el('small',{text:'The fixed lesson supports just two distinct runs. Higher counts illustrate possible future work. No automatic exchange. The monthly cap is 1,000,000 Beeps, including 857,142 for workers and 142,858 for review. Unused points stay unissued.'}),
    el('a',{href:'#simulator',text:'Try the treasury simulator →'}));
  panel.addEventListener('input',change);
  change();
  node('validator-work').append(el('div',{class:'lab-grid'},[pilot,panel]));
}

/** @param {string} title @param {string} detail @param {boolean} [retry] */
function notice(title, detail, retry = false) {
  return { heading:el('h3', {text:title}), retry, content:[p(detail)] };
}

/** @param {unknown} result */
function showCount(result) {
  const evidence = countEvidence(result, {}, Date.now());
  if (evidence === 'invalid' || !isCount(result) ||
      Date.parse(result.proposal.closesAt) - Date.parse(result.proposal.opensAt) !== RULES.votingPeriodDays * DAY) {
    return notice('We couldn’t verify this count.', 'The published data is incomplete or inconsistent. Check again later.', true);
  }
  const { proposal, totals, receipts } = result;
  const closes = Date.parse(proposal.closesAt);
  if (evidence === 'early') {
    return notice('This round hasn’t closed yet.', 'Check after closing to see whether a public count is available.');
  }
  const time = new Intl.DateTimeFormat('en-GB', {dateStyle:'medium', timeStyle:closes % 60000 ? 'medium' : 'short', timeZone:'UTC'});
  const input = /** @type {HTMLInputElement} */ (el('input', {id:'receipt-hash', type:'text', dir:'ltr', inputmode:'text', autocomplete:'off',
    spellcheck:'false', autocapitalize:'none', autocorrect:'off', 'aria-describedby':'receipt-help receipt-match'}));
  const match = el('p', {role:'status', id:'receipt-match'});
  // Only the hash belongs here. It never becomes a request, a link or part of the download.
  function check() {
    const hash = input.value.trim().toLowerCase();
    const valid = /^[0-9a-f]{64}$/.test(hash);
    input.setAttribute('aria-invalid', String(!!hash && !valid));
    const message = !hash ? '' : !valid ? 'Enter all 64 characters of the hash using 0–9 and A–F.' :
      countEvidence(result, {receipt:hash}, Date.now()) === 'included' ? 'Your receipt is in this round. This confirms inclusion only.' :
      'No match in this round. Check the proposal and round on your saved receipt. Keep it private.';
    // Keep a live region quiet while the reader is still entering the same kind of input.
    if (match.textContent !== message) match.textContent = message;
  }
  input.addEventListener('input', check);
  const clear = press('Clear', () => { input.value = ''; check(); input.focus(); });
  clear.setAttribute('aria-label', 'Clear receipt hash');
  return {
    heading:el('p', {class:'eyebrow', text:'Advisory result · Round ' + proposal.round + ' · ' + receipts.length + ' votes'}), retry:false,
    content:[
      el('h3', {dir:'auto', text:proposal.title}),
      el('p', {dir:'auto', text:proposal.summary}),
      el('p', {class:'result-meta tw:flex tw:flex-wrap'}, [
        el('span', {}, ['Proposal ', el('bdi', {dir:'ltr', text:proposal.id})]),
        el('span', {}, ['Closed ', el('time', {datetime:proposal.closesAt, text:time.format(closes)+'\u00a0UTC'})]),
      ]),
      el('dl', {class:'result-totals tw:grid tw:gap-2'}, (/** @type {const} */ (['yes','no','abstain'])).map(key =>
        el('div', {}, [el('dt', {text:key[0].toUpperCase()+key.slice(1)}),
          el('dd', {text:String(totals[key])})]))),
      el('label', {for:'receipt-hash', text:'Check a receipt hash on this device'}),
      el('p', {id:'receipt-help', text:'Paste only the 64-character hash. Keep your private receipt file to yourself.'}),
      el('div', {class:'hash-entry tw:flex tw:items-center'}, [input, clear]), match,
      press('Download public count', () => save('pip-advisory-count', result)),
    ],
  };
}

/** @param {unknown} value @returns {value is Record<string,unknown>} */
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);

/** Only display a reviewed summary in the context of this offline proposal.
 * @param {unknown} overview */
function showRound(overview) {
  const invalid = () => notice('We couldn’t verify this report.',
    'The response doesn’t match the training proposal. You can still use the local exercises.', true);
  const evidence = reportEvidence(overview);
  if (evidence === 'invalid' || !object(overview) || !object(overview.validators)) return invalid();
  if (evidence === 'absent') return notice('No reviewed round is available.', 'You can try the local training example at any time.');
  const report = overview.validators.lastApprovedReport;
  if (!isReport(report)) return invalid();
  return {
    heading:el('h3', {}, ['Reviewed operator snapshot ', el('span', {class:'model-status', text:'Operator summary · Not your device'})]), retry:false,
    content:[
      p('This snapshot covers one completed round. It cannot confirm live capacity, a model release or a payment.'),
      el('details', {}, [el('summary', {text:'Training round ID'}), el('code', {dir:'ltr', text:report.round})]),
      facts([['Nodes',String(report.operators)],['World generation',String(report.generation)],['Training',report.mode],
        ['Evaluation tokens',String(report.evaluation.tokens)],['Loss before',report.evaluation.baseLoss.toFixed(4)],
        ['Loss after',report.evaluation.candidateLoss.toFixed(4)],['Test Beeps',String(report.beeps.earned)]]),
      press('Download public report', () => save('pip-reviewed-round',report)),
    ],
  };
}

/** Each explicit read belongs to the current section. Replacing a read also clears an older success.
 * @param {'count'|'round'} kind */
function setupRead(kind) {
  const count = kind === 'count';
  const button = node('load-'+kind), out = node(kind+'-view'), status = node(kind+'-status');
  const detail = node(kind+'-detail');
  const section = node(count ? 'assembly' : 'validators');
  const label = button.textContent;
  /** @type {AbortController | null} */
  let active = null;
  function reset() {
    active?.abort();
    active = null;
    button.textContent = label;
    button.removeAttribute('aria-busy');
    detail.replaceChildren();
    out.removeAttribute('data-state');
    status.textContent = '';
  }
  /** @param {{heading:HTMLElement, retry:boolean, content:HTMLElement[]}} view */
  function display(view) {
    out.dataset.state = view.retry ? 'retry' : 'ready';
    status.replaceChildren(view.heading);
    detail.replaceChildren(...view.content);
    button.textContent = view.retry ? (count ? 'Retry public check' : 'Retry report check') : label;
  }
  const unavailable = () => count
    ? notice('We couldn’t check the public count.', 'Retrying checks the result only. It won’t submit a vote.', true)
    : notice('The report is unavailable.', 'You can retry the check or keep using the local exercises.', true);
  button.hidden = false;
  button.onclick = async () => {
    reset();
    if (section.hidden) return;
    const current = active = new AbortController();
    const timer = setTimeout(() => current.abort(), 10000);
    button.setAttribute('aria-busy','true');
    out.dataset.state = 'loading';
    status.textContent = count ? 'Checking closed results…' : 'Checking for a reviewed report…';
    // Leave room for the reply on activation. Never move a reader when a late reply arrives.
    if (out.getBoundingClientRect().top > innerHeight * .6) button.scrollIntoView({block:'start', behavior:'instant'});
    try {
      const path = count ? 'ballot/results' : 'overview';
      const response = await fetch(API_URL + '/dao/v1/' + path, {cache:'no-store', credentials:'omit',
        redirect:'error', referrerPolicy:'no-referrer', signal:current.signal});
      if (active !== current || section.hidden) return;
      if (count && response.status === 404) {
        display(notice('No published count is available.', 'To check your own vote, open your wallet while you still have access to your receipt.'));
      } else if (!response.ok) display(unavailable());
      else {
        const value = await response.json();
        if (active === current && !section.hidden) display(count ? showCount(value) : showRound(value));
      }
    } catch (error) {
      if (active !== current || section.hidden) return;
      // WebKit can report invalid JSON as a DOMException with the same name.
      const malformed = error instanceof SyntaxError || (error instanceof DOMException && error.name === 'SyntaxError');
      display(malformed ? (count ? showCount(null) : showRound(null)) : unavailable());
    } finally {
      clearTimeout(timer);
      if (active === current) {
        active = null;
        button.removeAttribute('aria-busy');
      }
    }
  };
  window.addEventListener('hashchange', () => { if (section.hidden) reset(); });
  window.addEventListener('pagehide', reset);
}

export function setupPilot() {
  treasury();
  work();
  worldLab();
  setupRead('count');
  setupRead('round');
}
