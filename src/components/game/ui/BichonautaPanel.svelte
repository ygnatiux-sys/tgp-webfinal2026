<script>
  /**
   * BichonautaPanel.svelte
   * ----------------------
   * Panel lateral/inferior que muestra el retrato del personaje activo
   * con su sprite real transparente y su nombre de expresión animado con GSAP.
   */
  import { onMount } from 'svelte';

  export let character = 'llama';
  export let expression = 'alegria';
  export let expressionIndex = 0;
  export let expressionLabel = 'Alegría';
  export let showFullBody = false;

  /** Paletas de color por personaje */
  const PALETTES = {
    llama:       { primary: '#E8D5B0', accent: '#1ABC9C' },
    carpincho:   { primary: '#8B6914', accent: '#D4A853' },
    quirquincho: { primary: '#B0A090', accent: '#D4A853' },
    ballena:     { primary: '#1A1A2E', accent: '#FF69B4' },
    pinguino:    { primary: '#1C1C1C', accent: '#5BC8D4' },
    tucan:       { primary: '#1A1A1A', accent: '#FF6B00' },
  };

  const EMOJI = {
    llama: '🦙', carpincho: '🦫', quirquincho: '🦔',
    ballena: '🐋', pinguino: '🐧', tucan: '🦜',
  };

  $: palette = PALETTES[character] ?? PALETTES['llama'];
  $: emoji   = EMOJI[character]   ?? '🦙';
  $: spriteSrc = `/game/characters/${character}/${character}-expr-${expressionIndex}-${expression}.png`;
  $: fullSrc   = `/game/characters/${character}/${character}-full.png`;

  let panelEl;
  let imageLoaded = false;

  async function animateIn() {
    if (!panelEl) return;
    const { gsap } = await import('gsap');
    gsap.fromTo(
      panelEl,
      { scale: 0.88, opacity: 0.6, y: 12 },
      {
        scale: 1,
        opacity: 1,
        y: 0,
        duration: 0.4,
        ease: 'back.out(1.8)',
      }
    );
  }

  onMount(() => { animateIn(); });

  $: if (expression || character) {
    imageLoaded = false;
    animateIn();
  }
</script>

<div
  class="bichonauta-panel"
  bind:this={panelEl}
  style="--color-primary: {palette.primary}; --color-accent: {palette.accent};"
>
  <div class="panel-portrait">
    {#if showFullBody}
      <img
        src={fullSrc}
        alt="{character} cuerpo completo"
        class="portrait-img full-body"
        on:load={() => { imageLoaded = true; }}
      />
    {:else}
      <img
        src={spriteSrc}
        alt="{character} - {expressionLabel}"
        class="portrait-img"
        class:loaded={imageLoaded}
        on:load={() => { imageLoaded = true; }}
        on:error={() => { imageLoaded = false; }}
      />
      {#if !imageLoaded}
        <span class="portrait-emoji">{emoji}</span>
      {/if}
    {/if}
  </div>

  <div class="panel-info">
    <p class="character-name">
      {character.charAt(0).toUpperCase() + character.slice(1)}
    </p>
    <p class="expression-label">{expressionLabel}</p>
  </div>
</div>

<style>
  .bichonauta-panel {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    background: rgba(18, 18, 30, 0.75);
    border: 2px solid var(--color-accent);
    border-radius: 20px;
    padding: 0.65rem 1.1rem;
    min-width: 200px;
    backdrop-filter: blur(12px);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
    transition: border-color 0.3s ease;
  }

  .panel-portrait {
    position: relative;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-primary) 30%, #1a1a2e);
    border: 2px solid var(--color-accent);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
  }

  .portrait-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.25s ease, transform 0.25s ease;
  }

  .portrait-img.loaded {
    opacity: 1;
  }

  .portrait-img.full-body {
    object-fit: contain;
    opacity: 1;
  }

  .portrait-emoji {
    font-size: 2rem;
    position: absolute;
  }

  .panel-info {
    display: flex;
    flex-direction: column;
  }

  .character-name {
    font-weight: 800;
    font-size: 1rem;
    color: #fff;
    margin: 0;
    letter-spacing: -0.01em;
  }

  .expression-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--color-accent);
    margin: 0.15rem 0 0;
  }
</style>
