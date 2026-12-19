// A shared board is a starting point only. Sign-in, publishing and sharing
// are independent actions. The local path has no account request.
import { t } from './i18n.js';
import { IN_APP } from './config.js';
import { pipFace } from './scenes.js';
import { sceneGames, gameBadge } from './scene-games.js';
import { PIP_FAQ } from './pip-chat.js';
import { PIP_GAME_TIPS } from './pip-game-tips.js';
import { cover } from './arcade-art.js';
import { qrSvg } from './qr.js';
import { safePlayerNumber } from './handle.js';
import { privateInvitations } from './api.js';
import { saveInviteQr, canScanInvite, scanInvite } from './invite-qr.js';
import { inviteBoard, offlineCode, privateLink, publicLink, readInvitation, seededGame, INVITE_GAMES } from './invite-code.js';

/** @typedef {import('./invite-code.js').InviteBoard} Board */
/** @typedef {import('./invite-code.js').Invitation} Invitation */
/** @typedef {'public'|'private'|'offline'} Mode */
/** @typedef {() => void} Action */
/** @typedef {{
 * board?: Board, incoming?: Invitation|'invalid', playerNumber?: string|null, showPip?:boolean, createPrivate?:boolean,
 * session: () => string|null, signIn: (code:string|null, action:'switch'|'new'|'login', board:Board) => void,
 * unlocked:boolean, play:(board:Board,pass:boolean)=>void
 * }} Options */

/** @template {keyof HTMLElementTagNameMap} T
 * @param {T} tag @param {string} [cls] @param {string} [text] */
function node(tag,cls='',text='') {
  const part=document.createElement(tag); part.className=cls;
  if (text) part.textContent=text;
  return part;
}
/** @param {string} label @param {Action} action @param {string} [cls] @param {string} [id] */
function control(label,action,cls='',id='') {
  const item=node('button','iv-btn '+cls,label);
  item.type='button';
  if (id) item.id=id;
  item.addEventListener('click',action);
  return item;
}
/** @param {string} mark */
function glyph(mark) {
  const span=node('span','iv-mark'); span.setAttribute('aria-hidden','true');
  span.innerHTML='<svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'+mark+'</svg>';
  return span;
}
const art={
  public:'<circle cx="16" cy="16" r="13"/><ellipse cx="16" cy="16" rx="6" ry="13"/><path d="M4 12h24M4 20h24"/>',
  private:'<rect x="5" y="13" width="22" height="16" rx="5"/><path d="M10 13V9a6 6 0 0 1 12 0v4M16 20v3"/><circle cx="16" cy="20" r="1"/>',
  offline:'<rect x="2" y="4" width="12" height="21" rx="3"/><rect x="18" y="7" width="12" height="21" rx="3"/><path d="M7 21h2M23 24h2M6 13l1.5 2L11 11m11 5h4m-2-2v4"/>',
  scan:'<path d="M3 11V4h7M22 4h7v7M29 21v7h-7M10 28H3v-7M1 16h30"/><rect x="9" y="9" width="4" height="3"/><path d="M20 9h3v3m-12 8v3h3m5-3v3h4"/>',
};
/** @param {Mode} key */
function modeTitle(key) {
  return key==='public' ? t('Public online') : key==='offline' ? t('Private offline') : t('Private online');
}
/** @param {Mode} key */
function modeNote(key) {
  return key==='public' ? t('Anyone with the link can play. No profile or score is included.') :
    key==='offline' ? t('Play nearby without an account. Anyone with the code can play this board.') :
    t('One signed-in friend. One use. Expires in 24 hours.');
}
/** @param {string} id */
function title(id) {
  const names=/** @type {Record<string,string>} */({
    falling:t('Falling Garden'), beat:t('Bonnie’s Beat'), mail:t('Mars Mail'), comet:t('Comet Curling'), seed:t('One Seed of Life'),
    life:t('The Game of Life'), games:t('Pip’s games'), pip:'Pip the Bot',
  });
  return names[id] || sceneGames().find(g=>g.id===id)?.title || '';
}
/** @param {string} id */
function picture(id) {
  if (seededGame(id)) return cover(id);
  const target=sceneGames().find(g=>g.id===id);
  if (target || id==='life') return gameBadge(target?.id || 'life');
  const pip=node('span','iv-ghost'); pip.setAttribute('aria-hidden','true');
  pip.innerHTML=pipFace('','#fff8e9'); return pip;
}

/** @param {Options} options */
export function invitePage(options) {
  const controller=new AbortController();
  const root=node('section','iv-panel');
  const content=node('div','iv-content'), status=node('p','iv-status');
  status.id='invite-status'; status.setAttribute('role','status');
  root.setAttribute('aria-labelledby','iv-heading');
  const head=node('header','iv-head');
  const hero=node('div','iv-brand');
  const h=node('h1','','');
  h.id='iv-heading'; h.tabIndex=-1;
  hero.append(picture('pip'),h);
  head.append(hero);
  const nav=node('div','iv-tabs');
  head.append(nav); root.append(head,content,status);
  const player=options.playerNumber;
  const api=!IN_APP && player && options.session() ? privateInvitations(options.session,controller.signal) : null;
  let board=options.board || inviteBoard('games');
  let generation=0, busy=false;
  /** @type {AbortController|null} */
  let reading=null;
  const dispose=()=>{generation++;controller.abort();reading?.abort();root.replaceChildren();};
  /** @param {string} name @param {Action} [back] */
  function screen(name,back) {
    reading?.abort(); generation++; busy=false;
    content.removeAttribute('aria-busy');
    h.textContent=name; content.replaceChildren(); status.textContent='';
    nav.replaceChildren();
    if (back) {
      const b=control(t('Back'),back,'iv-back');
      b.prepend(node('span','','‹')); nav.append(b);
    } else {
      const join=control(t('Join a game'),receive,'iv-join','invite-join');
      join.prepend(glyph(art.scan)); nav.append(join);
    }
    if (root.isConnected) {
      h.focus({preventScroll:true});
      const view=root.closest('#view'); if (view) view.scrollTop=0;
    }
  }
  /** @template T @param {()=>Promise<T>} run @param {(value:T)=>void} success @param {string|null} [incomingCode] */
  async function request(run,success,incomingCode=null) {
    if (busy) return;
    busy=true;
    const token=generation;
    status.textContent=t('Loading…');
    content.setAttribute('aria-busy','true');
    try {
      const response=await run();
      if (token===generation && root.isConnected) { status.textContent=''; success(response); }
    } catch (error) {
      if (token!==generation || !root.isConnected) return;
      const code=/** @type {{status?:number}} */(error)?.status;
      if (code===401 || !options.session()) {
        screen(modeTitle('private'),incomingCode ? receive : compose);
        needsLogin(incomingCode);
        return;
      }
      status.textContent=code===404 ? t('This invite expired, was cancelled or is for another player.') :
        t('That did not work. Try again.');
    } finally {
      if(token===generation) { busy=false;content.removeAttribute('aria-busy'); }
    }
  }
  /** @param {boolean} [pick] */
  function banner(pick=false) {
    const row=node('div','iv-board');
    const icon=node('div','iv-art'); icon.append(picture(board.game));
    const text=node('div','iv-info');
    if (pick) {
      const label=node('label','',t('Choose a game')); label.htmlFor='invite-game';
      const select=node('select'); select.id='invite-game';
      for (const id of ['games','pip',...INVITE_GAMES.slice(8,13),...INVITE_GAMES.slice(1,8),'life']) {
        const pos=INVITE_GAMES.indexOf(id);
        const item=node('option','',(pos>=1 && pos<=12 ? pos+' · ' : '')+title(id));
        item.value=id; item.selected=board.game===id; select.append(item);
      }
      select.addEventListener('change',()=>{
        board=inviteBoard(select.value); icon.replaceChildren(picture(board.game));
      });
      text.append(label,select);
    } else text.append(node('strong','',title(board.game)));
    row.append(icon,text);
    return row;
  }
  function compose() {
    screen(t('Invite a friend'));
    content.append(banner(true));
    for (const mode of /** @type {Mode[]} */(['public','private','offline'])) {
      const b=control('',()=>mode==='private' ? privateForm() : ticket(mode),'iv-mode');
      b.dataset.inviteMode=mode;
      const inner=node('span','iv-desc');
      inner.append(node('strong','',modeTitle(mode)),node('span','',modeNote(mode)));
      const chevron=node('span','iv-forward','›');chevron.setAttribute('aria-hidden','true');
      b.append(glyph(art[mode]),inner,chevron);content.append(b);
    }
    const actions=node('div','iv-actions');
    actions.append(control(t('Pip’s games'),()=>{location.hash='games';},'iv-text'),
      control(t('Share Pip'),()=>{board=inviteBoard('pip');compose();root.querySelector('select')?.focus();},'iv-text','invite-pip'),
      control(t('Pip’s game tips'),tips,'iv-text'));
    content.append(actions);
  }
  /** @param {string|null} code */
  function needsLogin(code) {
    if (IN_APP) {
      content.append(node('p','iv-note',t('For private invites, open gameoflife.digital in your browser.')));
      return;
    }
    content.append(node('p','iv-note',t('Sign in to use private invites.')));
    if (options.unlocked) content.append(control(t('Sign in'),()=>options.signIn(code,'login',board),'iv-primary'));
    content.append(control(t('Choose player'),()=>options.signIn(code,'switch',board),options.unlocked?'':'iv-primary'));
    if (!options.unlocked) content.append(control(t('New player'),()=>options.signIn(code,'new',board)));
  }
  function privateForm() {
    screen(modeTitle('private'),compose);
    content.append(banner(),node('p','iv-note',modeNote('private')));
    if (!api || !player) { needsLogin(null); return; }
    const field=node('input'); field.type='text'; field.autocomplete='off'; field.maxLength=13;
    field.id='invite-recipient'; field.placeholder='0_000000'; field.dir='ltr'; field.spellcheck=false;
    const label=node('label','',t('Enter your friend’s player number.')); label.htmlFor=field.id;
    const submit=()=>{
      const recipient=safePlayerNumber(field.value.trim());
      if (!recipient || recipient===player) {
        field.setAttribute('aria-invalid','true');field.focus(); status.textContent=t('Enter a different player number.'); return;
      }
      field.removeAttribute('aria-invalid');
      void request(()=>api.create(board,recipient),value=>ticket('private',value));
    };
    field.addEventListener('keydown',e=>{ if(e.key==='Enter') submit(); });
    content.append(label,field,node('p','iv-note',t('New invites replace your previous private invite.')),
      control(t('Create invite'),submit,'iv-primary','invite-create'),
      node('p','iv-note',t('Player number')+' · '+player),
      control(t('Cancel invite'),()=>cancel(undefined,privateForm),'iv-text','invite-revoke'));
  }
  /** @param {string|undefined} code @param {Action} back */
  function cancel(code,back) {
    if (!api) return;
    screen(t('Cancel invite'),back);
    content.append(node('p','iv-note',modeTitle('private')+' · '+modeNote('private')),
      control(t('Cancel invite'),()=>void request(()=>api.revoke(code),()=>{
        compose(); status.textContent=t('Invite cancelled');
      }),'iv-danger','invite-confirm'));
  }

  /** @param {Mode} mode @param {{code:string,expiresAt:string}} [secret] */
  function ticket(mode,secret) {
    screen(modeTitle(mode),compose);
    const offline=mode==='offline';
    const value=secret ? privateLink(secret.code) : offline ? offlineCode(board) : publicLink(board);
    const field=offline ? node('input') : node('textarea');
    if (field instanceof HTMLTextAreaElement) { field.rows=secret ? 3 : 2; field.spellcheck=false; }
    field.id='invite-link';field.dir='ltr';
    field.readOnly=true; field.value=value;field.addEventListener('focus',()=>field.select());
    if (offline) field.className='iv-local-code';
    const label=node('label','',offline?t('Offline code'):t('Invite link'));label.htmlFor=field.id;
    const qr=node('div','iv-qr');
    qr.innerHTML=qrSvg(value,{level:'Q',label:label.textContent+' (QR)'});
    const print=node('div','iv-ticket');
    const info=node('div','iv-ticket-info');
    print.append(qr,info);
    const actions=node('div','iv-actions');
    const copy=async()=>{
      try { await navigator.clipboard.writeText(value); if(field.isConnected) status.textContent=offline?t('Done'):t('Link copied.'); }
      catch { if(field.isConnected) {field.focus();field.select();status.textContent=offline?t('Offline code'):t('Select the link and copy it.');} }
    };
    actions.append(control(offline?t('Copy code'):t('Copy link'),()=>void copy(),'iv-primary','invite-copy'));
    if (!offline && typeof navigator.share==='function') actions.append(control(t('Share…'),()=>{
      void navigator.share({title:t('Pip’s games'),url:value}).catch(()=>{});
    },'','invite-share'));
    const save=control(t('Save QR code'),()=>{
      void saveInviteQr(value).catch(()=>{ if(field.isConnected) status.textContent=t('That did not work. Try again.'); });
    },'iv-text','invite-save');
    info.append(node('strong','',title(board.game)),node('p','iv-note',modeNote(mode)),label,field,actions);
    if (secret) {
      const expires=node('time','iv-note',new Date(secret.expiresAt).toLocaleString());
      expires.dateTime=secret.expiresAt;
      info.append(expires);
    }
    content.append(print,save);
    if (secret) content.append(control(t('Cancel invite'),()=>cancel(secret.code,()=>ticket(mode,secret)),'iv-text','invite-revoke'));
    if (offline) {
      content.append(node('p','iv-note',t('Use the same board on another device with the game installed.')),
        control(t('Play on this device'),()=>ready(()=>ticket('offline')),'iv-primary','invite-handoff'));
    } else if (seededGame(board.game)) {
      content.append(control(t('Play the same board'),()=>ready(()=>ticket(mode,secret)),'','invite-handoff'));
    }
  }
  function receive() {
    screen(t('Join a game'),compose);
    const field=node('input');
    field.id='invite-input'; field.dir='ltr'; field.type='text';field.autocomplete='off';field.spellcheck=false;field.maxLength=160;
    const label=node('label','',t('Paste a link or enter a code')); label.htmlFor=field.id;
    /** @param {string} value */
    const open=value=>{
      const parsed=readInvitation(value);
      if (parsed) { field.value=''; incoming(parsed); }
      else { field.setAttribute('aria-invalid','true');field.focus();status.textContent=t('Invalid invite'); }
    };
    field.addEventListener('keydown',e=>{ if(e.key==='Enter') open(field.value); });
    content.append(label,field,control(t('Open invite'),()=>open(field.value),'iv-primary','invite-open'));
    if (canScanInvite()) {
      const image=node('input'); image.type='file';image.accept='image/png,image/jpeg,image/webp';image.hidden=true;
      image.addEventListener('change',()=>{
        const file=image.files?.[0];image.value='';
        if(!file) return;
        reading?.abort();reading=new AbortController();
        status.textContent='';
        scanInvite(file,reading.signal,open,()=>{status.textContent=t('Enter the code instead.');});
      });
      content.append(image,control(t('Choose a QR image'),()=>image.click(),'','invite-scan'));
    }
    content.append(node('p','iv-note',t('No player details are shared.')));
  }
  /** @param {Invitation|'invalid'} from */
  function incoming(from) {
    if (from==='invalid') { receive();status.textContent=t('Invalid invite');return; }
    if (from.kind!=='private') { board=from.board;ready(receive);return; }
    screen(t('Private online'),receive);
    content.append(node('p','iv-note',t('This invite opens a private game.')),node('p','iv-note',modeNote('private')));
    if (!api) { needsLogin(from.code); return; }
    content.append(control(t('Open invite'),()=>void request(()=>api.accept(from.code),value=>{
      board=value;ready(receive);
    },from.code),'iv-primary','invite-accept'),
      control(t('Choose player'),()=>options.signIn(from.code,'switch',board),'','invite-switch'));
  }
  /** @param {Action} back */
  function ready(back) {
    screen(t('Ready to play?'),back);
    const group=seededGame(board.game);
    content.append(banner(),node('p','iv-note',options.unlocked?t('Opening the game locks your player. Nothing is saved.'):t('Nothing is saved.')));
    const go=(/** @type {boolean} */ pass)=>options.play(board,pass);
    content.append(control(group?t('Play alone'):t('Play'),()=>go(false),'iv-primary','invite-play'));
    if (group) content.append(control(t('Play together')+' · '+t('Pass the device'),()=>go(true),'','invite-pass'));
  }
  function pip() {
    screen('Pip the Bot',compose);
    const speech=node('div','iv-speech');
    speech.setAttribute('role','status');
    speech.textContent=t(PIP_FAQ[0].answer);
    content.append(speech);
    for (const {question,answer} of PIP_FAQ) content.append(control(t(question),()=>{
      speech.textContent=t(answer);speech.scrollIntoView({block:'nearest'});
    }));
    content.append(control(t('Pip’s game tips'),tips,'iv-primary'));
  }
  function tips() {
    screen(t('Pip’s game tips'),compose);
    const list=node('div','iv-tips'); list.lang='en'; list.dir='ltr';
    list.append(node('small','iv-note','English'));
    for (const item of PIP_GAME_TIPS) {
      const detail=node('details');
      detail.append(node('summary','',item.question),node('p','',item.answer));
      const game=item.id.split('-')[1];
      if (seededGame(game)) detail.append(control(t('Play'),()=>{board=inviteBoard(game);ready(tips);}));
      list.append(detail);
    }
    content.append(list);
  }
  if (options.showPip) pip();
  else if (options.incoming) incoming(options.incoming);
  else if (options.createPrivate) privateForm();
  else compose();
  return {root,dispose};
}
