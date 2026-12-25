// An explicit, ephemeral practice desk. No player, account, profile or remote model.
import { el } from './elements.js';
import { fromDigits, MAX_LEVEL, place, placeContinued, sizes, step } from './life.js';
import { lessonDrawings, replayBatch, solveWorld } from './world-block.js';

/** @param {string} id */
function node(id) {
  const part = document.getElementById(id);
  if (!part) throw Error('Missing world control');
  return part;
}

/** @param {string} title @param {()=>void} action @param {boolean} [main] */
const button = (title,action,main=false) => el('button',{type:'button',text:title,class:main?'action':'outline',onclick:action});

export function worldLab() {
  const stage = node('world-action'), caption = node('world-stats');
  const canvas = /** @type {HTMLCanvasElement} */ (node('life-proof'));
  const ctx = canvas.getContext('2d');
  if (!ctx || !globalThis.crypto?.subtle) {
    stage.textContent = 'Open over HTTPS or localhost with canvas enabled to replay a block.';
    return;
  }
  /** @type {import('./world-block.js').WorldBlock[]} */
  const chain = [];
  const progress = el('div', { class: 'world-levels', 'aria-hidden': 'true' });
  for (let i = 0; i <= MAX_LEVEL; i++) progress.append(el('span'));
  let seed = 42;

  /** @param {number} level */
  function showLevel(level) {
    for (const [i, mark] of Array.from(progress.children).entries()) {
      mark.classList.toggle('is-current', i === level);
      mark.classList.toggle('is-past', i < level);
    }
  }

  /** @param {Uint8Array} cells @param {number} size @param {string} label */
  function paint(cells,size,label) {
    if (!ctx) return;
    ctx.fillStyle = '#091d32';
    ctx.fillRect(0,0,512,512);
    const stride = 512 / size;
    const palette = ['#132d48','#ffdb97','#69ddbf','#a9b5ff'];
    for(let i=0;i<cells.length;i++) {
      ctx.fillStyle = palette[cells[i]];
      ctx.fillRect(i%size*stride,Math.floor(i/size)*stride,stride-1,stride-1);
    }
    caption.textContent = label;
    canvas.setAttribute('aria-label',label);
  }

  function draw() {
    const level = chain.length, parent = chain.at(-1) || null;
    const size = sizes(level), drawings = lessonDrawings(level,seed);
    showLevel(level);
    const edit = el('details'), grid = el('div',{class:'sketch','aria-label':'Drawing grid',role:'group'});
    const small = [...drawings.small];
    function preview() {
      const first=fromDigits(small.join('')), second=fromDigits(drawings.big);
      const start = parent ? placeContinued(fromDigits(parent.end),first,second,level,level+1) : place(first,second,1);
      paint(start,size.board,`${size.board} × ${size.board} · up to ${size.cap} generations`);
    }
    // Always display at most eight controls per row. Later levels edit one centred patch.
    const inset = (size.small - 8) / 2;
    for(let i=0;i<64;i++){
      const row = Math.floor(i/8), col = i%8, index = (row+inset)*size.small + col+inset;
      const cell = el('button',{type:'button','aria-label':`Row ${row+1}, column ${col+1}`,
        'aria-pressed':String(small[index] === '1'),tabindex:i ? -1 : 0});
      cell.onclick = () => {
        small[index]=small[index]==='1'?'0':'1';
        cell.setAttribute('aria-pressed',String(small[index]==='1'));
        preview();
      };
      cell.onkeydown = e => {
        const offset = new Map([['ArrowLeft',-1],['ArrowRight',1],['ArrowDown',8],['ArrowUp',-8]]).get(e.key);
        if (!offset) return;
        e.preventDefault();
        const next = /** @type {HTMLElement} */ (grid.children[(64+i+offset)%64]);
        cell.tabIndex=-1;
        next.tabIndex=0;
        next.focus();
      };
      grid.append(cell);
    }
    edit.append(el('summary',{text:'Edit your drawing'}),el('p',{text:
      (level ? 'Change the middle eight rows and columns. ' : '') + 'Tap cells or use the arrow keys and Space. Pip supplies the other drawing.'}),grid);
    const options = el('div',{class:'row'});
    /** @param {boolean} prediction */
    async function solve(prediction) {
      stage.replaceChildren(progress, el('p',{role:'status',text:'Replaying both drawings…'}));
      try {
        const solved = await solveWorld(parent,small.join(''),drawings.big,level+1);
        await replayBatch([...chain,solved]);
        chain.push(solved);
        review(prediction);
      } catch {
        stage.replaceChildren(progress, el('p',{role:'alert',text:'The replay did not finish. Nothing was saved.'}),button('Try again',draw));
      }
    }
    options.append(button('Life continues',()=>solve(true),true),button('It ends',()=>solve(false)));
    stage.replaceChildren(progress, el('b',{text:`Board ${level+1} of 3 · What do you predict?`}),edit,options);
    if(level) stage.append(button('Start over',reset));
    else stage.append(button('Another pair',()=>{seed++;draw();}));
    preview();
  }
  function reset() { chain.length=0; seed=42; draw(); }

  /** @param {boolean} prediction */
  function review(prediction) {
    const block=chain[chain.length-1], level=block.level, parent=chain.at(-2);
    const small=fromDigits(block.small), big=fromDigits(block.big), size=sizes(level).board;
    const initial=parent ? placeContinued(fromDigits(parent.end),small,big,level,block.color) : place(small,big,block.color);
    const slider=/** @type {HTMLInputElement} */(el('input',{type:'range',min:0,max:block.generations,value:block.generations,'aria-label':'Generation'}));
    function replay() {
      let cells=initial;
      for(let i=0;i<slider.valueAsNumber;i++) cells=step(cells,size);
      paint(cells,size,`${size} × ${size} · generation ${slider.value} of ${block.generations}`);
    }
    slider.oninput=replay;
    const won=prediction === (block.ending !== 'empty');
    const actions=el('div',{class:'row'});
    if (level < MAX_LEVEL) actions.append(button('Grow this world →',draw,true));
    actions.append(button('Start over',reset));
    const links=el('details',{},[el('summary',{text:'Check the world history'}),
      el('p',{text:'Each ID includes the preceding world ID, both drawings, colour and the exact result.'})]);
    for (const w of chain) links.append(el('small',{text:`Board ${w.level+1} · ${w.ending}`}),el('code',{text:w.id}));
    const title=el('strong',{tabindex:-1,text:`${won?'You called it!':'A surprise!'} ${block.ending === 'empty'?'No cells survived.':'Life continues.'}`});
    stage.replaceChildren(progress, title,el('p',{text:`Ending · ${block.ending}. Every cell matched on replay. Move through the generations below.`}),
      slider,actions,links);
    replay();
    title.focus({preventScroll:true});
  }
  draw();
}
