<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { IN_APP } from '../../../public/config.js';
  import { t } from '../../../public/i18n.js';
  import { safePlayerNumber } from '../../../public/handle.js';
  import { modeNote, type Board, type InviteOptions, type PrivateStep, type PrivateTicket } from './model.js';
  import Banner from './Banner.svelte';

  interface Props {
    step: PrivateStep;
    board: Board;
    options: InviteOptions;
    report: (message: string) => void;
    created: (ticket: PrivateTicket) => void;
    accepted: (board: Board) => void;
    cancel: () => void;
    cancelled: () => void;
  }

  let { step, board, options, report, created, accepted, cancel, cancelled }: Props = $props();

  // Every screen has its own lifetime. Back, player changes and unmount all
  // abort the operation. Only the game host has access to a session token.
  const lifetime = new AbortController();
  const api = untrack(() => options.client(lifetime.signal));
  onDestroy(() => lifetime.abort());

  const code = $derived(step.kind === 'private' ? step.code : null);
  const player = $derived(options.playerNumber);
  let busy = $state(false);
  let expired = $state(false);
  let invalid = $state(false);
  let field = $state<HTMLInputElement>();

  async function request<T>(run: () => Promise<T>, apply: (result: T) => void) {
    if (busy) return;
    busy = true;
    report(t('Loading…'));
    try {
      const result = await run();
      if (!lifetime.signal.aborted) apply(result);
    } catch (error) {
      if (lifetime.signal.aborted) return;
      const status = error && typeof error === 'object' && 'status' in error ? error.status : null;
      if (status === 401 || !options.client(lifetime.signal)) {
        expired = true;
        report(t('Sign in to use private invites.'));
      } else {
        report(status === 404 ? t('This invite expired, was cancelled or is for another player.') :
          t('That did not work. Try again.'));
      }
    } finally {
      busy = false;
    }
  }

  function create(event: SubmitEvent) {
    event.preventDefault();
    if (!api || busy || !field) return;
    const recipient = safePlayerNumber(field.value.trim());
    if (!recipient || recipient === player) {
      invalid = true;
      field.focus();
      report(t('Enter a different player number.'));
      return;
    }
    invalid = false;
    void request(() => api.create(board, recipient), result => created({ mode: 'private', ...result }));
  }

  function accept() {
    const id = code;
    if (api && id) void request(() => api.accept(id), accepted);
  }

  function revoke() {
    if (!api || step.kind !== 'cancel') return;
    const id = step.previous?.code;
    void request(() => api.revoke(id), cancelled);
  }
</script>

{#if step.kind === 'private'}
  {#if code}
    <p class="iv-note">{t('This invite opens a private game.')}</p>
  {:else}
    <Banner game={board.game} />
  {/if}
{/if}
<p class="iv-note">{modeNote('private')}</p>
{#if IN_APP}
  <p class="iv-note">{t('For private invites, open gameoflife.digital in your browser.')}</p>
{:else if !api || !player || expired}
  {#if !expired}<p class="iv-note">{t('Sign in to use private invites.')}</p>{/if}
  {#if options.unlocked}
    <button type="button" class="iv-btn iv-primary" onclick={() => options.signIn(code, 'login', board)}>
      {t('Sign in')}
    </button>
  {/if}
  <button type="button" class="iv-btn" class:iv-primary={!options.unlocked}
    onclick={() => options.signIn(code, 'switch', board)}>{t('Choose player')}</button>
  {#if !options.unlocked}
    <button type="button" class="iv-btn" onclick={() => options.signIn(code, 'new', board)}>{t('New player')}</button>
  {/if}
{:else if step.kind === 'cancel'}
  <button type="button" class="iv-btn iv-danger" id="invite-confirm" disabled={busy} onclick={revoke}>
    {t('Cancel invite')}
  </button>
{:else if code}
  <button type="button" class="iv-btn iv-primary" id="invite-accept" disabled={busy} onclick={accept}>
    {t('Open invite')}
  </button>
  <button type="button" class="iv-btn" id="invite-switch" disabled={busy}
    onclick={() => options.signIn(code, 'switch', board)}>{t('Choose player')}</button>
{:else}
  <form class="iv-content" onsubmit={create} aria-busy={busy}>
    <label for="invite-recipient">{t('Enter your friend’s player number.')}</label>
    <input id="invite-recipient" type="text" autocomplete="off" maxlength="13" placeholder="0_000000"
      dir="ltr" spellcheck="false" aria-invalid={invalid || undefined} aria-describedby="invite-status"
      disabled={busy} bind:this={field} oninput={() => { invalid = false; report(''); }} />
    <p class="iv-note">{t('New invites replace your previous private invite.')}</p>
    <button type="submit" class="iv-btn iv-primary" id="invite-create" disabled={busy}>{t('Create invite')}</button>
    <p class="iv-note">{t('Player number')} · <bdi>{player}</bdi></p>
    <button type="button" class="iv-btn iv-text" id="invite-revoke" disabled={busy} onclick={cancel}>
      {t('Cancel invite')}
    </button>
  </form>
{/if}
