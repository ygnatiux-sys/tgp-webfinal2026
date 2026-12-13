<script>
  /**
   * src/components/trivia/ImaxTriviaCard.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Fase 2 — Diseño "Material You Dark Friendly" + Card 1:1 IMAX
   * - Paleta tonal M3 Dark (#111318 / #1B1E26 / #252A34) + Oro Arena Guiza (#E6C38E)
   * - Lienzo fotográfico 1:1 (max-w-150 / 600px, rounded-[28px]) con scrim inferior sutil
   * - Modo 1 ('identify'): foto completa con sutil efecto Ken Burns
   * - Modo 2 ('reveal_detail'): zoom progresivo GSAP (2.8x -> 1.8x -> 1.25x) centrado en focalPoint
   * - Giro 3D (rotateY 180deg) en 2 capas separadas al Reverso Editorial con atribución Wikimedia
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount } from 'svelte';
  import gsap from 'gsap';

  /** @type {import('../../lib/trivia/schema').TriviaCard} */
  export let card;
  export let cardIndex = 0;
  export let totalCards = 6;
  export let isLastCard = false;

  /** Callbacks opcionales para conectar con TriviaEngine en Fase 3 */
  export let onResolved = undefined;
  export let onNext = undefined;
  export let onSound = undefined;

  let rotorEl;
  let photoEl;
  /** @type {Record<number, HTMLButtonElement>} */
  let optionBtns = {};

  let hintsUsed = 0;
  let attemptsLeft = 2;
  /** @type {number[]} */
  let disabledOptions = [];
  /** @type {number | null} */
  let selectedCorrectOption = null;
  let isFlipped = false;
  let isResolved = false;
  let didWin = false;
  let earnedPoints = 0;
  let activeCardId = '';

  const LETTERS = ['A', 'B', 'C', 'D'];

  $: maxAttempts = card?.maxAttempts || 2;
  $: isDetailMode = card?.mode === 'reveal_detail';
  $: currentZoom = isDetailMode
    ? card?.zoomSteps?.[Math.min(hintsUsed, 2)] ?? 2.8
    : 1;

  // Cálculo vivo de puntos en juego según Modo, Pistas e Intento actual
  $: basePointsAfterHints = isDetailMode
    ? hintsUsed === 0
      ? 300
      : hintsUsed === 1
        ? 200
        : 100
    : Math.max(100, 300 - hintsUsed * 50);

  $: attemptMultiplier = attemptsLeft === maxAttempts ? 1 : 0.5;
  $: livePoints = Math.round(basePointsAfterHints * attemptMultiplier);

  $: nextHintCostLabel = (() => {
    if (hintsUsed >= 2 || isResolved) return 'Sin más pistas';
    const nextStep = hintsUsed + 1;
    if (isDetailMode) {
      const targetZoom = card?.zoomSteps?.[nextStep] ?? 1.25;
      return `Pedir Pista ${nextStep} · -100 PTS (Abre zoom a ${targetZoom}x)`;
    }
    return `Pedir Pista ${nextStep} · -50 PTS`;
  })();

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function applyPhotoZoom(animate = true) {
    if (!photoEl || !card) return;
    gsap.killTweensOf(photoEl);
    const origin = `${card.focalPoint?.x ?? 50}% ${card.focalPoint?.y ?? 50}%`;

    if (card.mode === 'identify') {
      gsap.set(photoEl, { scale: 1, transformOrigin: '50% 50%' });
      if (!prefersReducedMotion()) {
        gsap.to(photoEl, {
          scale: 1.055,
          duration: 14,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut'
        });
      }
      return;
    }

    const targetScale = card.zoomSteps?.[Math.min(hintsUsed, 2)] ?? 2.8;
    if (!animate || prefersReducedMotion()) {
      gsap.set(photoEl, { scale: targetScale, transformOrigin: origin });
    } else {
      gsap.to(photoEl, {
        scale: targetScale,
        transformOrigin: origin,
        duration: 0.75,
        ease: 'power3.out'
      });
    }
  }

  function animateFlip(toBack) {
    isFlipped = toBack;
    if (!rotorEl) return;
    if (prefersReducedMotion()) {
      gsap.set(rotorEl, { rotateY: toBack ? 180 : 0 });
      return;
    }
    gsap.to(rotorEl, {
      rotateY: toBack ? 180 : 0,
      duration: 0.72,
      ease: 'power3.inOut'
    });
  }

  export function resetCardState() {
    hintsUsed = 0;
    attemptsLeft = card?.maxAttempts || 2;
    disabledOptions = [];
    selectedCorrectOption = null;
    isResolved = false;
    didWin = false;
    earnedPoints = 0;
    isFlipped = false;
    if (rotorEl) {
      gsap.killTweensOf(rotorEl);
      gsap.set(rotorEl, { rotateY: 0 });
    }
    applyPhotoZoom(false);
  }

  $: if (card && card.id !== activeCardId) {
    activeCardId = card.id;
    resetCardState();
  }

  function requestHint() {
    if (hintsUsed >= 2 || isResolved) return;
    hintsUsed += 1;
    if (onSound) onSound('hint');
    applyPhotoZoom(true);
  }

  function selectOption(idx) {
    if (isResolved || disabledOptions.includes(idx)) return;

    const isCorrect = idx === card.correctIndex;
    if (isCorrect) {
      selectedCorrectOption = idx;
      isResolved = true;
      didWin = true;
      earnedPoints = livePoints;
      if (onSound) onSound('correct');
      if (onResolved) {
        onResolved({
          cardId: card.id,
          won: true,
          points: earnedPoints,
          hintsUsed,
          attemptsUsed: maxAttempts - attemptsLeft + 1
        });
      }
      setTimeout(() => animateFlip(true), 360);
    } else {
      disabledOptions = [...disabledOptions, idx];
      attemptsLeft = Math.max(0, attemptsLeft - 1);
      if (onSound) onSound('wrong');

      const btn = optionBtns[idx];
      if (btn && !prefersReducedMotion()) {
        gsap.fromTo(
          btn,
          { x: 0 },
          {
            keyframes: [{ x: -8 }, { x: 8 }, { x: -6 }, { x: 6 }, { x: 0 }],
            duration: 0.38,
            ease: 'power2.inOut'
          }
        );
      }

      if (attemptsLeft === 0) {
        isResolved = true;
        didWin = false;
        earnedPoints = 0;
        if (onResolved) {
          onResolved({
            cardId: card.id,
            won: false,
            points: 0,
            hintsUsed,
            attemptsUsed: maxAttempts
          });
        }
        setTimeout(() => animateFlip(true), 520);
      }
    }
  }

  function handleNextClick() {
    if (onSound) onSound('flip');
    if (onNext) onNext();
  }

  function toggleManualFlip() {
    if (!isResolved) return;
    if (onSound) onSound('flip');
    animateFlip(!isFlipped);
  }

  onMount(() => {
    applyPhotoZoom(false);
  });
</script>

<div class="m3-trivia-scope w-full max-w-150 mx-auto flex flex-col gap-4 select-none">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- CARD PRINCIPAL 1:1 IMAX STYLE (PERSPECTIVA 3D EN 2 CAPAS SEPARADAS)     -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div class="imax-perspective-stage relative w-full aspect-square">
    <div bind:this={rotorEl} class="imax-3d-rotor relative w-full h-full">
      <!-- ─────────────────────────────────────────────────────────────────── -->
      <!-- CARA FRONTAL (LIENZO FOTOGRÁFICO 1:1 LIMPIO + SCRIM INFERIOR)      -->
      <!-- ─────────────────────────────────────────────────────────────────── -->
      <div
        class="imax-face imax-face-front absolute inset-0 rounded-[28px] overflow-hidden bg-(--m3-surface-card) border border-(--m3-border-tonal) shadow-[0_20px_50px_rgba(0,0,0,0.45)] {isFlipped
          ? 'pointer-events-none'
          : 'pointer-events-auto'}"
      >
        <!-- Fotografía Wikimedia 1280px con zoom progresivo o Ken Burns -->
        <div class="relative w-full h-full overflow-hidden bg-(--m3-surface-base)">
          <img
            bind:this={photoEl}
            src={card.imageUrl}
            alt={card.title}
            referrerpolicy="no-referrer"
            class="w-full h-full object-cover will-change-transform"
          />

          <!-- Retícula sutil de Punto Focal en Modo 2 (Revelación de Cumbre/Detalle) -->
          {#if isDetailMode}
            <div
              class="pointer-events-none absolute bottom-24 right-4 z-15 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111318]/75 backdrop-blur-md border border-(--m3-border-tonal) text-[11px] font-mono text-(--m3-primary-gold)"
            >
              <img src="/trivia/svg/focal-marker.svg" alt="" class="w-3.5 h-3.5" />
              <span>ZOOM {currentZoom}x</span>
            </div>
          {/if}
        </div>

        <!-- TOP BAR FLOTANTE: Izquierda (Progreso + Modo) | Derecha (Intentos + Puntos) -->
        <div class="absolute top-3.5 inset-x-3.5 z-20 flex items-start justify-between gap-2 pointer-events-none">
          <!-- Arriba a la izquierda: Pill con progreso y etiqueta de modo -->
          <div class="flex flex-wrap items-center gap-1.5">
            <span
              class="px-3 py-1 rounded-full bg-[#111318]/80 backdrop-blur-md border border-(--m3-border-tonal) text-xs font-mono font-semibold text-[#F4E4C1] tracking-wide"
            >
              Carta {cardIndex + 1} / {totalCards}
            </span>
            <span
              class="px-3 py-1 rounded-full backdrop-blur-md border text-[11px] font-mono font-semibold uppercase tracking-wider {isDetailMode
                ? 'bg-[#2B1F0E]/85 border-[#E6C38E]/45 text-[#E6C38E]'
                : 'bg-[#1B1E26]/85 border-white/15 text-[#C9C5B8]'}"
            >
              {isDetailMode ? '🔍 Revelación de Cumbre' : '📐 Identificación'}
            </span>
          </div>

          <!-- Arriba a la derecha: Indicador visual de intentos (attempt-token.svg) + Puntaje vivo -->
          <div class="flex items-center gap-1.5">
            <div
              class="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111318]/80 backdrop-blur-md border border-(--m3-border-tonal)"
              title={`Intentos restantes: ${attemptsLeft} de ${maxAttempts}`}
            >
              {#each Array(maxAttempts) as _, i}
                <img
                  src="/trivia/svg/attempt-token.svg"
                  alt="Intento"
                  class="w-4 h-4 transition-all duration-300 {i < attemptsLeft
                    ? 'opacity-100 scale-100'
                    : 'opacity-25 grayscale scale-75'}"
                />
              {/each}
            </div>

            <span
              class="px-3 py-1 rounded-full bg-(--m3-primary-gold) text-(--m3-on-primary) text-xs font-mono font-extrabold tracking-wider shadow-sm"
            >
              {livePoints} PTS
            </span>
          </div>
        </div>

        <!-- SCRIM INFERIOR SUTIL: Ancla título sans-serif y pregunta abajo a la izquierda -->
        <div
          class="imax-bottom-scrim pointer-events-none absolute inset-x-0 bottom-0 z-15 pt-20 pb-5 px-5 sm:px-6 flex flex-col justify-end"
        >
          <div class="flex items-center gap-2 mb-1">
            <span class="text-[10px] font-mono uppercase tracking-[0.2em] text-(--m3-primary-gold)">
              Dificultad {'★'.repeat(card.difficulty)}{'☆'.repeat(3 - card.difficulty)}
            </span>
            <span class="text-white/30">•</span>
            <span class="text-[11px] font-mono text-(--m3-secondary-limestone)">
              {card.license}
            </span>
          </div>

          <h2 class="text-xl sm:text-2xl font-sans font-bold text-white tracking-tight leading-snug">
            {card.title}
          </h2>
          <p class="mt-1 text-xs sm:text-sm font-sans text-[#E5E2DC]/95 leading-relaxed line-clamp-3">
            {card.question}
          </p>
        </div>
      </div>

      <!-- ─────────────────────────────────────────────────────────────────── -->
      <!-- CARA POSTERIOR / REVERSO EDITORIAL (GIRO 3D rotateY 180deg)        -->
      <!-- ─────────────────────────────────────────────────────────────────── -->
      <div
        class="imax-face imax-face-back absolute inset-0 rounded-[28px] overflow-hidden bg-(--m3-surface-card) border border-(--m3-border-tonal) shadow-[0_20px_50px_rgba(0,0,0,0.55)] p-5 sm:p-6 flex flex-col justify-between {isFlipped
          ? 'pointer-events-auto'
          : 'pointer-events-none'}"
      >
        <!-- Cabecera del Reverso Editorial -->
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            {#if didWin}
              <span
                class="px-3 py-1 rounded-full bg-[#A3D9A5]/15 border border-[#A3D9A5]/45 text-[#A3D9A5] text-xs font-mono font-bold"
              >
                ✓ Acierto · +{earnedPoints} PTS
              </span>
            {:else}
              <span
                class="px-3 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/45 text-[#F2B8B5] text-xs font-mono font-bold"
              >
                ✕ Sin intentos · 0 PTS
              </span>
            {/if}
            <span class="text-xs font-mono text-(--m3-secondary-limestone)">
              Carta {cardIndex + 1} / {totalCards}
            </span>
          </div>

          <button
            type="button"
            on:click={toggleManualFlip}
            class="px-3 py-1 rounded-full bg-(--m3-surface-high) hover:bg-white/10 text-(--m3-secondary-limestone) text-xs font-mono cursor-pointer transition"
          >
            ↺ Ver foto frontal
          </button>
        </div>

        <!-- Miniatura completa sin recorte + atribución oficial de Wikimedia -->
        <div class="my-2.5 flex flex-col gap-2.5">
          <div class="relative w-full h-40 sm:h-48 rounded-2xl overflow-hidden bg-(--m3-surface-base) border border-white/10">
            <img
              src={card.imageUrl}
              alt={card.title}
              referrerpolicy="no-referrer"
              class="w-full h-full object-cover"
            />
            <div
              class="absolute bottom-2 inset-x-2 px-2.5 py-1 rounded-lg bg-[#111318]/85 backdrop-blur-xs text-[10px] font-mono text-(--m3-secondary-limestone) truncate"
              title={`${card.wikiCredit} (${card.license})`}
            >
              📷 {card.wikiCredit} · {card.license}
            </div>
          </div>

          <!-- Respuesta correcta confirmada -->
          <div class="px-3.5 py-2 rounded-2xl bg-(--m3-surface-high) border border-(--m3-border-tonal)">
            <div class="text-[10px] font-mono uppercase tracking-widest text-(--m3-primary-gold)">
              Respuesta Verificada
            </div>
            <div class="text-sm sm:text-base font-sans font-bold text-white">
              {card.options[card.correctIndex]}
            </div>
          </div>

          <!-- Micro-ficha Editorial de 3–4 líneas -->
          <div class="px-4 py-3 rounded-2xl bg-[#111318]/65 border border-white/8">
            <div class="text-[10px] font-mono uppercase tracking-widest text-(--m3-secondary-limestone) mb-1">
              Ficha Epistémica · Reverso Editorial
            </div>
            <p class="text-xs sm:text-sm font-sans text-[#E5E2DC]/90 leading-relaxed">
              {card.editorialBack}
            </p>
          </div>
        </div>

        <!-- Pie del Reverso: Botón Siguiente Carta -->
        <div class="flex items-center justify-between pt-2 border-t border-white/10">
          <span class="text-[11px] font-mono text-(--m3-secondary-limestone)">
            {hintsUsed} {hintsUsed === 1 ? 'pista usada' : 'pistas usadas'}
          </span>

          <button
            type="button"
            on:click={handleNextClick}
            class="px-5 py-2.5 rounded-full bg-(--m3-primary-gold) hover:bg-[#F4E4C1] text-(--m3-on-primary) text-xs sm:text-sm font-sans font-bold tracking-wide cursor-pointer transition shadow-md flex items-center gap-2"
          >
            <span>{isLastCard ? 'Ver Rango Final' : 'Siguiente Carta'}</span>
            <span>→</span>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- PANEL DE PISTAS PROGRESIVAS Y OPCIONES INTERACTIVAS DEBAJO DE LA CARD  -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="rounded-[24px] bg-(--m3-surface-card) border border-(--m3-border-tonal) p-4 sm:p-5 flex flex-col gap-3.5"
  >
    <!-- Barra de Pistas Progresivas + Toggle al Reverso si ya respondió -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        on:click={requestHint}
        disabled={hintsUsed >= 2 || isResolved}
        class="px-4 py-2 rounded-full text-xs font-mono font-semibold transition flex items-center gap-2 {hintsUsed >=
          2 || isResolved
          ? 'bg-(--m3-surface-high) text-white/35 border border-white/8 cursor-not-allowed'
          : 'bg-(--m3-surface-high) hover:bg-[#2F3542] text-(--m3-primary-gold) border border-(--m3-border-tonal) cursor-pointer'}"
      >
        <span>💡</span>
        <span>{nextHintCostLabel}</span>
      </button>

      {#if isResolved}
        <button
          type="button"
          on:click={toggleManualFlip}
          class="px-3.5 py-2 rounded-full bg-(--m3-primary-gold)/15 hover:bg-(--m3-primary-gold)/25 border border-(--m3-primary-gold)/40 text-(--m3-primary-gold) text-xs font-mono font-semibold cursor-pointer transition"
        >
          {isFlipped ? '🖼️ Ver Fotografía 1:1' : '📖 Ver Reverso Editorial'}
        </button>
      {:else}
        <span class="text-[11px] font-mono text-(--m3-secondary-limestone)">
          {attemptsLeft} {attemptsLeft === 1 ? 'chance disponible' : 'chances disponibles'}
        </span>
      {/if}
    </div>

    <!-- Pistas Desbloqueadas -->
    {#if hintsUsed > 0}
      <div class="flex flex-col gap-2">
        {#each card.hints.slice(0, hintsUsed) as hintText, hIdx}
          <div
            class="px-3.5 py-2.5 rounded-2xl bg-(--m3-surface-high) border border-(--m3-border-tonal) text-xs text-[#E5E2DC] flex items-start gap-2.5"
          >
            <span
              class="shrink-0 px-2 py-0.5 rounded-full bg-(--m3-primary-gold)/20 text-(--m3-primary-gold) font-mono text-[10px] font-bold"
            >
              PISTA {hIdx + 1}
            </span>
            <p class="leading-relaxed">{hintText}</p>
          </div>
        {/each}
      </div>
    {/if}

    <!-- Opciones Interactivas (Píldoras M3 rounded-full) -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
      {#each card.options as optionText, idx}
        {@const isWrong = disabledOptions.includes(idx)}
        {@const isRight =
          selectedCorrectOption === idx || (isResolved && idx === card.correctIndex)}
        <button
          type="button"
          bind:this={optionBtns[idx]}
          disabled={isResolved || isWrong}
          on:click={() => selectOption(idx)}
          class="group w-full px-4 py-3 rounded-full border text-left text-xs sm:text-sm font-sans font-medium transition-all flex items-center gap-3 {isRight
            ? 'bg-[#A3D9A5]/20 border-[#A3D9A5] text-[#A3D9A5] font-bold'
            : isWrong
              ? 'bg-[#F2B8B5]/12 border-[#F2B8B5]/45 text-[#F2B8B5]/70 line-through cursor-not-allowed'
              : 'bg-(--m3-surface-high) hover:bg-[#2E3440] border-white/10 hover:border-(--m3-primary-gold)/60 text-[#F3F0EA] cursor-pointer'}"
        >
          <span
            class="shrink-0 w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold transition-colors {isRight
              ? 'bg-[#A3D9A5] text-[#111318]'
              : isWrong
                ? 'bg-[#F2B8B5]/25 text-[#F2B8B5]'
                : 'bg-[#111318]/70 text-(--m3-primary-gold) group-hover:bg-(--m3-primary-gold) group-hover:text-(--m3-on-primary)'}"
          >
            {isRight ? '✓' : isWrong ? '✕' : LETTERS[idx]}
          </span>
          <span class="leading-snug">{optionText}</span>
        </button>
      {/each}
    </div>
  </div>
</div>

<style>
  .m3-trivia-scope {
    --m3-surface-base: #111318;
    --m3-surface-card: #1b1e26;
    --m3-surface-high: #252a34;
    --m3-primary-gold: #e6c38e;
    --m3-on-primary: #2b1f0e;
    --m3-secondary-limestone: #c9c5b8;
    --m3-success-tonal: #a3d9a5;
    --m3-error-tonal: #f2b8b5;
    --m3-border-tonal: rgba(230, 195, 142, 0.14);
  }

  .imax-perspective-stage {
    perspective: 1400px;
  }

  .imax-3d-rotor {
    transform-style: preserve-3d;
  }

  .imax-face {
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .imax-face-back {
    transform: rotateY(180deg);
  }

  .imax-bottom-scrim {
    background: linear-gradient(
      to top,
      rgba(17, 19, 24, 0.92) 0%,
      rgba(17, 19, 24, 0.58) 28%,
      transparent 52%
    );
  }
</style>
