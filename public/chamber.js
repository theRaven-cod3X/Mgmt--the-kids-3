// A fresh visit on the adult origin. No saved players, browser storage or wallet
// connection on arrival. The server verifies both membership and the current round.
import { LANGUAGES, RTL_LANGUAGES } from './config.js';
import { t, loadLanguage, setLanguage, switchLanguage, language, isAnimal, translateMenus } from './speak.js';
import { adultAnswer } from './age-door.js';
import { adultVisit } from './gate.js';
import { addressLanguage, followLanguage } from './flags.js';
import { largerLink, roadmapUrl } from './views.js';
import { SEATS, RULES } from './governance.js';
import { api } from './api.js';
import { createDeskAuth, hasMetaMask } from './chamber-auth.js';
import { el, link, go, icon, button, panel, title, hint, date, role, pill, choices, field } from './chamber-ui.js';
import { voicesDoor, voicesRoom } from './chamber-voices.js';
import { calendar, senateRoom, chairRoom, motionRoom } from './chamber-rooms.js';

/** @typedef {import('./chamber-types.js').Desk} Desk */
/** @typedef {Record<string,unknown>} Action */
/** @param {string} id */
const find = id => /** @type {HTMLElement} */ (document.getElementById(id));
const mast = find('mast'), nav = find('rooms'), main = find('chamber'), foot = find('foot');
const notice = find('notice'), review = /** @type {HTMLDialogElement} */ (find('review'));
const slow = new URLSearchParams(location.search).get('slow') === '1';
const suffix = slow ? '?slow=1' : '';
// The shared menu arrives as plain links; the larger view keeps to its own pages.
if (slow) for (const a of /** @type {NodeListOf<HTMLAnchorElement>} */ (document.querySelectorAll('.pip-sites a'))) a.href = largerLink(new URL(a.href), location.origin);
const charter = 'dao/the-dao-book.pdf';
/** @type {Record<string,string>} */
const rooms = { desk:'Overview', assembly:'Assembly', senate:'Senate', motions:'Motions', imperator:'Imperátor', account:'My desk' };
// This one is no tab: the Assembly's room leads there.
/** @type {Record<string,string>} */
const titles = { ...rooms, voices:'Two voices and a choice' };
const room = () => Object.hasOwn(titles,location.hash.slice(1)) ? location.hash.slice(1) : 'desk';
const auth = createDeskAuth(()=>lock(true));
let firebase = false, busy = false, revision = 0, selected = '';
/** @type {Desk|null} */
let data = null;
/** @param {string} message */
function say(message) { notice.textContent = t(message); }
function reset() {
  revision++;
  busy = false;
  data = null;
  selected = '';
  say('');
  review.close();
  review.replaceChildren();
  main.removeAttribute('aria-busy');
  void auth.logout();
}
/** @param {boolean} expired */
function lock(expired) {
  reset();
  if (visit()) void send({type:'view'},expired ? 'Your session has ended. Sign in again.' : '');
  else render();
}
const visit = adultVisit(adultAnswer,signal=>{
  void send();
  void api.config().then(config=>{
    if (signal.aborted) return;
    firebase = config.firebaseAuth === true;
    const b = document.querySelector('#firebase-login');
    if (b instanceof HTMLButtonElement) b.disabled = !firebase;
    if (!firebase) return;
    document.querySelector('.firebase-off')?.remove();
    document.querySelector('.firebase-on')?.removeAttribute('hidden');
  }).catch(()=>{});
},()=>{ reset(); firebase = false; render(); });

/** @param {Action} action @returns {Promise<Desk>} */
async function request(action) {
  const token = auth.session();
  const response = await fetch('/api/chamber',{
    method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    headers:{'content-type':'application/json',...(token ? {authorization:'Bearer '+token} : {})},
    body:JSON.stringify({adult:true,...action}), signal:AbortSignal.any([visit() || AbortSignal.abort(),AbortSignal.timeout(15000)]),
  });
  if (response.status === 401 && token && token === auth.session()) lock(true);
  if (!response.ok) throw new Error();
  const dto = /** @type {Desk} */ (await response.json());
  if (!dto || !!dto.me !== !!token || !Number.isSafeInteger(dto.at) || !Number.isSafeInteger(dto.members) ||
      typeof dto.rehearsal !== 'boolean' || !Array.isArray(dto.motions) || !dto.elections?.chair ||
      !SEATS.every(s=>Array.isArray(dto.elections.senate?.seats?.[s.key]?.candidates))) throw new Error();
  return dto;
}
/** @param {Action} [action] @param {string} [message] @param {()=>Promise<void>} [prepare] */
async function send(action = {type:'view'}, message = '', prepare) {
  if (busy || !visit()) return;
  busy = true;
  const rev = ++revision;
  say('');
  main.setAttribute('aria-busy','true');
  if (!data) render();
  try {
    if (prepare) await prepare();
    if (revision !== rev) return;
    const next = await request(action);
    if (revision !== rev) return;
    data = next;
    if (!selected) selected = next.elections.mySeat || next.elections.myCandidacy || SEATS[0].key;
    say(message);
  } catch {
    if (revision !== rev) return;
    if (prepare) say('Check your wallet or sign-in settings and try again.');
    else if (action.type !== 'view') say('This action is unavailable. Refresh and check your eligibility.');
    else { data = null; say('The desk could not be reached. No results are shown.'); }
    if (!data?.me && auth.session()) void auth.logout();
  } finally {
    if (revision === rev) {
      busy = false;
      main.removeAttribute('aria-busy');
      render();
      if (notice.textContent) notice.scrollIntoView({block:'nearest'});
      main.focus({preventScroll:true});
    }
  }
}

/** @param {string} label @param {string} detail @param {()=>void} run @param {string} [note] */
function confirmAction(label,detail,run,note) {
  if (busy || !auth.session() || !data?.me || review.open) return;
  const h = title('Review your choice');
  h.id = 'review-title';
  const cancel = button(t('Cancel'),()=>review.close());
  review.replaceChildren(h,el('h3','',t(label)),detail ? el('p','muted',detail) : '',note ? hint(note) : '',
    el('div','row',cancel,button(t('Confirm'),()=>{
      review.close();
      if (auth.session() && data?.me) run();
    },'primary')));
  review.showModal();
  cancel.focus();
}
/** @type {import('./chamber-ui.js').Ask} */
const ask = (label,detail,action,note) => confirmAction(label,detail,()=>void send(action,'Recorded'),note);

function chrome() {
  const key = room();
  const menu = el('select','language');
  menu.setAttribute('aria-label',t('Language'));
  for (const [code,name] of Object.entries(LANGUAGES)) if (!isAnimal(code)) menu.add(new Option(name,code));
  menu.value = language();
  menu.onchange = async () => {
    const outcome = await switchLanguage(menu.value);
    if (outcome === 'replaced') return;
    if (outcome === 'failed') { menu.value = language(); say('That did not work. Try again.'); return; }
    void followLanguage(menu.value);
    say('');
    render();
    mast.querySelector('select')?.focus();
  };
  const controls = el('div','row',el('label','locale',icon('globe'),menu));
  if (visit()) {
    const refresh = button('',()=>void send(),'round','refresh');
    refresh.setAttribute('aria-label',t('Refresh'));
    refresh.title = t('Refresh');
    controls.append(refresh);
    if (data) controls.append(data.me ? button(t('Sign out'),()=>lock(false)) : link('#account','btn',t('Sign in')));
  }
  mast.replaceChildren(el('div','frame between',link('./'+suffix,'brand',icon('senate'),'PIP the Bot LLM',el('span','','DAO')),controls));
  translateMenus('.pip-sites');
  nav.hidden = !visit();
  if (!nav.hidden) {
    nav.setAttribute('aria-label',t('DAO chamber'));
    nav.replaceChildren(el('div','frame tabs',...Object.entries(rooms).map(([id,name])=>{
      const a = link('#'+id,'tab',icon(id),t(name));
      if (id===(key==='voices'?'assembly':key)) a.setAttribute('aria-current','page');
      return a;
    })));
  } else nav.replaceChildren();
  foot.replaceChildren(link('./'+suffix,'',t('Home')),link('community.html'+suffix,'',t('Community')),
    link(charter,'row',icon('charter'),t('View the charter')),roadmap(),el('span','','R.P.T.P 🙏❤️'));
}
function roadmap() {
  const a = link(roadmapUrl(slow),'',t('Roadmap'));
  a.rel = 'noreferrer';
  return a;
}
/** The land under the title, a picture for the eyes only. */
function land() {
  const land = el('div','pl-land');
  land.setAttribute('aria-hidden','true');
  return land;
}
/** @param {boolean} gate */
function hero(gate) {
  const copy = el('div','hero-copy',el('div','eyebrow',icon('star'),t('DAO chamber')),
    el('h1','',t('A seat for every field.')),land(),hint('Explore the 27 seats, follow proposals and choose who represents you.'));
  // Until the birth-year question is answered it lies over this page, so there is nothing to press here.
  if (!gate) copy.append(el('div','row',go('senate','The Senate','primary'),go('motions','Motions','glass')));
  return el('section','hero',copy);
}
/** @param {Desk|null} d */
function tour(d) {
  const cards = [
    ['assembly',d ? String(d.members)+' · '+t('Members') : t('Assembly'),'Every member has one vote. No one has a veto.'],
    ['senate',d ? Object.values(d.elections.senate.seats).filter(s=>s.holder).length+' / 27 · '+t('Seats filled') : t('Senate'),'The Assembly elects one representative per field every three years.'],
    ['imperator','Imperátor','The author serves first. Members shortlist up to three candidates. The Senate makes the final choice.'],
  ];
  return el('div','trio',...cards.map(([id,label,description])=>{
    const item = d ? link('#'+id,'panel door') : el('section','panel door');
    item.append(el('div','between',el('div','seal',icon(id)),id==='imperator'?pill('Proposed office','gold'):d&&icon('arrow')),
      el('h2','',label),hint(description));
    return item;
  }));
}
function login() {
  const meta = button(t('Sign in with MetaMask'),()=>void send({type:'view'},'',()=>auth.login('metamask',slow)),'wallet','key');
  meta.disabled = !hasMetaMask();
  const fire = button(t('Sign in with Firebase'),()=>void send({type:'view'},'',()=>auth.login('firebase',slow)),'wallet','star');
  fire.id = 'firebase-login';
  fire.disabled = !firebase;
  // The page is drawn before the server says which sign-ins are on.
  const apart = hint('Firebase opens a separate account. It does not show games saved with the original Google sign-in.');
  apart.classList.add('firebase-on');
  apart.hidden = !firebase;
  return panel(title('Sign in','account'),hint('Sign here to prove control of your wallet. No payment is requested.'),
    el('div','stack',meta,fire),
    apart,
    meta.disabled && el('small','muted','MetaMask · '+t('Sign-in unavailable')),
    !firebase && el('small','muted firebase-off','Firebase · '+t('Sign-in unavailable')),go('senate','View as a guest','bare'));
}
/** @param {Desk} d */
function eligibility(d) {
  const member = d.me?.member;
  const days = member ? Math.max(0,Math.floor((d.at-member.joinedAt)/86400000)) : 0;
  /** @param {string} label @param {number} count @param {number} total */
  function meter(label,count,total) {
    const bar = el('progress','');
    bar.max = total;
    bar.value = Math.min(total,count);
    bar.setAttribute('aria-label',t(label));
    return el('div','counter',el('div','between',t(label),el('strong','',count+' / '+total)),bar);
  }
  return panel(title('Voting eligibility','assembly'),member?.canVote && pill('Ready to vote','green'),
    meter('Membership days',Math.min(days,RULES.maturityDays),RULES.maturityDays),
    meter('Days with shared games',Math.min(member?.playDays || 0,RULES.maturityPlayDays),RULES.maturityPlayDays),
    hint('The server verifies your account and wallet before each action.'),
    !member && room() !== 'account' && go('account',d.me?'Join the DAO':'Sign in','primary'));
}
/** @param {Desk & {me:NonNullable<Desk['me']>}} d */
function membership(d) {
  const {me} = d;
  const member = me.member;
  const saved = 'Save a private list of Senate seats. Leaving the community clears your list.';
  const join = me.community ? 'Leave the community' : 'Join the community';
  const profile = panel(el('div','between',title('Your membership','account'),pill(role(d),'green')),
    member && el('h2','display',el('bdi','',member.handle)),member && hint(t('Member since')+' · '+date(member.joinedAt)),
    me.community && pill('Community member'),d.elections.imperator && pill('Imperátor','gold'),
    hint(saved),button(t(join),()=>ask(join,t(saved),{type:me.community?'leave-community':'join-community'}),me.community?'':'primary'));
  const work = panel(title('Agenda','motions'));
  const votes = d.motions.filter(m=>m.stage==='voting' && !m.voted);
  const deliberations = d.motions.filter(m=>m.stage==='deliberation' && !m.position);
  const senator = d.elections.mySeat || (me.author && !d.elections.senate.term);
  work.append(go('motions',t('Public vote')+' · '+votes.length));
  if (senator) work.append(go('motions',t('Deliberation')+' · '+deliberations.length));
  if (d.elections.mySeat && d.elections.chair.phase==='senate') {
    work.append(go('imperator','Imperátor · '+t(d.elections.chair.finalVoted?'Already voted':'Senate vote')));
  }
  /** @param {string} seat @param {string} label */
  function seatLink(seat,label) {
    const a = go('senate',label+' · '+field(seat));
    a.onclick = ()=>{ selected=seat; };
    return a;
  }
  if (d.elections.mySeat) work.append(seatLink(d.elections.mySeat,t('Senator')));
  if (d.elections.myCandidacy) work.append(seatLink(d.elections.myCandidacy,t('Nominations')));
  if (me.community) {
    work.append(el('h3','',t('Following')));
    for (const seat of me.following) {
      const current = d.elections.senate.seats[seat];
      work.append(seatLink(seat,t(current.holder?'Occupied':'Vacant')));
    }
    work.append(go('senate','The Senate'));
  }
  const label = me.address ? 'Leave the DAO' : 'Join the DAO';
  const message = me.address ? 'Only the person who controls this wallet may leave the DAO.' :
    'A signed wallet message makes your DAO address public. You can leave at any time.';
  const proof = panel(title('DAO member','key'),me.address && el('bdi','address',me.address),
    me.address && !member && hint('Wallet already linked. Check your membership before continuing.'),hint(message));
  const providers = auth.providers();
  if (providers.length) {
    const provider = choices('Select a wallet',Object.fromEntries(providers.map(p=>[p,p==='keplr'?'Keplr':'Leap'])));
    proof.append(el('div','row',provider,button(t(label),()=>confirmAction(label,provider.selectedOptions[0].text,
      ()=>void send({type:'view'},'Recorded',()=>me.address ? auth.leave(provider.value,me.address) : auth.join(provider.value)),message),
    me.address?'':'primary')));
  } else proof.append(hint('Connect Keplr or Leap to sign your DAO membership.'));
  const binding = el('code','address');
  const reveal = button(t('Show'),()=>{
    binding.textContent = binding.textContent ? '' : me.binding;
    reveal.textContent = t(binding.textContent?'Hide':'Show');
    reveal.setAttribute('aria-expanded',String(!!binding.textContent));
  });
  reveal.setAttribute('aria-expanded','false');
  const setup = el('details','panel',el('summary','',t('Account setup')),hint('Your private setup code'),reveal,binding);
  setup.ontoggle = ()=>{ if (!setup.open && binding.textContent) reveal.click(); };
  return el('div','split',el('div','stack',profile,proof),el('div','stack',work,eligibility(d),setup));
}
/** @param {Desk} d @param {string} key */
function view(d,key) {
  const assembly = panel(title('Assembly','assembly'),el('h2','display',String(d.members)+' · '+t('Members')),
    hint('Every member has one vote. No one has a veto.'),go('motions','Agenda','primary'));
  if (key === 'account') return d.me ? membership({...d,me:d.me}) : el('div','split',login(),eligibility(d));
  if (key === 'senate') return senateRoom(d,ask,selected,key=>{selected=key;});
  if (key === 'imperator') return chairRoom(d,ask);
  if (key === 'motions') return motionRoom(d,ask);
  if (key === 'assembly') return el('div','split',el('div','stack',assembly,eligibility(d)),el('div','stack',calendar(d),voicesDoor()));
  return el('div','stack',hero(false),tour(d),el('div','split',calendar(d),d.me?
    panel(title('My desk','account'),el('h2','display',role(d)),go('account','Your membership'),go('motions','Agenda')):login()));
}
function render() {
  const key = room();
  document.documentElement.lang = language();
  document.documentElement.dir = RTL_LANGUAGES.includes(language()) ? 'rtl' : 'ltr';
  document.documentElement.classList.toggle('slow',slow);
  document.title = t(visit()?titles[key]:'DAO chamber')+' · PIP the Bot LLM';
  chrome();
  main.replaceChildren();
  if (!visit()) { main.append(hero(true),tour(null)); return; }
  if (key === 'voices') { main.append(voicesRoom()); return; } // it asks the desk for nothing
  if (!data) {
    if (busy) {
      const progress = el('progress','');
      progress.setAttribute('aria-label',t('DAO chamber'));
      main.append(panel(title('DAO chamber','senate'),progress));
    }
    else main.append(panel(title('Sign-in unavailable','account'), // the line above already says why
      el('div','row',button(t('Try again'),()=>void send(),'primary'),link(charter,'btn',t('View the charter')))),tour(null));
    return;
  }
  const heading = el('div','between context',key==='desk'?el('strong','row',icon('star'),t('DAO chamber')):el('h1','',t(rooms[key])),
    el('div','row',data.me && key!=='account' && link('#account','user',role(data)),pill(data.rehearsal?'Rehearsal':'Preview','gold')));
  main.append(heading,el('p','status',t(data.rehearsal?'Practice votes cannot change the charter or move funds.':'The ballot box is closed. You can still explore the chamber.')),
    view(data,key));
}
window.addEventListener('hashchange',()=>{
  review.close();
  review.replaceChildren();
  say('');
  render();
  window.scrollTo(0,0);
  main.focus({preventScroll:true});
});
const code = addressLanguage() || navigator.language.toLowerCase().split('-')[0];
if (Object.hasOwn(LANGUAGES,code) && !isAnimal(code) && await loadLanguage(code).catch(() => false)) setLanguage(code);
render();
