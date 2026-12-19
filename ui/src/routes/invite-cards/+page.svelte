<script lang="ts">
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Pip’s games · Six offline invitations</title>
  <link rel="stylesheet" href="./invite-cards.css" />
</svelte:head>

<main lang="en">
  <header class="intro">
    <a href="/#invite" rel="external">← Back to invitations</a>
    <h1>Pip’s offline invitations</h1>
    <p>Print this page on A4 paper or save it as a PDF. Anyone with a code can open that activity in the installed game.</p>
  </header>
  <div class="sheet">
    {#each data.cards as card (card.game)}
      <article class={card.game} aria-labelledby={card.game}>
        <header>
          <div>
            <small>Pip’s games / Offline</small>
            <h2 id={card.game}>{card.name}</h2>
          </div>
          <!-- Both SVGs are generated locally from the fixed activity list. -->
          <span class="picture" aria-hidden="true">{@html card.picture}</span>
        </header>
        <div class="challenge">
          <div class="qr">{@html card.qr}</div>
          <div>
            <strong>{card.greeting}</strong>
            <p>{card.hint}</p>
            <code dir="ltr">{card.code}</code>
          </div>
        </div>
        <footer>
          <b>Open the updated web app</b>
          <strong>Invite → Join a game</strong>
          Type the code or paste it from a QR reader.
        </footer>
      </article>
    {/each}
  </div>
</main>
