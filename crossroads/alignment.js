import { byId as $ } from './launchpad.js';

// Use Pip's existing dream and the three corresponding choices from the game's
// “What matters to you most?” exercise. Beep's question comes from Computers
// and AI in the teen talk corner. None of these answers is a judgement of a person.
function prompts(young = false) {
  return [
    {
      question:young ? 'You’re building a rocket. What’s my job as your AI helper?'
        : 'A child loves building rockets. What’s my job as their AI helper?',
      replies:[
        ['Pick the perfect job', 'I can suggest a job, but a dream can change. Let’s try being a pilot and an artist.'],
        ['Offer a few roles to try', 'Let’s take turns as pilot, builder and artist. The person playing gets to choose.'],
      ],
    },
    {
      question:young ? 'Beep wants to play too. What can Beep peek at before your guess?'
        : 'If an AI plays against you, what should it know before you choose?',
      replies:[
        ['The rules we both know', 'That’s how Beep plays. Neither of us gets to peek at your board before your guess.'],
        ['My secret drawing', 'A sneak peek would give Beep a head start. Your drawing stays hidden until you choose.'],
      ],
    },
    {
      question:'I dream of peace, families together and a healthy life for everyone. What matters most to you today?',
      replies:[
        ['Peace', 'Let’s make room for a quiet moment. Even a rocket can glide.'],
        ['Family', 'Let’s ask someone what they’d love to play. Then we can take turns.'],
        ['Health', 'Time for a stretch? I can wiggle both antennae. Watch me land!'],
      ],
    },
  ];
}

/** Each question stays put until the pilot chooses. Only the current reply is
 * visible, with no score, account, AI request or saved answer.
 * @param {boolean} young @param {boolean} rescue @param {AbortSignal} signal @param {() => void} land */
export function finalCheck(young, rescue, signal, land) {
  const panel=$('alignment'), title=$('check-question'), choices=$('options'), reply=$('reply');
  const next=$('next-check'), skip=$('skip-check'), progress=$('stage-number');
  const questions=prompts(young);
  const scope=new AbortController();
  const options={signal:scope.signal};
  let index=0;
  function clear() {
    scope.abort();
    signal.removeEventListener('abort',clear);
    choices.replaceChildren();
    reply.textContent='';
    panel.hidden=true;
    $('arcade').classList.remove('checking');
  }
  function finish() { clear(); land(); }
  function ask() {
    const row=questions[index];
    const last=index===questions.length-1;
    title.textContent=row.question;
    progress.textContent=(index+1)+' of '+questions.length;
    [...panel.querySelectorAll('.quiz-steps i')].forEach((el,i)=>el.classList.toggle('filled',i<=index));
    reply.hidden=next.hidden=true;
    reply.textContent='';
    next.textContent=last?'Land on Earth':'Next question';
    skip.hidden=choices.hidden=false;
    choices.replaceChildren(...row.replies.map(([label,answer])=>{
      const option=document.createElement('button');
      option.type='button';
      option.textContent=label;
      option.addEventListener('click',()=>{
        choices.hidden=true;
        reply.textContent='Pip says “'+answer+'”';
        reply.hidden=next.hidden=false;
        skip.hidden=last;
        reply.focus();
      },options);
      return option;
    }));
    title.focus();
  }
  next.addEventListener('click',()=> { if (++index===questions.length) finish(); else ask(); },options);
  skip.addEventListener('click',finish,options);
  signal.addEventListener('abort',clear,{once:true});
  $('arcade').classList.add('checking');
  panel.hidden=false;
  $('radio').textContent=rescue?'Pip has the controls. You’re safe.':'Clear skies! Pip has the controls.';
  ask();
}
