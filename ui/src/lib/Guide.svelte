<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../../../public/i18n.js';
  import { PIP_FAQ } from '../../../public/pip-chat.js';
  import { PIP_GAME_TIPS } from '../../../public/pip-game-tips.js';
  import { seededGame } from '../../../public/invite-code.js';

  let { tips, showTips, play }: {
    tips: boolean; showTips: () => void; play: (game: string) => void;
  } = $props();

  let answer = $state(PIP_FAQ[0].answer);
  let speech = $state<HTMLDivElement>();

  async function respond(text: string) {
    answer = text;
    await tick();
    speech?.scrollIntoView({ block: 'nearest' });
  }
</script>

{#if tips}
  <div class="iv-tips" lang="en" dir="ltr">
    <small class="iv-note">English</small>
    {#each PIP_GAME_TIPS as item (item.id)}
      {@const game = item.id.split('-')[1]}
      <details>
        <summary>{item.question}</summary>
        <p>{item.answer}</p>
        {#if seededGame(game)}
          <button type="button" class="iv-btn" onclick={() => play(game)}>{t('Play')}</button>
        {/if}
      </details>
    {/each}
  </div>
{:else}
  <div class="iv-speech" role="status" bind:this={speech}>{t(answer)}</div>
  {#each PIP_FAQ as item (item.question)}
    <button type="button" class="iv-btn" onclick={() => respond(item.answer)}>{t(item.question)}</button>
  {/each}
  <button type="button" class="iv-btn iv-primary" onclick={showTips}>{t('Pip’s game tips')}</button>
{/if}
