<script lang="ts">
  import { t } from '../../../public/i18n.js';
  import { pipFace } from '../../../public/scenes.js';
  import { gameBadge, sceneGames } from '../../../public/scene-games.js';
  import { cover } from '../../../public/arcade-art.js';
  import { seededGame } from '../../../public/invite-code.js';
  import { choices, choice, title } from './model.js';

  let { game, pick }: { game: string; pick?: (game: string) => void } = $props();

  // Share the exact illustrations rendered by the game shelf.
  function illustrate(host: HTMLElement) {
    const scene = sceneGames().find(item => item.id === game);
    host.replaceChildren(seededGame(game) ? cover(game) : gameBadge(scene?.id ?? 'life'));
  }
</script>

<div class="iv-board">
  {#if game === 'pip' || game === 'games'}
    <div class="iv-art" aria-hidden="true">
      <span class="iv-ghost">{@html pipFace('', '#fff8e9')}</span>
    </div>
  {:else}
    <div class="iv-art" aria-hidden="true" {@attach illustrate}></div>
  {/if}
  <div class="iv-info">
    {#if pick}
      <label for="invite-game">{t('Choose a game')}</label>
      <select id="invite-game" value={game} onchange={(e) => pick?.(e.currentTarget.value)}>
        {#each choices as id (id)}
          <option value={id}>{choice(id)}</option>
        {/each}
      </select>
    {:else}
      <strong>{title(game)}</strong>
    {/if}
  </div>
</div>
