<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { t } from '../../../public/i18n.js';
  import { pipFace } from '../../../public/scenes.js';
  import { inviteBoard, seededGame } from '../../../public/invite-code.js';
  import Banner from './Banner.svelte';
  import Composer from './Composer.svelte';
  import Glyph from './Glyph.svelte';
  import Guide from './Guide.svelte';
  import PrivateInvite from './PrivateInvite.svelte';
  import Receive from './Receive.svelte';
  import TicketView from './Ticket.svelte';
  import {
    back, firstScreen, heading, incoming,
    type Board, type Invitation, type InviteOptions, type Mode, type Screen, type Ticket
  } from './model.js';

  let { options }: { options: InviteOptions } = $props();
  // One mount represents one game visit. Never retain a link in module state.
  const start = untrack(() => options);
  const initial = start.incoming;
  let board = $state.raw<Board>(initial && initial !== 'invalid' && initial.kind !== 'private'
    ? initial.board : start.board ?? inviteBoard('games'));
  let screen = $state.raw<Screen>(firstScreen(start));
  let status = $state(initial === 'invalid' ? t('Invalid invite') : '');
  const caption = $derived(heading(screen));
  const group = $derived(seededGame(board.game));
  let header: HTMLHeadingElement;

  function report(message: string) {
    status = message;
  }

  async function go(next: Screen, message = '') {
    screen = next;
    status = message;
    await tick();
    if (!header?.isConnected || next !== screen) return;
    header.focus({ preventScroll: true });
    header.closest('#view')?.scrollTo(0, 0);
  }

  function open(invitation: Invitation) {
    if (invitation.kind !== 'private') board = invitation.board;
    void go(incoming(invitation));
  }

  function choose(mode: Mode) {
    void go(mode === 'private' ? { kind: 'private', code: null } : { kind: 'ticket', ticket: { mode } });
  }

  function ready(next: Board, previous: Screen) {
    board = next;
    void go({ kind: 'ready', back: previous });
  }

  function revoke(ticket: Ticket) {
    if (ticket.mode === 'private') void go({ kind: 'cancel', previous: ticket });
  }
</script>

<header class="iv-head">
  <div class="iv-brand">
    <span class="iv-ghost" aria-hidden="true">{@html pipFace('', '#fff8e9')}</span>
    <h1 id="iv-heading" tabindex="-1" bind:this={header}>{caption}</h1>
  </div>
  <div class="iv-tabs">
    {#if screen.kind === 'choose'}
      <button type="button" class="iv-btn iv-join" id="invite-join" onclick={() => go({ kind: 'receive' })}>
        <Glyph icon="scan" />{t('Join a game')}
      </button>
    {:else}
      <button type="button" class="iv-btn iv-back" onclick={() => go(back(screen))}>
        <span aria-hidden="true">‹</span>{t('Back')}
      </button>
    {/if}
  </div>
</header>

{#key screen}
  <div class="iv-content">
    {#if screen.kind === 'choose'}
      <Composer game={board.game} pick={game => board = inviteBoard(game)} {choose} tips={() => go({ kind: 'tips' })} />
    {:else if screen.kind === 'receive'}
      <Receive {open} {report} />
    {:else if screen.kind === 'ticket'}
      {@const ticket = screen.ticket}
      <TicketView {board} {ticket} {report} handoff={() => ready(board, screen)} revoke={() => revoke(ticket)} />
    {:else if screen.kind === 'private' || screen.kind === 'cancel'}
      <PrivateInvite step={screen} {board} {options} {report}
        created={ticket => go({ kind: 'ticket', ticket })}
        accepted={next => ready(next, { kind: 'receive' })}
        cancel={() => go({ kind: 'cancel' })}
        cancelled={() => go({ kind: 'choose' }, t('Invite cancelled'))} />
    {:else if screen.kind === 'ready'}
      <Banner game={board.game} />
      <p class="iv-note">{options.unlocked
        ? t('Opening the game locks your player. Nothing is saved.') : t('Nothing is saved.')}</p>
      <button type="button" id="invite-play" class="iv-btn iv-primary" onclick={() => options.play(board, false)}>
        {group ? t('Play alone') : t('Play')}
      </button>
      {#if group}
        <button type="button" id="invite-pass" class="iv-btn" onclick={() => options.play(board, true)}>
          {t('Play together')} · {t('Pass the device')}
        </button>
      {/if}
    {:else}
      <Guide tips={screen.kind === 'tips'} showTips={() => go({ kind: 'tips' })}
        play={game => ready(inviteBoard(game), { kind: 'tips' })} />
    {/if}
  </div>
{/key}
<p id="invite-status" class="iv-status" role="status">{status}</p>
