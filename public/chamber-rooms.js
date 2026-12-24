// Election and motion views are projections of the server clock. Hashes only choose rooms.
import { SEATS, RULES } from './governance.js';
import { t } from './speak.js';
import { seatMap } from './chamber-map.js';
import { el, icon, button, go, panel, title, hint, date, field, choices, active, pill } from './chamber-ui.js';
/** @typedef {import('./chamber-types.js').Desk} Desk */
/** @typedef {import('./chamber-ui.js').Ask} Ask */
/** @typedef {import('./chamber-types.js').Contest} Contest */

const sealed = 'Ballots are sealed until the round closes.';
const publicNotice = 'Votes and Senate positions on motions are public under your DAO alias.';
const senateRule = 'The Assembly elects one representative per field every three years.';
/** @param {Desk} data @param {boolean} [chair] @param {Contest} [seat] */
export function calendar(data, chair = false, seat) {
  const { senate, chair: office } = data.elections;
  const round = seat?.byElection || senate;
  /** @type {[string,number][]} */
  const dates = chair ? [['Nominations',office.opens],['Community shortlist',office.ballotAt],['Senate vote',office.senateAt],['Handover',office.end]]
    : [['Nominations',round.opens],['Assembly vote',round.ballotAt],['Runoff',round.runoffAt],['Closed',round.closes]];
  if (!chair && !seat?.byElection) dates.push(['Handover',senate.end]);
  return panel(title('Election calendar','clock'),el('ol','timeline', ...dates.map(([label,at],i) =>
    el('li',at > data.at ? '' : dates[i+1]?.[1] > data.at ? 'now' : 'past', t(label),el('time','',date(at))))));
}
/** @param {Desk} data @param {Ask} ask @param {string} [seat] */
function candidates(data, ask, seat) {
  const { senate, chair, mySeat, myCandidacy } = data.elections;
  const race = seat ? senate.seats[seat] : chair;
  const {phase, term} = seat ? (race.byElection ?? senate) : chair;
  const label = seat ? field(seat) : 'Imperátor';
  const canAct = active(data) && !race.pendingLot;
  const eligible = canAct && data.me?.member?.canVote;
  const final = phase === 'runoff' || phase === 'senate';
  const voted = final ? race.finalVoted : race.voted;
  const voteNow = (phase === 'ballot' || final) && !race.pendingLot && !race.winner;
  const list = panel(el('div','between',title(final ? 'Finalists' : 'Candidates'),pill(label)));
  const stand = seat ? 'Stand for this seat' : 'Stand for office';
  if (canAct && phase === 'nominations' && !race.candidates.some(c=>c.mine) &&
      !(seat && (myCandidacy || (!senate.term && data.me?.author)))) {
    list.append(button(t(stand),()=>ask(stand,label,seat ? {type:'stand',seat,term} : {type:'stand-chair',term}),'primary'));
  }
  if (race.pendingLot) list.append(pill('Public draw needed','gold'));
  if (race.winner) list.append(el('strong','mint',t('Result')+' · '+race.winner));
  if (voteNow) list.append(hint(sealed));
  if (voteNow && voted) list.append(pill('Already voted','green'));
  const visible = race.candidates.filter(c => final && !race.winner ? c.finalist : phase !== 'ballot' || c.qualified);
  if (!visible.length) list.append(hint('No candidates yet.'));
  const approval = seat && phase === 'ballot' && eligible && !voted && visible.length > 0;
  if (approval) list.append(hint('Approve any number of candidates. A blank ballot counts as participation.'));
  /** @type {Map<string,string>} */
  const selected = new Map();
  for (const c of visible) {
    const name = el('bdi','',c.handle);
    const line = el('div','candidate between',name);
    line.setAttribute('role','group');
    line.setAttribute('aria-label',c.handle);
    if (c.mine) line.append(pill('You'));
    if (seat && phase === 'nominations') {
      line.append(el('span','small',t('Endorsements')+' '+c.endorsements+' / '+RULES.endorsementsToStand));
      if (c.endorsed) line.append(pill('Recorded','green'));
      else if (!c.mine && eligible) line.append(button(t('Endorse'),()=>ask('Endorse',label+' · '+c.handle,{type:'endorse',term,seat,ref:c.ref})));
    }
    if (c.votes !== null) line.append(el('span','small',t(seat ? 'Assembly vote':'Community shortlist')+' · '+c.votes));
    if (c.finalVotes !== null) line.append(el('span','small',t(seat ? 'Runoff':'Senate vote')+' · '+c.finalVotes));
    if (approval) {
      const check = el('input','');
      check.type = 'checkbox';
      check.onchange = () => { if (check.checked) selected.set(c.ref,c.handle); else selected.delete(c.ref); };
      line.prepend(el('label','row',check,name));
    } else if (voteNow && eligible && !voted && (phase !== 'senate' || mySeat)) {
      const action = seat ? {type:'runoff',seat,ref:c.ref,term} :
        {type:final ? 'elect-chair' : 'shortlist',ref:c.ref,term};
      line.append(button(t('Cast ballot'),()=>ask('Cast ballot',label+' · '+c.handle,action,sealed),'primary'));
    }
    list.append(line);
  }
  if (approval) list.append(button(t('Cast ballot'),()=>ask('Cast ballot',
    label+' · '+t('Approved candidates')+' ('+selected.size+') '+[...selected.values()].join(', '),
    {type:'vote',seat,term,refs:[...selected.keys()]},sealed),'primary'));
  return list;
}
/** @param {Desk} data @param {Ask} ask @param {string} selected @param {(seat:string)=>void} remember */
export function senateRoom(data, ask, selected, remember) {
  const { senate } = data.elections;
  const occupied = Object.values(senate.seats).filter(s=>s.holder).length;
  const detail = el('div','stack');
  detail.setAttribute('aria-live','polite');
  const menu = choices('Seat',Object.fromEntries(SEATS.map(o => [o.key,o.name])));
  const map = seatMap(senate.seats,selected,select);
  const heading = title('The Senate','senate');
  heading.id = 'map-title';
  map.setAttribute('aria-labelledby',heading.id);
  /** @param {string} key */
  function select(key) {
    remember(key);
    menu.value = key;
    map.setSelected(key);
    const seat = senate.seats[key];
    const index = SEATS.findIndex(s=>s.key===key);
    const label = t('Seat')+' '+String(index+1).padStart(2,'0');
    const watching = data.me?.following.includes(key);
    const follow = watching ? 'Unfollow seat' : 'Follow seat';
    detail.replaceChildren(panel(el('div','between',el('span','eyebrow',label),pill(seat.holder?'Occupied':'Vacant',seat.holder?'green':'')),
      el('h2','display',field(key)),seat.holder && el('bdi','mint',seat.holder),
      el('p','muted',t(senate.term?'Term':'Founding term')+' · '+date(senate.start)+' – '+date(senate.end)),
      data.me?.community ? button(t(follow),()=>ask(follow,field(key),{type:watching?'unfollow':'follow',seat:key}),'','star')
        : go('account',data.me?'Join the community':'Sign in')),
    candidates(data,ask,key),calendar(data,false,seat));
  }
  menu.onchange = ()=>select(menu.value);
  select(selected);
  return el('div','split',panel(el('div','between',heading,pill(occupied+' / 27 · '+t('Seats filled'))),hint(senateRule),
    map,menu,el('div','row legend',pill('Vacant'),pill('Occupied','green'),pill('Seat','gold'))),detail);
}
/** @param {Desk} data @param {Ask} ask */
export function chairRoom(data, ask) {
  const { chair } = data.elections;
  const before = data.at < data.genesis;
  return el('div','split',el('div','stack',panel(el('div','row',icon('imperator'),pill('Proposed office','gold')),
    el('h2','display',t('A four-year term')),hint('The author serves first. Members shortlist up to three candidates. The Senate makes the final choice.'),
    el('div','candidate between',el('strong','',t(before?'Founding term':'Current holder')),el('bdi','mint',before?'R.P.T.P':chair.holder||t('Vacant'))),
    el('p','',date(chair.start)+' – '+date(chair.end)),
    hint('This proposal gives no extra vote, veto or control of funds.')),candidates(data,ask)),
    el('div','stack',calendar(data,true),panel(hint('The first Senate takes office after three years. The proposed chair has a separate term.'),go('senate','The Senate'))));
}

const topics = {reports:'Publish a monthly treasury report',access:'Improve keyboard access',guide:'Translate the community guide',music:'Host a music workshop'};
const reasons = {open:'Transparency',access:'Accessibility',learn:'Education',culture:'Culture'};
const stages = {initiative:'Signatures',deliberation:'Deliberation',voting:'Public vote',counted:'Outcome'};
const positions = {for:'For',against:'Against',recuse:'Conflict of interest'};
const votes = {yes:'Yes',no:'No',abstain:'Abstain'};
/** @param {Desk} data @param {Ask} ask @param {import('./chamber-types.js').Motion} m */
function motion(data, ask, m) {
  const topic = t(topics[m.topic]);
  const { ref } = m;
  const seat = data.elections.mySeat || (data.me?.author && !data.elections.senate.term ? 'founder' : null);
  const line = panel(el('div','between',pill(stages[m.stage],m.stage === 'voting' ? 'gold' : ''),
    el('small','muted',date(m.created))),el('h2','',topic),el('p','muted',el('bdi','',m.proposer),' · '+t(reasons[m.reason])));
  if (m.stage === 'initiative') {
    line.append(el('strong','',t('Signatures')+' · '+m.signatures+' / '+m.needed));
    if (m.signed) line.append(pill('Recorded','green'));
    else if (active(data)) line.append(button(t('Sign initiative'),()=>ask('Sign initiative',topic,{type:'support',ref})));
  }
  if (m.opens && m.closes) {
    const time = new Date(m.closes).toISOString().slice(11,16);
    line.append(el('p','small',t('Public vote')+' · '+date(m.opens)+' – '+date(m.closes)+' · '+time+' UTC'));
  }
  if (m.stage === 'deliberation' && seat && active(data) && !m.position && !m.opinions.some(o=>o.seat===seat)) {
    const position = choices('Publish position',positions), reason = choices('Reason',reasons);
    line.append(el('div','row',position,reason,button(t('Publish position'),()=>ask('Publish position',
      [topic,position.selectedOptions[0].text,reason.selectedOptions[0].text].join(' · '),
      {type:'position',ref,choice:position.value,reason:reason.value},publicNotice))));
  }
  for (const op of m.opinions) line.append(el('p','small',el('bdi','',op.handle),
    ' · '+field(op.seat)+' · '+t(positions[op.position])+' · '+t(reasons[op.reason])));
  if (m.stage === 'voting' && active(data) && data.me?.member?.canVote) {
    if (m.voted) line.append(pill('Already voted','green'));
    else line.append(el('div','row',...Object.entries(votes).map(([choice,label])=>
      button(t(label),()=>ask('Cast ballot',topic+' · '+t(label),{type:'ballot',ref,choice},publicNotice)))));
  }
  if (m.passed !== null) line.append(pill(m.passed?'Passed':'Did not pass',m.passed?'green':''));
  if (m.stage === 'voting' || m.stage === 'counted') {
    line.append(el('div','row',...Object.entries(votes).map(([choice,label])=>
      pill(t(label)+' · '+m.ballots.filter(v=>v.choice===choice).length))));
  }
  if (m.ballots.length) line.append(el('details','',el('summary','',t('Votes')+' · '+m.ballots.length),
    ...m.ballots.map(v=>el('p','small',el('bdi','',v.handle),' · '+t(votes[v.choice])))));
  return line;
}
/** @param {Desk} data @param {Ask} ask */
export function motionRoom(data,ask) {
  const tools = el('div','stack');
  const agenda = el('div','stack',...data.motions.map(m=>motion(data,ask,m)));
  if (!data.motions.length) agenda.append(panel(title('Agenda','motions'),hint('No motions yet.')));
  const available = Object.fromEntries(Object.entries(topics).filter(([id])=>!data.motions.some(m=>m.topic===id && m.stage!=='counted')));
  if (active(data) && Object.keys(available).length) {
    const topic = choices('Choose a proposal',available), reason = choices('Reason',reasons);
    tools.append(panel(title('New motion','motions'),el('label','stack',t('Choose a proposal'),topic),el('label','stack',t('Reason'),reason),
      button(t('Submit motion'),()=>ask('Submit motion',topic.selectedOptions[0].text+' · '+reason.selectedOptions[0].text,
        {type:'propose',topic:topic.value,reason:reason.value},publicNotice),'primary')));
  }
  tools.append(panel(title('Assembly','assembly'),hint(publicNotice),hint('Public motions and votes stay visible under your DAO alias after you leave.'),go('assembly','Voting eligibility')));
  return el('div','split',agenda,tools);
}
