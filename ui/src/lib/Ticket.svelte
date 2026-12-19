<script lang="ts">
  import { onDestroy } from 'svelte';
  import { IN_APP } from '../../../public/config.js';
  import { t } from '../../../public/i18n.js';
  import { offlineCode, privateLink, publicLink, seededGame } from '../../../public/invite-code.js';
  import { saveInviteQr } from '../../../public/invite-qr.js';
  import { qrSvg } from '../../../public/qr.js';
  import { modeNote, title, type Board, type Ticket } from './model.js';

  interface Props {
    board: Board;
    ticket: Ticket;
    report: (message: string) => void;
    handoff: () => void;
    revoke: () => void;
  }

  let { board, ticket, report, handoff, revoke }: Props = $props();
  const offline = $derived(ticket.mode === 'offline');
  const label = $derived(offline ? t('Offline code') : t('Invite link'));
  const value = $derived(ticket.mode === 'private'
    ? privateLink(ticket.code)
    : offline ? offlineCode(board) : publicLink(board));
  // qrSvg renders only locally generated pixels and escapes the accessible label.
  const qr = $derived(qrSvg(value, { level: 'Q', label: label + ' (QR)' }));

  let field = $state<HTMLInputElement | HTMLTextAreaElement>();
  const lifetime = new AbortController();
  onDestroy(() => lifetime.abort());

  async function copy() {
    const original = value;
    try {
      await navigator.clipboard.writeText(original);
      if (!lifetime.signal.aborted && original === value) report(offline ? t('Done') : t('Link copied.'));
    } catch {
      if (lifetime.signal.aborted || original !== value) return;
      field?.focus();
      field?.select();
      report(offline ? t('Offline code') : t('Select the link and copy it.'));
    }
  }

  async function share() {
    try {
      await navigator.share({ title: t('Pip’s games'), url: value });
    } catch (error) {
      if (!lifetime.signal.aborted && !(error instanceof DOMException && error.name === 'AbortError')) {
        report(t('That did not work. Try again.'));
      }
    }
  }

  async function save() {
    try {
      await saveInviteQr(value, lifetime.signal);
    } catch {
      if (!lifetime.signal.aborted) report(t('That did not work. Try again.'));
    }
  }
</script>

<div class="iv-ticket">
  <div class="iv-qr">{@html qr}</div>
  <div class="iv-ticket-info">
    <strong>{title(board.game)}</strong>
    <p class="iv-note">{modeNote(ticket.mode)}</p>
    <label for="invite-link">{label}</label>
    {#if offline}
      <input id="invite-link" class="iv-local-code" dir="ltr" readonly {value}
        bind:this={field} onfocus={(event) => event.currentTarget.select()} />
    {:else}
      <textarea id="invite-link" dir="ltr" readonly spellcheck="false" {value}
        rows={ticket.mode === 'private' ? 3 : 2}
        bind:this={field} onfocus={(event) => event.currentTarget.select()}></textarea>
    {/if}
    <div class="iv-actions">
      <button id="invite-copy" type="button" class="iv-btn iv-primary" onclick={copy}>
        {offline ? t('Copy code') : t('Copy link')}
      </button>
      {#if !offline && typeof navigator !== 'undefined' && typeof navigator.share === 'function'}
        <button id="invite-share" type="button" class="iv-btn" onclick={share}>{t('Share…')}</button>
      {/if}
    </div>
    {#if ticket.mode === 'private'}
      <time class="iv-note" datetime={ticket.expiresAt}>{new Date(ticket.expiresAt).toLocaleString()}</time>
    {/if}
  </div>
</div>

<button id="invite-save" type="button" class="iv-btn iv-text" onclick={save}>{t('Save QR code')}</button>
{#if ticket.mode === 'private'}
  <button id="invite-revoke" type="button" class="iv-btn iv-text" onclick={revoke}>{t('Cancel invite')}</button>
{/if}
{#if offline}
  <p class="iv-note">{t('Use the same board on another device with the game installed.')}</p>
  <button id="invite-handoff" type="button" class="iv-btn iv-primary" onclick={handoff}>
    {t('Play on this device')}
  </button>
  {#if !IN_APP}
    <a class="iv-btn iv-text" href="/invite-cards.html" target="_blank" rel="noopener noreferrer">
      {t('Printable QR cards')} <span lang="en" dir="ltr">(English)</span>
    </a>
  {/if}
{:else if seededGame(board.game)}
  <button id="invite-handoff" type="button" class="iv-btn" onclick={handoff}>{t('Play the same board')}</button>
{/if}
