<script lang="ts">
  import { onDestroy } from 'svelte';
  import { t } from '../../../public/i18n.js';
  import { readInvitation } from '../../../public/invite-code.js';
  import { canScanInvite, scanInvite } from '../../../public/invite-qr.js';
  import type { Invitation } from './model.js';

  interface Props {
    open: (invite: Invitation) => void;
    report: (message: string) => void;
  }

  let { open, report }: Props = $props();
  let field: HTMLInputElement;
  let image = $state<HTMLInputElement>();
  let invalid = $state(false);
  let reading: AbortController | undefined;
  onDestroy(() => reading?.abort());

  function reset() {
    // Typing or choosing a second image supersedes an unfinished scan.
    reading?.abort();
    invalid = false;
    report('');
  }

  function accept(value: string) {
    reset();
    const invitation = readInvitation(value);
    if (!invitation) {
      invalid = true;
      field.focus();
      report(t('Invalid invite'));
      return;
    }
    field.value = '';
    open(invitation);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    accept(field.value);
  }

  function scan() {
    if (!image) return;
    const file = image.files?.[0];
    image.value = '';
    if (!file) return;
    reset();
    reading = new AbortController();
    scanInvite(file, reading.signal, accept, () => {
      field.focus();
      report(t('Enter the code instead.'));
    });
  }
</script>

<form class="iv-content" onsubmit={submit}>
  <label for="invite-input">{t('Paste a link or enter a code')}</label>
  <input id="invite-input" type="text" dir="ltr" maxlength="160" autocomplete="off" spellcheck="false"
    aria-invalid={invalid || undefined} aria-describedby="invite-status" bind:this={field} oninput={reset} />
  <button id="invite-open" type="submit" class="iv-btn iv-primary">{t('Open invite')}</button>
  {#if canScanInvite()}
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden bind:this={image} onchange={scan} />
    <button id="invite-scan" type="button" class="iv-btn" onclick={() => image?.click()}>
      {t('Choose a QR image')}
    </button>
  {/if}
  <p class="iv-note">{t('No player details are shared.')}</p>
</form>
