<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../../../public/i18n.js';
  import { modes, modeTitle, modeNote, type Mode } from './model.js';
  import Banner from './Banner.svelte';
  import Glyph from './Glyph.svelte';

  interface Props {
    game: string;
    pick: (game: string) => void;
    choose: (mode: Mode) => void;
    tips: () => void;
  }

  let { game, pick, choose, tips }: Props = $props();

  async function sharePip() {
    pick('pip');
    await tick();
    document.getElementById('invite-game')?.focus();
  }
</script>

<Banner {game} {pick} />
{#each modes as mode (mode)}
  <button type="button" class="iv-btn iv-mode" data-invite-mode={mode} onclick={() => choose(mode)}>
    <Glyph icon={mode} />
    <span class="iv-desc"><strong>{modeTitle(mode)}</strong><span>{modeNote(mode)}</span></span>
    <span class="iv-forward" aria-hidden="true">›</span>
  </button>
{/each}
<div class="iv-actions">
  <a class="iv-btn iv-text" href="#games">{t('Pip’s games')}</a>
  <button type="button" class="iv-btn iv-text" id="invite-pip" onclick={sharePip}>{t('Share Pip')}</button>
  <button type="button" class="iv-btn iv-text" onclick={tips}>{t('Pip’s game tips')}</button>
</div>
