<script>
  /**
   * FichaDesbloqueada.svelte
   * ------------------------
   * Tarjeta modal que se activa automáticamente cuando el jugador
   * acierta la comida del Bichonauta en la cinta transportadora.
   *
   * Escucha eventos 'tgp:food_unlocked' del EventBus y anima
   * la revelación con GSAP (elastic.out).
   */
  import { onMount } from 'svelte';

  export let visible = false;
  export let foodId = '';
  export let foodName = 'Alimento';
  export let curiosity = '';
  export let originYear = '';
  export let country = [];

  let cardEl;

  async function animateReveal() {
    if (!cardEl) return;
    const { gsap } = await import('gsap');
    gsap.fromTo(
      cardEl,
      { scale: 0.6, opacity: 0, y: 30, rotation: -3 },
      {
        scale: 1,
        opacity: 1,
        y: 0,
        rotation: 0,
        duration: 0.55,
        ease: 'elastic.out(1, 0.6)',
      }
    );
  }

  async function animateHide() {
    if (!cardEl) {
      visible = false;
      return;
    }
    const { gsap } = await import('gsap');
    await gsap.to(cardEl, {
      scale: 0.85,
      opacity: 0,
      y: 20,
      duration: 0.22,
      ease: 'power2.in',
    });
    visible = false;
  }

  function handleClose() {
    animateHide();
  }

  onMount(() => {
    // Escuchar el evento de comida desbloqueada emitido por ConveyorScene
    const handleUnlock = (e) => {
      const data = e.detail;
      if (!data) return;

      foodId = data.id || '';
      foodName = data.name || 'Alimento';
      curiosity = data.curiosity || 'Dato histórico de este cultivo o plato autóctono.';
      originYear = data.originYear || '';
      country = data.country || [];
      visible = true;

      // Animar en el siguiente frame una vez montado el DOM
      setTimeout(() => {
        animateReveal();
      }, 20);
    };

    window.addEventListener('tgp:food_unlocked', handleUnlock);
    return () => {
      window.removeEventListener('tgp:food_unlocked', handleUnlock);
    };
  });
</script>

{#if visible}
  <div
    class="ficha-overlay"
    on:click={handleClose}
    role="button"
    tabindex="0"
    on:keydown={(e) => e.key === 'Escape' && handleClose()}
  >
    <div
      class="ficha-card"
      bind:this={cardEl}
      on:click|stopPropagation
      role="dialog"
      aria-label="Ficha cultural desbloqueada: {foodName}"
    >
      <div class="ficha-header">
        <span class="ficha-badge">✦ ¡NUEVO TESORO DESBLOQUEADO! ✦</span>
        <button class="ficha-close" on:click={handleClose} aria-label="Cerrar">✕</button>
      </div>

      <div class="ficha-body">
        <div class="ficha-icon-wrapper">
          <div class="ficha-halo"></div>
          <span class="ficha-icon">🍲</span>
        </div>

        <h3 class="ficha-title">{foodName}</h3>

        <div class="ficha-meta">
          {#if originYear}
            <span class="meta-tag">📅 {originYear}</span>
          {/if}
          {#if country.length > 0}
            <span class="meta-tag">🌎 {country.join(' · ')}</span>
          {/if}
        </div>

        <p class="ficha-curiosity">{curiosity}</p>
      </div>

      <div class="ficha-footer">
        <button class="ficha-cta" on:click={handleClose}>
          ¡Continuar Juego! →
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .ficha-overlay {
    position: fixed;
    inset: 0;
    background: rgba(5, 5, 15, 0.75);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: 1.25rem;
  }

  .ficha-card {
    background: linear-gradient(145deg, #18182c, #121224);
    border: 2px solid #1abc9c;
    border-radius: 24px;
    padding: 1.75rem;
    max-width: 380px;
    width: 100%;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65), 0 0 32px rgba(26, 188, 156, 0.25);
    color: #fff;
    text-align: center;
  }

  .ficha-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1.25rem;
  }

  .ficha-badge {
    background: rgba(26, 188, 156, 0.2);
    color: #1abc9c;
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    padding: 0.35rem 0.85rem;
    border-radius: 20px;
    border: 1px solid rgba(26, 188, 156, 0.4);
    font-family: monospace;
  }

  .ficha-close {
    background: rgba(255, 255, 255, 0.08);
    border: none;
    font-size: 1rem;
    cursor: pointer;
    color: #8b8ba7;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
  }

  .ficha-close:hover {
    background: rgba(255, 255, 255, 0.2);
    color: #fff;
  }

  .ficha-icon-wrapper {
    position: relative;
    width: 80px;
    height: 80px;
    margin: 0 auto 1rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ficha-halo {
    position: absolute;
    inset: -6px;
    background: radial-gradient(circle, rgba(26, 188, 156, 0.3) 0%, transparent 70%);
    border-radius: 50%;
    animation: pulse 2s infinite ease-in-out;
  }

  .ficha-icon {
    font-size: 3.5rem;
    position: relative;
    z-index: 1;
  }

  .ficha-title {
    font-size: 1.4rem;
    font-weight: 900;
    margin: 0 0 0.5rem;
    color: #ffffff;
    letter-spacing: -0.01em;
  }

  .ficha-meta {
    display: flex;
    gap: 0.5rem;
    justify-content: center;
    margin-bottom: 1rem;
  }

  .meta-tag {
    font-size: 0.72rem;
    background: rgba(255, 255, 255, 0.06);
    color: #f39c12;
    padding: 0.25rem 0.65rem;
    border-radius: 8px;
    font-weight: 600;
  }

  .ficha-curiosity {
    font-size: 0.9rem;
    line-height: 1.6;
    color: #b5b5ce;
    margin-bottom: 1.5rem;
    text-align: left;
    background: rgba(0, 0, 0, 0.25);
    padding: 0.85rem 1rem;
    border-radius: 12px;
    border-left: 3px solid #1abc9c;
  }

  .ficha-cta {
    background: linear-gradient(135deg, #1abc9c, #16a085);
    color: #ffffff;
    border: none;
    border-radius: 14px;
    padding: 0.85rem 2rem;
    font-weight: 800;
    font-size: 0.95rem;
    cursor: pointer;
    width: 100%;
    box-shadow: 0 8px 24px rgba(26, 188, 156, 0.35);
    transition: transform 0.15s ease, filter 0.15s ease;
  }

  .ficha-cta:hover {
    transform: translateY(-2px);
    filter: brightness(1.1);
  }

  @keyframes pulse {
    0%, 100% { transform: scale(1); opacity: 0.6; }
    50% { transform: scale(1.2); opacity: 1; }
  }
</style>
