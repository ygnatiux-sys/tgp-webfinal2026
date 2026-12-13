<script>
  /**
   * src/components/trivia/GizaMinimalEngineV2_0.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * VERSIÓN 2.0 (Bug-Fixed + Inmersión Full Bleed) · Sin tocar el original V2.
   * Correcciones internas aplicadas sobre GizaMinimalEngineV2:
   * 1. Race condition de `setTimeout`: `questionAdvanceTimeout`, `editorialRevealTimeout`,
   *    `deltaTimeout`, `toastTimeout` y `copyTimeout` se guardan y cancelan limpiamente
   *    en `resetGame()` y `onDestroy()`, evitando saltos o aperturas tardías tras reiniciar.
   * 2. Limpieza de tweens GSAP en `onDestroy()`.
   * 3. Atajos de teclado `[1]-[4]` para responder opciones y `[Esc]` para salir de Full Bleed.
   * 4. Gadget de Inmersión Profunda: Botón `⛶ Pantalla Completa (Full Bleed)` + botón
   *    flotante `✕ Salir de Pantalla Completa [ESC]`.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import gsap from 'gsap';
  import confetti from 'canvas-confetti';
  import WikiCuratorModal from './WikiCuratorModal.svelte';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  /** @type {any} */
  export let v2Data = {};
  /** @type {any} */
  export let legacyDeckForCurator = null;

  const TOTAL_SLABS = 9;
  const LETTERS = ['A', 'B', 'C', 'D'];

  let stageContainerEl;
  let isFullBleed = false;

  // Estado de visibilidad de Modo Curador (?curador=1 o ?editor=1)
  let isCuratorAllowed = false;
  let showCuratorModal = false;

  // Fotografía monumental activa
  let activeImageUrl = v2Data?.monumentalImage?.imageUrl || '';
  let activeWikiCredit = v2Data?.monumentalImage?.wikiCredit || '';
  let activeLicense = v2Data?.monumentalImage?.license || 'CC BY-SA 4.0';

  /** @type {boolean[]} */
  let slabsRevealed = Array(TOTAL_SLABS).fill(false);
  /** @type {number[]} */
  let revealedHistory = [];
  /** @type {number | null} */
  let highlightedSlab = null;
  /** @type {'normal' | 'pharaoh' | 'curse' | null} */
  let highlightKind = null;

  // Score + Odómetro GSAP
  let actualScore = 0;
  let displayScore = 0;
  const scoreProxy = { val: 0 };
  let scoreDeltaText = '';
  /** @type {'gain' | 'pharaoh' | 'loss' | ''} */
  let scoreDeltaType = '';

  // Timers rastreados para cancelación segura
  let deltaTimeout = null;
  let toastTimeout = null;
  let questionAdvanceTimeout = null;
  let editorialRevealTimeout = null;
  let copyTimeout = null;

  // Racha y contadores
  let noHintStreak = 0;
  let maxStreak = 0;
  let consecutiveErrors = 0;
  let totalAttempts = 0;
  let totalCorrect = 0;
  let hintsUsedTotal = 0;
  let isMuted = false;

  let questionQueue = [];
  let currentQuestion = null;
  let hintUsedOnCurrent = false;
  /** @type {number[]} */
  let eliminatedOptions = [];
  /** @type {number | null} */
  let selectedOption = null;
  /** @type {'idle' | 'correct' | 'wrong'} */
  let answerState = 'idle';
  /** @type {Record<number, HTMLButtonElement>} */
  let optionBtns = {};

  let modifierToast = '';
  /** @type {'pharaoh' | 'curse' | 'hint' | ''} */
  let modifierToastKind = '';

  let isBoardComplete = false;
  let showCleanPhotoAdmire = false;
  let showEditorialTreasure = false;
  let copyShareSuccess = false;

  $: revealedCount = slabsRevealed.filter(Boolean).length;
  $: progressPct = Math.round((revealedCount / TOTAL_SLABS) * 100);
  $: isStreakMultiplierActive = noHintStreak >= 2;
  $: accuracyPct = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 100;

  function clearPendingTimers() {
    if (deltaTimeout) {
      clearTimeout(deltaTimeout);
      deltaTimeout = null;
    }
    if (toastTimeout) {
      clearTimeout(toastTimeout);
      toastTimeout = null;
    }
    if (questionAdvanceTimeout) {
      clearTimeout(questionAdvanceTimeout);
      questionAdvanceTimeout = null;
    }
    if (editorialRevealTimeout) {
      clearTimeout(editorialRevealTimeout);
      editorialRevealTimeout = null;
    }
    if (copyTimeout) {
      clearTimeout(copyTimeout);
      copyTimeout = null;
    }
  }

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function animateScoreTo(target, deltaLabel = '', deltaKind = 'gain') {
    actualScore = Math.max(0, target);
    if (deltaLabel) {
      scoreDeltaText = deltaLabel;
      scoreDeltaType = deltaKind;
      if (deltaTimeout) clearTimeout(deltaTimeout);
      deltaTimeout = setTimeout(() => {
        scoreDeltaText = '';
      }, 1700);
    }

    if (prefersReducedMotion()) {
      scoreProxy.val = actualScore;
      displayScore = actualScore;
      return;
    }

    gsap.killTweensOf(scoreProxy);
    gsap.to(scoreProxy, {
      val: actualScore,
      duration: 0.6,
      ease: 'power2.out',
      onUpdate: () => {
        displayScore = Math.round(scoreProxy.val);
      }
    });
  }

  function triggerModifierToast(msg, kind) {
    modifierToast = msg;
    modifierToastKind = kind;
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      modifierToast = '';
    }, 2800);
  }

  function buildInitialQueue() {
    const base = Array.isArray(v2Data?.questions) ? [...v2Data.questions] : [];
    questionQueue = base;
    loadNextQuestion();
  }

  function loadNextQuestion() {
    hintUsedOnCurrent = false;
    eliminatedOptions = [];
    selectedOption = null;
    answerState = 'idle';

    if (questionQueue.length === 0) {
      questionQueue = Array.isArray(v2Data?.questions) ? [...v2Data.questions] : [];
    }
    currentQuestion = questionQueue[0] || null;
  }

  function uncoverOneSlab(random = false, kind = 'normal') {
    const closedIndices = [];
    slabsRevealed.forEach((rev, idx) => {
      if (!rev) closedIndices.push(idx);
    });
    if (closedIndices.length === 0) return -1;

    const chosenIdx = random
      ? closedIndices[Math.floor(Math.random() * closedIndices.length)]
      : closedIndices[0];

    slabsRevealed[chosenIdx] = true;
    slabsRevealed = [...slabsRevealed];
    revealedHistory = [...revealedHistory, chosenIdx];
    highlightedSlab = chosenIdx;
    highlightKind = kind;
    return chosenIdx;
  }

  function coverLastRevealedSlab() {
    if (revealedHistory.length === 0) return -1;
    const lastIdx = revealedHistory[revealedHistory.length - 1];
    revealedHistory = revealedHistory.slice(0, -1);
    slabsRevealed[lastIdx] = false;
    slabsRevealed = [...slabsRevealed];
    highlightedSlab = lastIdx;
    highlightKind = 'curse';
    return lastIdx;
  }

  function fireGoldenConfetti() {
    if (typeof window === 'undefined' || prefersReducedMotion()) return;
    const colors = ['#E5C158', '#F4E4C1', '#A3D9A5', '#FFFFFF'];
    confetti({
      particleCount: 65,
      angle: 60,
      spread: 65,
      origin: { x: 0.08, y: 0.65 },
      colors
    });
    confetti({
      particleCount: 65,
      angle: 120,
      spread: 65,
      origin: { x: 0.92, y: 0.65 },
      colors
    });
  }

  function checkBoardCompletion() {
    const count = slabsRevealed.filter(Boolean).length;
    if (count >= TOTAL_SLABS && !isBoardComplete) {
      isBoardComplete = true;
      showCleanPhotoAdmire = true;
      playTriviaSound('fanfare');
      fireGoldenConfetti();

      if (editorialRevealTimeout) clearTimeout(editorialRevealTimeout);
      editorialRevealTimeout = setTimeout(() => {
        showEditorialTreasure = true;
      }, 1500);
      return true;
    }
    return false;
  }

  function useScribeHint() {
    if (!currentQuestion || hintUsedOnCurrent || answerState !== 'idle' || isBoardComplete) return;

    hintUsedOnCurrent = true;
    hintsUsedTotal += 1;
    noHintStreak = 0;

    playTriviaSound('hint');
    animateScoreTo(Math.max(0, actualScore - 50), '-50 PTS', 'loss');

    const wrongIndices = currentQuestion.options
      .map((_, idx) => idx)
      .filter((idx) => idx !== currentQuestion.correctIndex);

    for (let i = wrongIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
    }
    eliminatedOptions = wrongIndices.slice(0, 2);
    triggerModifierToast('💡 PEAJE DEL ESCRIBA: -50 PTS · 2 opciones descartadas', 'hint');
  }

  function handleSelectOption(idx) {
    if (!currentQuestion || answerState !== 'idle' || eliminatedOptions.includes(idx) || isBoardComplete) {
      return;
    }

    selectedOption = idx;
    totalAttempts += 1;
    const isCorrect = idx === currentQuestion.correctIndex;

    if (isCorrect) {
      answerState = 'correct';
      totalCorrect += 1;
      consecutiveErrors = 0;

      if (!hintUsedOnCurrent) {
        noHintStreak += 1;
        if (noHintStreak > maxStreak) maxStreak = noHintStreak;
      } else {
        noHintStreak = 0;
      }

      const pharaohStrike = noHintStreak >= 2;
      const pointsEarned = pharaohStrike ? 200 : 100;

      uncoverOneSlab(false, 'normal');

      if (pharaohStrike) {
        playTriviaSound('fanfare');
        const bonusSlab = uncoverOneSlab(true, 'pharaoh');
        animateScoreTo(actualScore + pointsEarned, `+${pointsEarned} PTS ⚡`, 'pharaoh');
        if (bonusSlab !== -1) {
          triggerModifierToast('⚡ GOLPE DE FARAÓN: +1 Bloque Revelado (Racha x2)', 'pharaoh');
        } else {
          triggerModifierToast('⚡ GOLPE DE FARAÓN: Puntos x2 (+200 PTS)', 'pharaoh');
        }
      } else {
        playTriviaSound('correct');
        animateScoreTo(actualScore + pointsEarned, `+${pointsEarned} PTS`, 'gain');
      }

      questionQueue = questionQueue.slice(1);

      const completedNow = checkBoardCompletion();
      if (!completedNow) {
        if (questionAdvanceTimeout) clearTimeout(questionAdvanceTimeout);
        questionAdvanceTimeout = setTimeout(() => {
          loadNextQuestion();
        }, 720);
      }
    } else {
      answerState = 'wrong';
      noHintStreak = 0;
      consecutiveErrors += 1;
      playTriviaSound('wrong');

      const btn = optionBtns[idx];
      if (btn && !prefersReducedMotion()) {
        gsap.fromTo(
          btn,
          { x: 0 },
          {
            keyframes: [{ x: -9 }, { x: 9 }, { x: -6 }, { x: 6 }, { x: 0 }],
            duration: 0.4,
            ease: 'power2.inOut'
          }
        );
      }

      if (consecutiveErrors >= 2) {
        consecutiveErrors = 0;
        const coveredIdx = coverLastRevealedSlab();
        if (coveredIdx !== -1) {
          triggerModifierToast('⏳ MALDICIÓN DE ARENA: Se cubrió 1 bloque', 'curse');
        } else {
          triggerModifierToast('⏳ MALDICIÓN DE ARENA: 2 errores seguidos', 'curse');
        }
      }

      const failedQ = questionQueue[0];
      if (failedQ) {
        questionQueue = [...questionQueue.slice(1), failedQ];
      }

      if (questionAdvanceTimeout) clearTimeout(questionAdvanceTimeout);
      questionAdvanceTimeout = setTimeout(() => {
        loadNextQuestion();
      }, 950);
    }
  }

  function resetGame() {
    clearPendingTimers();
    playTriviaSound('flip');
    slabsRevealed = Array(TOTAL_SLABS).fill(false);
    revealedHistory = [];
    highlightedSlab = null;
    highlightKind = null;
    noHintStreak = 0;
    maxStreak = 0;
    consecutiveErrors = 0;
    totalAttempts = 0;
    totalCorrect = 0;
    hintsUsedTotal = 0;
    isBoardComplete = false;
    showCleanPhotoAdmire = false;
    showEditorialTreasure = false;
    modifierToast = '';
    scoreDeltaText = '';
    animateScoreTo(0);
    buildInitialQueue();
  }

  function handleMuteToggle() {
    isMuted = toggleTriviaMuted();
  }

  async function shareResult() {
    playTriviaSound('click');
    const summaryText = `🔺 TGP Culture & Heritage Trivia V2.0 • Meseta de Guiza\n🏛️ 9/9 Bloques Revelados · ${actualScore} PTS · Precisión ${accuracyPct}% · Racha Máx x${Math.max(1, maxStreak)}\nhttps://alternative.thegreatpuzzleproject.com/digitables/giza-trivia-v2-0/`;
    try {
      await navigator.clipboard.writeText(summaryText);
      copyShareSuccess = true;
      if (copyTimeout) clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => (copyShareSuccess = false), 2400);
    } catch {
      // Fallback
    }
  }

  function handleCuratorUpdate(updatedDeck) {
    const firstCard = updatedDeck?.cards?.[0];
    if (firstCard?.imageUrl) {
      activeImageUrl = firstCard.imageUrl;
      activeWikiCredit = firstCard.wikiCredit || activeWikiCredit;
      activeLicense = firstCard.license || activeLicense;
    }
  }

  function enterFullBleed() {
    isFullBleed = true;
    if (stageContainerEl && typeof stageContainerEl.requestFullscreen === 'function') {
      stageContainerEl.requestFullscreen().catch(() => {});
    }
  }

  function exitFullBleed() {
    isFullBleed = false;
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function handleFullscreenChange() {
    if (typeof document !== 'undefined' && !document.fullscreenElement) {
      isFullBleed = false;
    }
  }

  function handleKeyDown(e) {
    if (e.code === 'Escape') {
      if (showCuratorModal) showCuratorModal = false;
      else if (isFullBleed) exitFullBleed();
      return;
    }
    if (showCuratorModal || isBoardComplete) return;

    if (e.code === 'Digit1') handleSelectOption(0);
    else if (e.code === 'Digit2') handleSelectOption(1);
    else if (e.code === 'Digit3') handleSelectOption(2);
    else if (e.code === 'Digit4') handleSelectOption(3);
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      isCuratorAllowed = params.get('curador') === '1' || params.get('editor') === '1';
      window.addEventListener('keydown', handleKeyDown);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', handleFullscreenChange);
    }
    buildInitialQueue();
  });

  onDestroy(() => {
    clearPendingTimers();
    gsap.killTweensOf(scoreProxy);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }
  });
</script>

<div
  bind:this={stageContainerEl}
  class={isFullBleed
    ? 'fixed inset-0 z-50 w-screen h-screen bg-[#0D0E12] overflow-y-auto p-4 sm:p-6 flex flex-col items-center justify-center'
    : 'w-full'}
>
  {#if isFullBleed}
    <button
      type="button"
      on:click={exitFullBleed}
      class="fixed top-4 right-4 z-50 px-4 py-2 rounded-full bg-[#121212]/90 hover:bg-[#E5C158] border border-[#E5C158]/60 text-xs font-mono font-bold text-[#E5C158] hover:text-[#121212] backdrop-blur-md cursor-pointer transition shadow-2xl"
    >
      ✕ Salir de Pantalla Completa [ESC]
    </button>
  {/if}

  <section
    class="w-full {isFullBleed
      ? 'max-w-5xl'
      : 'max-w-145'} mx-auto flex flex-col items-center gap-4 select-none"
  >
    <!-- ═══════════════════════════════════════════════════════════════════════ -->
    <!-- ZONA 1: HEADER MINIMALISTA + HUD PROTAGONISTA + GADGET FULL BLEED       -->
    <!-- ═══════════════════════════════════════════════════════════════════════ -->
    <header class="w-full flex flex-col items-center gap-3">
      <div class="w-full flex flex-wrap items-center justify-between gap-2 px-1">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-[#E5C158] text-sm">🔺</span>
          <h1 class="text-base sm:text-lg font-serif font-bold text-[#F4E4C1] truncate">
            {v2Data.title} <span class="text-[11px] font-mono text-[#A3D9A5]">v2.0</span>
          </h1>
        </div>

        <div class="shrink-0 flex flex-wrap items-center gap-1.5">
          {#if isCuratorAllowed}
            <button
              type="button"
              on:click={() => (showCuratorModal = true)}
              class="px-2.5 py-1 rounded-full bg-[#1C1E24] hover:bg-[#262932] border border-[#E5C158]/40 text-[11px] font-mono text-[#E5C158] cursor-pointer transition"
            >
              🛠️ Curador Wiki
            </button>
          {/if}

          <button
            type="button"
            on:click={handleMuteToggle}
            aria-pressed={isMuted}
            title={isMuted ? 'Activar sonido' : 'Silenciar'}
            class="px-2.5 py-1 rounded-full bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-mono text-[#C9C5B8] hover:text-white cursor-pointer transition flex items-center gap-1"
          >
            <span>{isMuted ? '🔇' : '🔊'}</span>
          </button>

          <button
            type="button"
            on:click={resetGame}
            title="Reiniciar tablero"
            class="px-2.5 py-1 rounded-full bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-mono text-[#C9C5B8] hover:text-[#E5C158] cursor-pointer transition"
          >
            ↺ Reiniciar
          </button>

          <button
            type="button"
            on:click={() => (isFullBleed ? exitFullBleed() : enterFullBleed())}
            class="px-3 py-1 rounded-full bg-[#E5C158]/15 hover:bg-[#E5C158] border border-[#E5C158]/45 text-xs font-mono font-bold text-[#E5C158] hover:text-[#121212] cursor-pointer transition"
          >
            {isFullBleed ? '✕ Salir' : '⛶ Pantalla Completa'}
          </button>
        </div>
      </div>

      <!-- HUD Protagonista -->
      <div
        class="w-full rounded-[22px] bg-[#181A20] border transition-all duration-500 px-5 py-3.5 flex flex-col gap-2.5 {isStreakMultiplierActive
          ? 'border-[#E5C158] shadow-[0_0_32px_rgba(229,193,88,0.18)]'
          : 'border-[#E5C158]/20 shadow-[0_12px_30px_rgba(0,0,0,0.45)]'}"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-baseline gap-2.5">
            <div class="flex flex-col">
              <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#C9C5B8]/75">
                SCORE
              </span>
              <div class="flex items-baseline gap-2">
                <span
                  class="text-3xl sm:text-4xl font-mono font-extrabold tabular-nums tracking-tight text-[#E5C158]"
                >
                  {displayScore}
                </span>
                <span class="text-xs font-mono font-bold text-[#E5C158]/70">PTS</span>
              </div>
            </div>

            {#if scoreDeltaText}
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-mono font-extrabold animate-bounce {scoreDeltaType ===
                'loss'
                  ? 'bg-[#F2B8B5]/20 text-[#F2B8B5] border border-[#F2B8B5]/40'
                  : scoreDeltaType === 'pharaoh'
                    ? 'bg-[#E5C158] text-[#121212] shadow-md'
                    : 'bg-[#A3D9A5]/20 text-[#A3D9A5] border border-[#A3D9A5]/40'}"
              >
                {scoreDeltaText}
              </span>
            {/if}
          </div>

          <div class="flex flex-col items-end gap-1">
            {#if isStreakMultiplierActive}
              <span
                class="px-3 py-1 rounded-full bg-[#E5C158] text-[#121212] text-xs font-mono font-extrabold tracking-wider shadow-[0_0_18px_rgba(229,193,88,0.55)] flex items-center gap-1 animate-pulse"
              >
                <span>🔥</span>
                <span>RACHA x2 · GOLPE DE FARAÓN</span>
              </span>
            {:else if noHintStreak === 1}
              <span
                class="px-2.5 py-0.5 rounded-full bg-[#E5C158]/15 border border-[#E5C158]/35 text-[#E5C158] text-[11px] font-mono font-semibold"
              >
                ⚡ 1 acierto limpio (1 más activa Racha x2)
              </span>
            {:else}
              <span class="text-[11px] font-mono text-[#C9C5B8]/60">
                2 aciertos sin pista = 🔥 Racha x2
              </span>
            {/if}

            <span class="text-xs font-mono font-bold tracking-wider text-[#F4E4C1]">
              {revealedCount} / {TOTAL_SLABS} BLOQUES
            </span>
          </div>
        </div>

        <div class="w-full h-2 rounded-full bg-[#121212] overflow-hidden border border-white/8">
          <div
            class="h-full rounded-full bg-linear-to-r from-[#E5C158] via-[#F4E4C1] to-[#A3D9A5] transition-all duration-500 ease-out"
            style={`width: ${progressPct}%;`}
          ></div>
        </div>
      </div>
    </header>

    <!-- En Full Bleed colocamos tablero y trivia lado a lado para inmersión sin scroll -->
    <div
      class="w-full {isFullBleed
        ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-center'
        : 'flex flex-col items-center gap-5'}"
    >
      <!-- ZONA 2: EL TABLERO ÚNICO REVELABLE 3×3 -->
      <div
        class="{isFullBleed
          ? 'lg:col-span-6'
          : 'w-full'} relative aspect-square rounded-[26px] overflow-hidden bg-[#181A20] border-2 transition-all duration-700 shadow-[0_22px_55px_rgba(0,0,0,0.65)] {isBoardComplete
          ? 'border-[#E5C158] shadow-[0_0_45px_rgba(229,193,88,0.3)]'
          : 'border-[#E5C158]/25'}"
      >
        <img
          src={activeImageUrl}
          alt="Meseta de Guiza: Gran Esfinge y Pirámide de Kefrén"
          referrerpolicy="no-referrer"
          class="w-full h-full object-cover transition-transform duration-1000 {isBoardComplete
            ? 'scale-100'
            : 'scale-[1.02]'}"
        />

        {#if !showCleanPhotoAdmire}
          <div class="absolute inset-0 grid grid-cols-3 grid-rows-3">
            {#each v2Data.slabs as slab, idx}
              {@const isRevealed = slabsRevealed[idx]}
              {@const isHighlighted = highlightedSlab === idx}
              <div
                class="relative border border-[#E5C158]/15 flex flex-col items-center justify-center p-2 text-center transition-all duration-700 ease-out {isRevealed
                  ? 'opacity-0 scale-95 pointer-events-none'
                  : 'opacity-100 scale-100 bg-[#14161C]/90 backdrop-blur-[7px]'} {isHighlighted &&
                highlightKind === 'curse'
                  ? 'ring-2 ring-inset ring-[#F2B8B5]'
                  : ''}"
              >
                <div
                  class="w-10 h-10 rounded-full bg-[#1E212B] border border-[#E5C158]/30 flex items-center justify-center font-mono text-xs font-bold text-[#E5C158] shadow-inner mb-1"
                >
                  {slab.numeral}
                </div>
                <span class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]/75">
                  {slab.sector}
                </span>
              </div>
            {/each}
          </div>
        {/if}

        {#if modifierToast}
          <div
            class="pointer-events-none absolute top-4 inset-x-4 z-25 flex justify-center"
            role="status"
            aria-live="polite"
          >
            <div
              class="px-4 py-2 rounded-full backdrop-blur-md border text-xs font-mono font-bold shadow-xl tracking-wide {modifierToastKind ===
              'pharaoh'
                ? 'bg-[#E5C158] text-[#121212] border-[#F4E4C1]'
                : modifierToastKind === 'curse'
                  ? 'bg-[#2A1517]/95 text-[#F2B8B5] border-[#F2B8B5]/50'
                  : 'bg-[#181A20]/95 text-[#E5C158] border-[#E5C158]/40'}"
            >
              {modifierToast}
            </div>
          </div>
        {/if}

        {#if isBoardComplete}
          <div
            class="absolute bottom-3 inset-x-3 z-20 px-4 py-2.5 rounded-2xl bg-[#121212]/88 backdrop-blur-md border border-[#E5C158]/50 flex items-center justify-between gap-2"
          >
            <div class="flex items-center gap-2 text-xs font-mono text-[#F4E4C1]">
              <span>🏛️</span>
              <span><strong>9 / 9 Bloques</strong> · Fotografía monumental completa</span>
            </div>
            <button
              type="button"
              on:click={() => (showEditorialTreasure = !showEditorialTreasure)}
              class="px-3.5 py-1.5 rounded-full bg-[#E5C158] hover:bg-[#F4E4C1] text-[#121212] text-xs font-mono font-extrabold cursor-pointer transition"
            >
              {showEditorialTreasure ? '🖼️ Foto Limpia' : '📜 Reverso Editorial'}
            </button>
          </div>
        {/if}
      </div>

      <!-- ZONA 3: TRIVIA ACTIVA O REVERSO EDITORIAL -->
      <div class="{isFullBleed ? 'lg:col-span-6' : 'w-full'}">
        {#if isBoardComplete && showEditorialTreasure}
          <article
            class="w-full rounded-[26px] bg-[#181A20] border-2 border-[#E5C158] p-6 shadow-[0_24px_65px_rgba(0,0,0,0.7)] flex flex-col gap-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <span
                class="px-3 py-1 rounded-full bg-[#E5C158]/20 border border-[#E5C158]/50 text-[#E5C158] text-[11px] font-mono font-bold uppercase tracking-widest"
              >
                🏆 {v2Data.editorialTreasure.badge}
              </span>
              <span class="text-xs font-mono text-[#C9C5B8]">{v2Data.editorialTreasure.era}</span>
            </div>

            <div>
              <h2 class="text-2xl font-serif font-bold text-[#F4E4C1] leading-snug">
                {v2Data.editorialTreasure.title}
              </h2>
              <p class="text-xs font-mono text-[#E5C158] mt-1">
                📍 {v2Data.editorialTreasure.coordinates}
              </p>
            </div>

            <p class="text-xs sm:text-sm font-sans text-[#E5E2DC]/95 leading-relaxed bg-[#121212]/70 border border-white/8 rounded-2xl p-4">
              {v2Data.editorialTreasure.chronicle}
            </p>

            <div class="grid grid-cols-3 gap-2.5">
              <div class="rounded-2xl bg-[#22252E] border border-[#E5C158]/25 p-3 text-center">
                <div class="text-[10px] font-mono uppercase text-[#C9C5B8]">Score Final</div>
                <div class="text-xl font-mono font-extrabold text-[#E5C158]">{actualScore} PTS</div>
              </div>
              <div class="rounded-2xl bg-[#22252E] border border-[#E5C158]/25 p-3 text-center">
                <div class="text-[10px] font-mono uppercase text-[#C9C5B8]">Precisión</div>
                <div class="text-xl font-mono font-extrabold text-[#A3D9A5]">{accuracyPct}%</div>
              </div>
              <div class="rounded-2xl bg-[#22252E] border border-[#E5C158]/25 p-3 text-center">
                <div class="text-[10px] font-mono uppercase text-[#C9C5B8]">Racha Máx.</div>
                <div class="text-xl font-mono font-extrabold text-[#F4E4C1]">
                  🔥 x{Math.max(1, maxStreak)}
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <span class="text-[11px] font-mono text-[#C9C5B8] truncate max-w-xs" title={activeWikiCredit}>
                📷 {activeWikiCredit} · {activeLicense}
              </span>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  on:click={shareResult}
                  class="px-4 py-2 rounded-full bg-[#22252E] hover:bg-[#2C303C] border border-[#E5C158]/40 text-xs font-mono font-bold text-[#E5C158] cursor-pointer transition"
                >
                  {copyShareSuccess ? '✓ Copiado' : '📋 Compartir'}
                </button>
                <button
                  type="button"
                  on:click={resetGame}
                  class="px-4 py-2 rounded-full bg-[#E5C158] hover:bg-[#F4E4C1] text-[#121212] text-xs font-mono font-extrabold cursor-pointer transition"
                >
                  ↻ Jugar de Nuevo
                </button>
              </div>
            </div>
          </article>
        {:else if currentQuestion && !isBoardComplete}
          <div
            class="w-full rounded-[24px] bg-[#181A20] border border-[#E5C158]/20 p-5 sm:p-6 shadow-[0_14px_35px_rgba(0,0,0,0.5)] flex flex-col gap-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span
                class="px-3 py-1 rounded-full bg-[#22252E] border border-[#E5C158]/25 text-[11px] font-mono font-semibold text-[#E5C158]"
              >
                {currentQuestion.sectorLabel}
              </span>

              <button
                type="button"
                on:click={useScribeHint}
                disabled={hintUsedOnCurrent || answerState !== 'idle'}
                class="px-3.5 py-1.5 rounded-full text-xs font-mono font-bold transition flex items-center gap-1.5 {hintUsedOnCurrent ||
                answerState !== 'idle'
                  ? 'bg-[#22252E] text-white/30 border border-white/8 cursor-not-allowed'
                  : 'bg-[#22252E] hover:bg-[#2D313D] text-[#E5C158] border border-[#E5C158]/35 cursor-pointer'}"
              >
                <span>💡</span>
                <span>{hintUsedOnCurrent ? 'Pista 50/50 Aplicada' : 'Pista (-50 PTS)'}</span>
              </button>
            </div>

            <h2 class="text-base sm:text-lg font-sans font-bold text-[#F3F0EA] leading-snug">
              {currentQuestion.question}
            </h2>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {#each currentQuestion.options as optText, idx}
                {@const isEliminated = eliminatedOptions.includes(idx)}
                {@const isSelected = selectedOption === idx}
                {@const isRight =
                  answerState !== 'idle' && idx === currentQuestion.correctIndex}
                {@const isWrong = answerState === 'wrong' && isSelected}

                <button
                  type="button"
                  bind:this={optionBtns[idx]}
                  disabled={answerState !== 'idle' || isEliminated}
                  on:click={() => handleSelectOption(idx)}
                  class="group w-full px-4 py-3.5 rounded-2xl border text-left text-xs sm:text-sm font-sans font-medium transition-all flex items-center gap-3 {isRight
                    ? 'bg-[#A3D9A5]/20 border-[#A3D9A5] text-[#A3D9A5] font-bold'
                    : isWrong
                      ? 'bg-[#F2B8B5]/15 border-[#F2B8B5] text-[#F2B8B5]'
                      : isEliminated
                        ? 'bg-[#121212]/40 border-white/5 text-white/25 line-through cursor-not-allowed opacity-45'
                        : 'bg-[#22252E] hover:bg-[#2B2F3B] border-white/10 hover:border-[#E5C158]/60 text-[#F3F0EA] cursor-pointer'}"
                >
                  <span
                    class="shrink-0 w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold transition-colors {isRight
                      ? 'bg-[#A3D9A5] text-[#121212]'
                      : isWrong
                        ? 'bg-[#F2B8B5] text-[#121212]'
                        : isEliminated
                          ? 'bg-white/5 text-white/25'
                          : 'bg-[#121212] text-[#E5C158] group-hover:bg-[#E5C158] group-hover:text-[#121212]'}"
                  >
                    {isRight ? '✓' : isWrong || isEliminated ? '✕' : LETTERS[idx]}
                  </span>
                  <span class="leading-snug">{optText}</span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>

    {#if isCuratorAllowed && showCuratorModal && legacyDeckForCurator}
      <WikiCuratorModal
        deck={legacyDeckForCurator}
        initialCardIndex={1}
        onClose={() => (showCuratorModal = false)}
        onUpdateDeck={handleCuratorUpdate}
      />
    {/if}
  </section>
</div>
