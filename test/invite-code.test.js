import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INVITE_GAMES, inviteBoard, seededGame, offlineCode, isInviteBoard,
  readInvitation, invitationFromHash, privateLink, publicLink, validInviteId,
} from '../public/invite-code.js';

test('version one keeps the same game numbers and starting boards for local and public play', () => {
  assert.deepEqual(INVITE_GAMES, ['games','stars','rocket','flight','ai','music','family','pairs',
    'falling','beat','mail','comet','seed','life','pip']);
  assert.equal(offlineCode(inviteBoard('pip')), 'PIP-1E-Z');
  assert.equal(offlineCode(inviteBoard('games')), 'PIP-10-H');
  assert.equal(offlineCode(inviteBoard('falling',0)), 'PIP-18-0000-0009');
  assert.equal(offlineCode(inviteBoard('mail',0xffffffff)), 'PIP-1A-3ZZZ-ZZZR');
  for (const game of INVITE_GAMES) {
    for (const seed of seededGame(game) ? [0,1,42,0x80000000,0xffffffff] : [0]) {
      const board = inviteBoard(game,seed);
      const extra = {...board, name:'fixture', score:200, chat:'private', id:'user', moves:[13]};
      const text = offlineCode(extra), url = publicLink(extra);
      assert.equal(text,offlineCode(board));
      assert.equal(url,'https://gameoflife.digital/#join-'+text);
      const local = {kind:'offline',board}, share = {kind:'public',board};
      assert.deepEqual(readInvitation(text),local);
      assert.deepEqual(readInvitation(' '+text.toLowerCase()+'\n'),local);
      assert.deepEqual(readInvitation(url),share);
      assert.deepEqual(invitationFromHash(new URL(url).hash),share);
      for (let i=4; i<text.length; i++) {
        if (text[i]==='-') continue;
        const typo = text.slice(0,i) + (text[i]==='1'?'2':'1') + text.slice(i+1);
        assert.equal(readInvitation(typo),null,typo);
      }
    }
  }
});

test('private links carry an opaque ID and are accepted only in the canonical URL format', () => {
  const code='0123456789abcdef'.repeat(2);
  const url=privateLink(code);
  assert.equal(url,'https://gameoflife.digital/#join-v1-'+code);
  assert.deepEqual(readInvitation(url),{kind:'private',code});
  assert.deepEqual(invitationFromHash(new URL(url).hash),{kind:'private',code});
  for (const bad of [null,undefined,12,{},code+'+',code.toUpperCase(),code.slice(1),'z'.repeat(32)]) {
    assert.equal(validInviteId(bad),false);
    assert.throws(()=>privateLink(bad),RangeError);
  }
  for (const bad of [code,'v1-'+code,url+'?x',url+'#',url.replace('v1','v2'),url.replace('https','http'),
    url.replace('.digital/','.digital.example/'),url.replace('.digital/','.digital@other.invalid/'),
    url.replace('.digital/','.digital:443/'),url.replace('#join-', '?join=')]) {
    assert.equal(readInvitation(bad),null);
  }
});

test('only allowlisted game and board pairs survive encoding and import',()=>{
  for (const [game,seed] of [['__proto__',0], ['account',0], ['stars',1], ['life',12], ['pip',1],
    ['seed',-1], ['seed',1.2], ['falling',2**32], ['mail','1'], ['beat',NaN], ['comet',Infinity]]) {
    assert.equal(isInviteBoard(game,seed),false);
    assert.throws(()=>offlineCode({game,seed}),RangeError);
    assert.throws(()=>inviteBoard(game,seed),RangeError);
  }
  for (const raw of [null,{},[],false,0, '🪐', 'x'.repeat(200), 'PIP-1F-0', 'PIP-10-H\0',
    'PIP-10-0000-000H', 'PIP-18-S', 'PIP-10-Ｈ', 'PIP-2E-Z', 'PIP-1E-%5A','PIP-1E-Z/../',
    'https://gameoflife.digital/#join-pip-1e-z', '#join-PIP-1E-Z', 'PIP-1E-Z?token=x']) {
    assert.equal(readInvitation(raw),null);
  }
  assert.equal(invitationFromHash('#play'),null);
});
