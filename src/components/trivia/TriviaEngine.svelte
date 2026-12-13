<script>
  /**
   * src/components/trivia/TriviaEngine.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Fase 3 — Motor de Gamificación en Svelte:
   * - Máquina de estados: 'intro' -> 'playing' -> 'revealed' -> 'summary'
   * - Filtro de modos: 'all' (6 cartas) | 'identify' (Modo 1) | 'reveal_detail' (Modo 2)
   * - Barra de avance continua, racha activa, mejor puntaje histórico y rango guardados
   *   en localStorage bajo la clave 'tgp_trivia_progress_v1'.
   * - Audio táctil Howler.js integrado vía SoundManager.ts con botón de mute persistente.
   * - Precarga en segundo plano de la siguiente fotografía Wikimedia (1280px).
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount } from 'svelte';
  import ImaxTriviaCard from './ImaxTriviaCard.svelte';
  import SummaryCard from './SummaryCard.svelte';
  import WikiCuratorModal from './WikiCuratorModal.svelte';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  /** @type {import('../../lib/trivia/schema').TriviaDeck} */
  export let deck;

  const STORAGE_KEY = 'tgp_trivia_progress_v1';
  const CURATED_DECK_KEY = 'tgp_trivia_curated_deck_v1';

  /** @type {import('../../lib/trivia/schema').TriviaDeck} */
  let liveDeck = deck;
  let showCuratorModal = false;

  /** @type {'intro' | 'playing' | 'revealed' | 'summary'} */
  let phase = 'playing';
  /** @type {'all' | 'identify' | 'reveal_detail'} */
  let modeFilter = 'all';

  let currentIdx = 0;
  let totalScore = 0;
  let currentStreak = 0;
  let maxStreak = 0;
  let bestScore = 0;
  let lastUnlockedRank = 'Observador del Desierto';
  let isMuted = false;

  /** @type {Record<string, { won: boolean; points: number; hintsUsed: number; attemptsUsed: number }>} */
  let resultsByCard = {};

  $: allCards = liveDeck?.cards || [];
  $: filteredCards =
    modeFilter === 'all' ? allCards : allCards.filter((c) => c.mode === modeFilter);
  $: activeCard = filteredCards[currentIdx] || filteredCards[0];
  $: resolvedCount = filteredCards.filter((c) => Boolean(resultsByCard[c.id])).length;
  $: progressPct =
    filteredCards.length > 0 ? Math.round((resolvedCount / filteredCards.length) * 100) : 0;

  // Precargar en segundo plano la imagen de la siguiente carta para evitar parpadeos en Zoom 2.8x
  $: if (typeof window !== 'undefined' && filteredCards[currentIdx + 1]?.imageUrl) {
    const preloadImg = new Image();
    preloadImg.referrerPolicy = 'no-referrer';
    preloadImg.src = filteredCards[currentIdx + 1].imageUrl;
  }

  function computeRankTitle(score, maxScore) {
    const ratio = maxScore > 0 ? score / maxScore : 0;
    if (ratio >= 0.72) return 'Egiptólogo de Campo';
    if (ratio >= 0.4) return 'Agrimensor Real';
    return 'Observador del Desierto';
  }

  function loadPersistedProgress() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.bestScore === 'number') bestScore = parsed.bestScore;
      if (typeof parsed.maxStreak === 'number') maxStreak = parsed.maxStreak;
      if (typeof parsed.lastUnlockedRank === 'string') {
        lastUnlockedRank = parsed.lastUnlockedRank;
      }
      if (parsed.resultsByCard && typeof parsed.resultsByCard === 'object') {
        resultsByCard = parsed.resultsByCard;
        totalScore = Object.values(resultsByCard).reduce(
          (acc, r) => acc + (Number(r?.points) || 0),
          0
        );
      }
    } catch {
      // Ignorar errores de parseo
    }
  }

  function savePersistedProgress() {
    if (typeof window === 'undefined') return;
    try {
      const maxPossible = allCards.length * 300;
      if (totalScore > bestScore) bestScore = totalScore;
      lastUnlockedRank = computeRankTitle(bestScore, maxPossible);
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          deckId: deck?.deckId || 'giza-plateau-pilot',
          bestScore,
          maxStreak,
          lastUnlockedRank,
          resultsByCard,
          updatedAt: new Date().toISOString()
        })
      );
    } catch {
      // Ignorar cuota
    }
  }

  function handleSoundEvent(type) {
    playTriviaSound(type);
  }

  function handleMuteToggle() {
    isMuted = toggleTriviaMuted();
  }

  function handleCardResolved(detail) {
    phase = 'revealed';

    const prev = resultsByCard[detail.cardId];
    const prevPts = prev ? prev.points : 0;
    totalScore = totalScore - prevPts + detail.points;

    if (detail.won) {
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }

    resultsByCard = {
      ...resultsByCard,
      [detail.cardId]: {
        won: detail.won,
        points: detail.points,
        hintsUsed: detail.hintsUsed,
        attemptsUsed: detail.attemptsUsed
      }
    };

    savePersistedProgress();
  }

  function handleNextCard() {
    if (currentIdx < filteredCards.length - 1) {
      currentIdx += 1;
      phase = resultsByCard[filteredCards[currentIdx]?.id] ? 'revealed' : 'playing';
    } else {
      phase = 'summary';
      playTriviaSound('fanfare');
    }
  }

  function selectCardPill(idx) {
    playTriviaSound('click');
    currentIdx = idx;
    phase = resultsByCard[filteredCards[idx]?.id] ? 'revealed' : 'playing';
  }

  function setModeFilter(nextMode) {
    playTriviaSound('click');
    modeFilter = nextMode;
    currentIdx = 0;
    phase = 'playing';
  }

  function replayDeck(targetMode = modeFilter) {
    playTriviaSound('flip');
    modeFilter = targetMode;
    currentIdx = 0;
    totalScore = 0;
    currentStreak = 0;
    resultsByCard = {};
    phase = 'playing';
    savePersistedProgress();
  }

  function handleUpdateCuratedDeck(nextDeck) {
    liveDeck = nextDeck;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CURATED_DECK_KEY, JSON.stringify(nextDeck));
      } catch {
        // Ignorar
      }
    }
  }

  function handleResetOriginalDeck() {
    liveDeck = deck;
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(CURATED_DECK_KEY);
      } catch {
        // Ignorar
      }
    }
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadPersistedProgress();
    try {
      const savedDeck = localStorage.getItem(CURATED_DECK_KEY);
      if (savedDeck) {
        const parsed = JSON.parse(savedDeck);
        if (Array.isArray(parsed?.cards) && parsed.cards.length > 0) {
          liveDeck = parsed;
        }
      }
    } catch {
      // Ignorar
    }
  });
</script>

<section class="w-full max-w-150 mx-auto flex flex-col items-center gap-4">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- BARRA SUPERIOR DE PROGRESIÓN, MODOS, RACHA Y AUDIO (M3 DARK SURFACE)   -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[24px] bg-[#1B1E26] border border-[#E6C38E]/15 p-3.5 sm:p-4 flex flex-col gap-3 shadow-lg"
  >
    <!-- Fila 1: Filtro de Modo (Mazo Completo / Modo 1 / Modo 2) + Audio + Resumen -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="inline-flex items-center gap-1 p-1 rounded-full bg-[#111318] border border-white/8">
        <button
          type="button"
          on:click={() => setModeFilter('all')}
          class="px-3 py-1 rounded-full text-[11px] font-mono transition cursor-pointer {modeFilter ===
          'all'
            ? 'bg-[#E6C38E] text-[#2B1F0E] font-bold'
            : 'text-[#C9C5B8] hover:text-white'}"
        >
          Mazo (6)
        </button>
        <button
          type="button"
          on:click={() => setModeFilter('identify')}
          class="px-3 py-1 rounded-full text-[11px] font-mono transition cursor-pointer {modeFilter ===
          'identify'
            ? 'bg-[#E6C38E] text-[#2B1F0E] font-bold'
            : 'text-[#C9C5B8] hover:text-white'}"
        >
          📐 Modo 1 (3)
        </button>
        <button
          type="button"
          on:click={() => setModeFilter('reveal_detail')}
          class="px-3 py-1 rounded-full text-[11px] font-mono transition cursor-pointer {modeFilter ===
          'reveal_detail'
            ? 'bg-[#E6C38E] text-[#2B1F0E] font-bold'
            : 'text-[#C9C5B8] hover:text-white'}"
        >
          🔍 Modo 2 · Cumbre (3)
        </button>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          on:click={handleMuteToggle}
          aria-pressed={isMuted}
          class="px-3 py-1.5 rounded-full bg-[#252A34] hover:bg-[#2F3542] border border-white/10 text-xs font-mono text-[#F3F0EA] cursor-pointer transition flex items-center gap-1.5"
        >
          <span>{isMuted ? '🔇' : '🔊'}</span>
          <span class="hidden sm:inline">{isMuted ? 'Silencio' : 'Sonido'}</span>
        </button>

        <button
          type="button"
          on:click={() => {
            playTriviaSound('click');
            showCuratorModal = true;
          }}
          class="px-3 py-1.5 rounded-full bg-[#252A34] hover:bg-[#2F3542] border border-[#E6C38E]/35 text-xs font-mono font-semibold text-[#F4E4C1] cursor-pointer transition flex items-center gap-1"
          title="Abrir Workbench Modo Curador (Wikimedia Commons & Focal Point)"
        >
          <span>🛠️</span>
          <span>Modo Curador (Wiki)</span>
        </button>

        <button
          type="button"
          on:click={() => {
            playTriviaSound('click');
            phase = phase === 'summary' ? 'playing' : 'summary';
          }}
          class="px-3 py-1.5 rounded-full bg-[#252A34] hover:bg-[#2F3542] border border-[#E6C38E]/25 text-xs font-mono font-semibold text-[#E6C38E] cursor-pointer transition"
        >
          {phase === 'summary' ? '← Volver a Cartas' : '🏆 Rango'}
        </button>
      </div>
    </div>

    <!-- Fila 2: Barra continua de avance + Racha + Puntaje Vivo -->
    <div class="flex items-center gap-3">
      <div class="flex-1 h-2 rounded-full bg-[#111318] overflow-hidden border border-white/8">
        <div
          class="h-full rounded-full bg-linear-to-r from-[#E6C38E] to-[#A3D9A5] transition-all duration-500 ease-out"
          style={`width: ${progressPct}%;`}
        ></div>
      </div>

      <div class="shrink-0 flex items-center gap-2 text-xs font-mono">
        {#if currentStreak > 0}
          <span
            class="px-2.5 py-0.5 rounded-full bg-[#E6C38E]/15 border border-[#E6C38E]/40 text-[#F4E4C1] font-bold"
            title="Racha de aciertos consecutivos"
          >
            🔥 {currentStreak}
          </span>
        {/if}
        <span
          class="px-3 py-0.5 rounded-full bg-[#252A34] border border-[#E6C38E]/30 font-extrabold text-[#E6C38E]"
        >
          {totalScore} PTS
        </span>
      </div>
    </div>

    <!-- Fila 3: Píldoras de Navegación por Carta -->
    {#if phase !== 'summary'}
      <div class="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
        <div class="flex items-center gap-1.5 overflow-x-auto">
          {#each filteredCards as c, idx}
            {@const res = resultsByCard[c.id]}
            <button
              type="button"
              on:click={() => selectCardPill(idx)}
              class="px-3 py-1 rounded-full text-xs font-mono transition cursor-pointer flex items-center gap-1 {idx ===
              currentIdx
                ? 'bg-[#E6C38E] text-[#2B1F0E] font-bold shadow-xs'
                : res?.won
                  ? 'bg-[#A3D9A5]/15 text-[#A3D9A5] border border-[#A3D9A5]/35'
                  : res && !res.won
                    ? 'bg-[#F2B8B5]/15 text-[#F2B8B5] border border-[#F2B8B5]/35'
                    : 'bg-[#252A34] text-[#C9C5B8] hover:text-white'}"
            >
              <span>{res?.won ? '✓' : res ? '✕' : `0${idx + 1}`}</span>
              <span class="hidden sm:inline">{c.mode === 'reveal_detail' ? '🔍' : '📐'}</span>
            </button>
          {/each}
        </div>

        <button
          type="button"
          on:click={() => replayDeck(modeFilter)}
          title="Reiniciar progreso del mazo actual"
          class="text-[11px] font-mono text-[#C9C5B8] hover:text-[#F2B8B5] cursor-pointer transition px-2 py-0.5"
        >
          ↺ Reiniciar
        </button>
      </div>
    {/if}
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- CUERPO ACTIVO: CARD 1:1 IMAX O PANTALLA DE RANGO FINAL                 -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  {#if phase === 'summary'}
    <SummaryCard
      cards={filteredCards}
      {resultsByCard}
      {totalScore}
      {bestScore}
      {maxStreak}
      onReplay={() => replayDeck(modeFilter)}
      onChangeMode={(m) => replayDeck(m)}
      onInspectCard={(idx) => selectCardPill(idx)}
    />
  {:else if activeCard}
    <ImaxTriviaCard
      card={activeCard}
      cardIndex={currentIdx}
      totalCards={filteredCards.length}
      isLastCard={currentIdx === filteredCards.length - 1}
      onResolved={handleCardResolved}
      onNext={handleNextCard}
      onSound={handleSoundEvent}
    />
  {/if}
  {#if showCuratorModal}
    <WikiCuratorModal
      deck={liveDeck}
      initialCardIndex={currentIdx}
      onClose={() => (showCuratorModal = false)}
      onUpdateDeck={handleUpdateCuratedDeck}
      onResetOriginalDeck={handleResetOriginalDeck}
    />
  {/if}
</section>
