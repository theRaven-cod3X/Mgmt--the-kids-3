<script lang="ts">
  import type { Mode } from './model.js';
  let { icon }: { icon: Mode | 'scan' } = $props();
</script>

<span class="iv-mark" aria-hidden="true">
  <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor"
    stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    {#if icon === 'public'}
      <circle cx="16" cy="16" r="13"/><ellipse cx="16" cy="16" rx="6" ry="13"/><path d="M4 12h24M4 20h24"/>
    {:else if icon === 'private'}
      <rect x="5" y="13" width="22" height="16" rx="5"/><path d="M10 13V9a6 6 0 0 1 12 0v4M16 20v3"/><circle cx="16" cy="20" r="1"/>
    {:else if icon === 'offline'}
      <rect x="2" y="4" width="12" height="21" rx="3"/><rect x="18" y="7" width="12" height="21" rx="3"/>
      <path d="M7 21h2M23 24h2M6 13l1.5 2L11 11m11 5h4m-2-2v4"/>
    {:else}
      <path d="M3 11V4h7M22 4h7v7M29 21v7h-7M10 28H3v-7M1 16h30"/><rect x="9" y="9" width="4" height="3"/>
      <path d="M20 9h3v3m-12 8v3h3m5-3v3h4"/>
    {/if}
  </svg>
</span>
