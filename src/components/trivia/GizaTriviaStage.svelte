<script>
  /**
   * src/components/trivia/GizaTriviaStage.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Escenario interactivo para testear y navegar la Card 1:1 IMAX (Fase 2) con
   * las 6 cartas reales del mazo de Guiza (3 Modo Identificación + 3 Modo Revelación).
   * En Fase 3 se amplía con el motor completo (SoundManager Howler, SummaryCard y
   * persistencia de rangos).
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import ImaxTriviaCard from './ImaxTriviaCard.svelte';

  /** @type {import('../../lib/trivia/schema').TriviaDeck} */
  export let deck;

  let currentIdx = 0;
  let totalScore = 0;
  /** @type {Record<string, { won: boolean; points: number }>} */
  let resultsByCard = {};

  $: cards = deck?.cards || [];
  $: activeCard = cards[currentIdx];

  function handleCardResolved(detail) {
    if (!resultsByCard[detail.cardId]) {
      totalScore += detail.points;
    } else {
      totalScore = totalScore - resultsByCard[detail.cardId].points + detail.points;
    }
    resultsByCard = {
      ...resultsByCard,
      [detail.cardId]: { won: detail.won, points: detail.points }
    };
  }

  function goToNextCard() {
    if (currentIdx < cards.length - 1) {
      currentIdx += 1;
    } else {
      currentIdx = 0;
    }
  }
</script>

<section class="w-full flex flex-col items-center gap-5">
  <!-- Barra de Navegación de Cartas + Puntaje Acumulado (M3 Tonal Surface) -->
  <div
    class="w-full max-w-150 rounded-full bg-[#1B1E26] border border-[#E6C38E]/15 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
  >
    <div class="flex items-center gap-1.5 overflow-x-auto">
      {#each cards as c, idx}
        {@const res = resultsByCard[c.id]}
        <button
          type="button"
          on:click={() => (currentIdx = idx)}
          class="px-3 py-1 rounded-full text-xs font-mono transition cursor-pointer flex items-center gap-1 {idx ===
          currentIdx
            ? 'bg-[#E6C38E] text-[#2B1F0E] font-bold shadow-xs'
            : res?.won
              ? 'bg-[#A3D9A5]/15 text-[#A3D9A5] border border-[#A3D9A5]/35'
              : res && !res.won
                ? 'bg-[#F2B8B5]/15 text-[#F2B8B5] border border-[#F2B8B5]/35'
                : 'bg-[#252A34] text-[#C9C5B8] hover:text-white'}"
        >
          <span>0{idx + 1}</span>
          <span class="hidden sm:inline">{c.mode === 'reveal_detail' ? '🔍' : '📐'}</span>
        </button>
      {/each}
    </div>

    <div class="flex items-center gap-2 pr-1">
      <span class="text-[11px] font-mono uppercase tracking-wider text-[#C9C5B8]">
        Acumulado:
      </span>
      <span class="px-3 py-0.5 rounded-full bg-[#252A34] border border-[#E6C38E]/30 text-xs font-mono font-bold text-[#E6C38E]">
        {totalScore} PTS
      </span>
    </div>
  </div>

  <!-- Card 1:1 IMAX -->
  {#if activeCard}
    <ImaxTriviaCard
      card={activeCard}
      cardIndex={currentIdx}
      totalCards={cards.length}
      isLastCard={currentIdx === cards.length - 1}
      onResolved={handleCardResolved}
      onNext={goToNextCard}
    />
  {/if}
</section>
