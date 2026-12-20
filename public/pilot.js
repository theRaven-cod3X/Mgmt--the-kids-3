// Public, local exercises. Network reads are explicit and use no account credentials.
import { el } from './elements.js';
import { API_URL } from './config.js';
import { formatDukat as dkt } from './economy.js';
import { PILOT, pilotSnapshot, pilotLedger } from './treasury-pilot.js';
import { DAY, EXAMPLE, budget, isReport, isCount, workPreview, WORKER_CAP, REVIEW_CAP } from './pilot-data.js';
import { worldLab } from './world-lab.js';

/** @param {string} id */
function node(id) {
  const part = document.getElementById(id);
  if (!part) throw Error('Missing DAO panel');
  return part;
}
/** @param {string} text */
const p = text => el('p',{text});
/** @param {string} title @param {string} tag */
const card = (title,tag) => el('article',{class:'panel lab'},[el('div',{class:'eyebrow',text:tag}),el('h2',{text:title})]);
/** @param {string} text @param {HTMLElement} input */
const field = (text,input) => el('label',{class:'entry'},[text,input]);
/** @param {string} value */
const money = value => /** @type {HTMLInputElement} */ (el('input',{type:'text',inputmode:'decimal',maxlength:15,value,autocomplete:'off'}));
/** @param {number} at */
const date = at => new Date(at).toISOString().slice(0,10);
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
  const panel=card('When does the team unlock?','Daily vesting · Example dates');
  const start=calendar(EXAMPLE), timeline=range(365,1096), out=el('div',{role:'status'});
  function refresh() {
    const genesis=start.valueAsNumber;
    if (!start.validity.valid || !Number.isFinite(genesis)) { out.textContent='Select a genesis date.';return; }
    const s = pilotSnapshot(genesis,genesis+timeline.valueAsNumber*DAY);
    timeline.max=String(s.totalDays);
    const day = date(genesis+s.elapsedDays*DAY);
    timeline.setAttribute('aria-valuetext',day);
    out.replaceChildren(el('strong',{text:day+' · day '+s.elapsedDays+' of '+s.totalDays}),
      facts([['Released',dkt(s.vested)],['Locked',dkt(s.locked)],['Fully vested',date(s.end)]]));
  }
  panel.append(field('Example genesis',start),field('Move through the three years',timeline),out,
    p('An Assembly-approved roster can include the author. The team pool cannot be staked. Its clock starts at actual genesis, even after a delay.'));
  panel.addEventListener('input',refresh);
  refresh();
  return panel;
}

function simulate() {
  const panel=card('Can the treasury afford it?','Spending simulator · One budget year');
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
  panel.append(field('Purpose',kind),field('Start of vote',at),
    field('Requested DKT',amount),field('Already committed this year in DKT',used),out,
    el('small',{text:'Based on the proposed opening treasury and a fresh field budget. Every milestone needs a separate vote, public delivery and independent review.'}));
  panel.addEventListener('input',refresh);
  refresh();
  return panel;
}

function grants() {
  const panel=card('A music lesson for everyone','Milestone history · Example only');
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
  panel.append(p('After handover, the author proposes a 1,200 DKT lesson. A separate reviewer checks the public lesson before the final half can be released.'),
    field('Follow the decision',progress),out,
    el('small',{text:'This example reserves the full award. A refused instalment stays in the treasury and counts against this year’s limit.'}),
    press('Download sample report',()=>save('pip-grant-example',report())));
  progress.onchange=report;
  report();
  return panel;
}

function treasury() {
  const s=pilotSnapshot(EXAMPLE,EXAMPLE);
  const fields=card('The yearly envelope','Proposed limits · 27 equal fields');
  fields.append(facts([['Yearly ceiling · 20%',dkt(s.annualLimit)],['All field grants · 5%',dkt(s.grantPool)],['One field',dkt(s.perField)],
    ['Largest field grant',dkt(s.perGrant)]]),p('Field grants count toward the yearly ceiling. Unallocated fractions stay in the treasury.'),
    el('details',{},[el('summary',{text:'Supply and staking'}),p('The model starts at 2% annual inflation with a 5% maximum. The three-year projection at 2% is '+dkt(s.supplyAfterThreeYears)+'. Neither balances nor computing power buy votes.')]),
    el('a',{href:'#constitution',text:'Review the amendment process →'}));
  node('treasury-work').append(el('div',{class:'lab-grid'},[fields,schedule(),simulate(),grants()]));
}

function work() {
  const pilot=card('Four nodes, six people','Private training pool');
  pilot.append(p('Two trainers work from the same starting model. Two coordinators replay the results. An external controller completes the three-person committee. An independent auditor checks the record.'),
    el('ol',{},[
      'Operators review licences separately. The signed plan fixes the tasks, dataset and expiry.',
      'Each trainer submits the exact assigned update.',
      'All three committee members must approve the same candidate.',
      'An auditor checks the evidence before human release review.',
    ].map(text=>el('li',{text}))),
    el('details',{},[el('summary',{text:'What is the AI learning?'}),p('One experiment learns the next cells of generated worlds. A separate language exercise learns public answers and follow-up questions. Game resolution uses the exact Life rules, even if training stops.')]),
    el('details',{},[el('summary',{text:'Who secures the chain?'}),p('The chain design requires a licence, a personal bond of 1,000 DKT and an eligible adult member outside the Senate. Stake secures consensus. Work earns no extra vote. A training receipt cannot prove physical GPU use.')]));
  const panel=card('Estimate a contribution','Test Beeps · No cash value');
  const batches=range(1,Math.min(Math.floor(WORKER_CAP/2664),Math.floor(REVIEW_CAP/444)));
  const amount=money('100'), out=el('div',{role:'status'});
  function change() {
    const sample=workPreview(batches.valueAsNumber,amount.value);
    if (!sample) { out.textContent='Enter a nonnegative amount inside the Computing field budget.';return; }
    const {points,total,reviewPoints,estimate,over}=sample;
    out.replaceChildren(facts([['Approved batches',batches.value],['Per trainer',points+' Beeps'],['Per reviewer',reviewPoints+' Beeps'],['Total awarded',total+' Beeps']]),
      el('output',{text:over?'This estimate exceeds the grant limit.':dkt(estimate)+' per trainer if every point is pledged and the Assembly approves.'}));
  }
  panel.append(field('Hypothetical batches in one month',batches),field('Example monthly grant budget in DKT',amount),out,
    el('small',{text:'The fixed lesson supports just two distinct runs. Higher counts illustrate possible future work. No automatic exchange. The monthly cap is 1,000,000 Beeps, including 857,142 for workers and 142,858 for review. Unused points stay unissued.'}),
    el('a',{href:'#treasury',text:'Try the treasury simulator →'}));
  panel.addEventListener('input',change);
  change();
  node('validator-work').append(el('div',{class:'lab-grid'},[pilot,panel]));
}

async function loadCount() {
  const out=node('count-view');
  out.textContent='Checking for a completed pilot…';
  try {
    const result = await read('ballot/results');
    if (!isCount(result)) throw Error();
    const {proposal,totals,receipts}=result;
    const fieldText=money('');
    fieldText.maxLength=64;
    fieldText.inputMode='text';
    fieldText.spellcheck=false;
    const status=el('p',{role:'status'});
    fieldText.oninput=()=>{
      const hash=fieldText.value.trim().toLowerCase();
      status.textContent=!hash?'':!/^[a-f0-9]{64}$/.test(hash)?'Enter a 64-character receipt hash.':
        receipts.includes(hash)?'Your receipt is in this round.':'No match in this round. Check the proposal and round.';
    };
    out.replaceChildren(el('h3',{text:proposal.title+' · round '+proposal.round}),
      facts([['Yes',String(totals.yes)],['No',String(totals.no)],['Abstain',String(totals.abstain)]]),
      field('Check a receipt hash on this device',fieldText),status,
      press('Download public count',()=>save('pip-advisory-count',result)));
  } catch { out.textContent='No published count is available here. A round must close with five or more ballots.'; }
}

/** @param {string} path @returns {Promise<unknown>} */
async function read(path) {
  const response=await fetch(API_URL + '/dao/v1/'+path,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error();
  return response.json();
}
async function loadRound() {
  const out=node('round-view');
  out.textContent='Checking the operator report…';
  try {
    const response=/** @type {{version?:number,validators?:{lastApprovedReport?:unknown}}} */(await read('overview'));
    const r=response?.validators?.lastApprovedReport;
    if (response.version!==1 || !isReport(r)) { out.textContent='No reviewed round has been published.';return; }
    out.replaceChildren(facts([['Nodes',String(r.operators)],['World generation',String(r.generation)],['Training',r.mode],
      ['Evaluation tokens',String(r.evaluation.tokens)],['Loss before',r.evaluation.baseLoss.toFixed(4)],
      ['Loss after',r.evaluation.candidateLoss.toFixed(4)],['Test Beeps',String(r.beeps.earned)]]),
      press('Download public report',()=>save('pip-reviewed-round',r)));
  } catch { out.textContent='The report is offline. The local exercises still work.'; }
}

export function setupPilot() {
  treasury();
  work();
  worldLab();
  node('load-count').onclick=loadCount;
  node('load-round').onclick=loadRound;
}
