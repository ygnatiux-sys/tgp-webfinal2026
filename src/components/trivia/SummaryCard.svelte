<script>
  /**
   * src/components/trivia/SummaryCard.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Fase 3 — Pantalla de Celebración y Rango Final Arqueológico.
   * - Dispara canvas-confetti en paleta arena/oro (#E6C38E, #F4E4C1, #A3D9A5) si >= 60%
   * - Calcula rango (Observador del Desierto / Agrimensor Real / Egiptólogo de Campo)
   * - Muestra puntaje total, precisión, racha máxima, pistas usadas y desglose por carta.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount } from 'svelte';
  import confetti from 'canvas-confetti';

  /** @type {import('../../lib/trivia/schema').TriviaCard[]} */
  export let cards = [];
  /** @type {Record<string, { won: boolean; points: number; hintsUsed: number; attemptsUsed: number }>} */
  export let resultsByCard = {};
  export let totalScore = 0;
  export let bestScore = 0;
  export let maxStreak = 0;
  export let onReplay = undefined;
  export let onChangeMode = undefined;
  export let onInspectCard = undefined;

  $: maxPossibleScore = cards.length * 300;
  $: wonCount = cards.filter((c) => resultsByCard[c.id]?.won).length;
  $: accuracyPct = cards.length > 0 ? Math.round((wonCount / cards.length) * 100) : 0;
  $: totalHintsUsed = cards.reduce((acc, c) => acc + (resultsByCard[c.id]?.hintsUsed || 0), 0);
  $: scoreRatio = maxPossibleScore > 0 ? totalScore / maxPossibleScore : 0;

  $: rankInfo = (() => {
    if (scoreRatio >= 0.72) {
      return {
        title: 'Egiptólogo de Campo',
        subtitle: 'Maestro del Piramidión y la Cantería Megalítica',
        badge: 'RANGO SUPREMO · IV DINASTÍA',
        desc: 'Dominás tanto la topografía general de la meseta de Guiza como los detalles constructivos de revestimiento calizo de Tura y los pilares monolíticos del Osireion.'
      };
    }
    if (scoreRatio >= 0.4) {
      return {
        title: 'Agrimensor Real (Topógrafo de Guiza)',
        subtitle: 'Cartógrafo de Ejes Procesionales y Calzadas',
        badge: 'RANGO AVANZADO · Cuerda Anudada',
        desc: 'Reconocés las siluetas principales de Keops, Kefrén y Micerinos con solvencia. Afinar el ojo en los encuadres cerrados sin pistas te llevará al rango de Egiptólogo.'
      };
    }
    return {
      title: 'Observador del Desierto (Viajero del Nilo)',
      subtitle: 'Primera Expedición a la Meseta Occidental',
      badge: 'RANGO INICIAL · Reconocimiento',
      desc: 'Completaste tu primer relevamiento visual de Guiza. Revisá las fichas del Reverso Editorial y volvé a intentar los recortes de cumbre en Modo 2.'
    };
  })();

  function fireGoldenConfetti() {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const colors = ['#E6C38E', '#F4E4C1', '#A3D9A5', '#C9C5B8'];
    confetti({
      particleCount: 55,
      angle: 60,
      spread: 62,
      origin: { x: 0.1, y: 0.65 },
      colors
    });
    confetti({
      particleCount: 55,
      angle: 120,
      spread: 62,
      origin: { x: 0.9, y: 0.65 },
      colors
    });
  }

  onMount(() => {
    if (accuracyPct >= 60) {
      fireGoldenConfetti();
    }
  });
</script>

<div
  class="w-full max-w-150 mx-auto rounded-[28px] bg-[#1B1E26] border border-[#E6C38E]/25 p-6 sm:p-8 shadow-[0_24px_60px_rgba(0,0,0,0.5)] flex flex-col items-center text-center gap-6"
>
  <!-- Emblema SVG de Rango -->
  <div class="flex flex-col items-center gap-2">
    <img
      src="/trivia/svg/rank-badge.svg"
      alt="Insignia de Rango"
      class="w-22 h-22 drop-shadow-[0_8px_20px_rgba(230,195,142,0.25)]"
    />
    <span
      class="px-3.5 py-1 rounded-full bg-[#252A34] border border-[#E6C38E]/35 text-[11px] font-mono font-bold uppercase tracking-widest text-[#E6C38E]"
    >
      {rankInfo.badge}
    </span>
    <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F4E4C1] mt-1">
      {rankInfo.title}
    </h2>
    <p class="text-xs font-mono text-[#C9C5B8]">{rankInfo.subtitle}</p>
    <p class="text-xs sm:text-sm text-[#E5E2DC]/85 max-w-md leading-relaxed mt-1">
      {rankInfo.desc}
    </p>
  </div>

  <!-- Métricas Clave en Tarjetas M3 Tonal -->
  <div class="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5">
    <div class="rounded-2xl bg-[#252A34] border border-[#E6C38E]/15 p-3 flex flex-col items-center">
      <span class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]">Puntaje</span>
      <span class="text-xl font-mono font-extrabold text-[#E6C38E] mt-0.5">{totalScore}</span>
      <span class="text-[10px] font-mono text-white/45">de {maxPossibleScore} PTS</span>
    </div>

    <div class="rounded-2xl bg-[#252A34] border border-[#E6C38E]/15 p-3 flex flex-col items-center">
      <span class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]">Precisión</span>
      <span
        class="text-xl font-mono font-extrabold mt-0.5 {accuracyPct >= 60
          ? 'text-[#A3D9A5]'
          : 'text-[#F2B8B5]'}"
      >
        {accuracyPct}%
      </span>
      <span class="text-[10px] font-mono text-white/45">{wonCount} / {cards.length} cartas</span>
    </div>

    <div class="rounded-2xl bg-[#252A34] border border-[#E6C38E]/15 p-3 flex flex-col items-center">
      <span class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]">Racha Máx.</span>
      <span class="text-xl font-mono font-extrabold text-[#F4E4C1] mt-0.5">🔥 {maxStreak}</span>
      <span class="text-[10px] font-mono text-white/45">aciertos seguidos</span>
    </div>

    <div class="rounded-2xl bg-[#252A34] border border-[#E6C38E]/15 p-3 flex flex-col items-center">
      <span class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]">Récord</span>
      <span class="text-xl font-mono font-extrabold text-[#E6C38E] mt-0.5">{bestScore}</span>
      <span class="text-[10px] font-mono text-white/45">{totalHintsUsed} pistas usadas</span>
    </div>
  </div>

  <!-- Desglose de las Cartas Jugadas -->
  <div class="w-full text-left flex flex-col gap-2">
    <div class="text-[11px] font-mono uppercase tracking-widest text-[#C9C5B8] px-1">
      Bitácora de Relevamiento ({cards.length} Cartas)
    </div>
    <div class="grid grid-cols-1 gap-2">
      {#each cards as c, idx}
        {@const res = resultsByCard[c.id]}
        <button
          type="button"
          on:click={() => onInspectCard && onInspectCard(idx)}
          class="w-full px-3.5 py-2.5 rounded-2xl bg-[#252A34]/80 hover:bg-[#252A34] border border-white/8 hover:border-[#E6C38E]/35 flex items-center justify-between gap-3 transition cursor-pointer text-left"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="shrink-0 w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold {res?.won
                ? 'bg-[#A3D9A5]/20 text-[#A3D9A5]'
                : 'bg-[#F2B8B5]/20 text-[#F2B8B5]'}"
            >
              {res?.won ? '✓' : '✕'}
            </span>
            <div class="truncate">
              <div class="text-xs font-sans font-bold text-white truncate">
                0{idx + 1} · {c.title}
              </div>
              <div class="text-[11px] font-mono text-[#C9C5B8] truncate">
                {c.options[c.correctIndex]}
              </div>
            </div>
          </div>

          <div class="shrink-0 flex items-center gap-2">
            <span class="text-xs font-mono font-bold text-[#E6C38E]">
              +{res?.points || 0} PTS
            </span>
            <span class="text-xs text-white/40">↗</span>
          </div>
        </button>
      {/each}
    </div>
  </div>

  <!-- Acciones de Rejuego y Cambio de Modo -->
  <div class="w-full flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-white/10">
    <button
      type="button"
      on:click={() => onReplay && onReplay()}
      class="px-6 py-3 rounded-full bg-[#E6C38E] hover:bg-[#F4E4C1] text-[#2B1F0E] text-xs sm:text-sm font-sans font-bold tracking-wide cursor-pointer transition shadow-md"
    >
      ↻ Rejugar Expedición
    </button>

    {#if onChangeMode}
      <button
        type="button"
        on:click={() => onChangeMode('reveal_detail')}
        class="px-4 py-2.5 rounded-full bg-[#252A34] hover:bg-[#2F3542] text-[#E6C38E] border border-[#E6C38E]/30 text-xs font-mono font-semibold cursor-pointer transition"
      >
        🔍 Solo Modo 2 (Revelación 2.8x)
      </button>
      <button
        type="button"
        on:click={() => onChangeMode('identify')}
        class="px-4 py-2.5 rounded-full bg-[#252A34] hover:bg-[#2F3542] text-[#C9C5B8] border border-white/15 text-xs font-mono font-semibold cursor-pointer transition"
      >
        📐 Solo Modo 1 (Identificación)
      </button>
    {/if}
  </div>
</div>
