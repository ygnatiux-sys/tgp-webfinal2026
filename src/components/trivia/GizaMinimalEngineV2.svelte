<script>
  /**
   * src/components/trivia/GizaMinimalEngineV2.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Fork V2 · Minimalismo + Score Hero Odómetro + Tablero Único Revelable 3×3 (9 Bloques)
   * Reglas implementadas:
   * 1. Oculta completamente el Modo Curador (Wiki) y selectores salvo que la URL
   *    incluya `?curador=1` o `?editor=1`.
   * 2. Jerarquía visual limpia en 3 zonas:
   *    - Zona 1: Header minimalista + HUD protagonista (Score grande tabular-nums con
   *      odómetro GSAP, badge dinámico 🔥 RACHA x2, barra dorada X / 9 BLOQUES, Sonido y Reiniciar).
   *    - Zona 2: Tablero Único Revelable 3×3 (una sola foto monumental de la Esfinge y Kefrén
   *      cubierta por 9 losas de piedra oscura que se disuelven con cada acierto).
   *    - Zona 3: Zona de Trivia Activa (pregunta actual, 4 opciones en 2 columnas desktop /
   *      1 mobile y botón 💡 Pista (-50 PTS) que elimina 2 opciones incorrectas).
   * 3. Modificadores de Juego:
   *    - Revelado Progresivo: +100 PTS (+200 PTS con racha x2) y disuelve 1 losa.
   *    - ⚡ Golpe de Faraón (2 aciertos seguidos sin pistas): destapa +1 bloque aleatorio extra gratis.
   *    - ⏳ Maldición de Arena (2 errores seguidos): vuelve a cubrir el último bloque destapado.
   *    - 💡 Peaje del Escriba: resta 50 PTS (animación roja -50) y elimina 2 opciones incorrectas.
   * 4. Recompensa Final ("Reverso Editorial"):
   *    - Oculto bajo llave hasta destapar los 9 bloques.
   *    - Al completar 9/9: dispara canvas-confetti dorado, oculta las líneas de grilla 1.5s
   *      para admirar la foto limpia y despliega automáticamente la ficha coleccionable del
   *      Reverso Editorial con puntaje, precisión y botón para copiar/compartir.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount } from 'svelte';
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

  // Estado de visibilidad de Modo Curador (?curador=1 o ?editor=1)
  let isCuratorAllowed = false;
  let showCuratorModal = false;

  // Fotografía monumental activa (editable si entra con ?curador=1)
  let activeImageUrl = v2Data?.monumentalImage?.imageUrl || '';
  let activeWikiCredit = v2Data?.monumentalImage?.wikiCredit || '';
  let activeLicense = v2Data?.monumentalImage?.license || 'CC BY-SA 4.0';

  // Tablero 3x3: true = losa destapada, false = cubierta por piedra
  /** @type {boolean[]} */
  let slabsRevealed = Array(TOTAL_SLABS).fill(false);
  /** @type {number[]} Historial de índices destapados (para que Maldición de Arena cubra el último) */
  let revealedHistory = [];
  /** @type {number | null} Índice de losa recién afectada para highlight visual */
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
  let deltaTimeout = null;

  // Racha y contadores
  let noHintStreak = 0;
  let maxStreak = 0;
  let consecutiveErrors = 0;
  let totalAttempts = 0;
  let totalCorrect = 0;
  let hintsUsedTotal = 0;
  let isMuted = false;

  // Cola circular de preguntas para garantizar que nunca falten preguntas antes de 9/9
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

  // Toast de modificadores (Golpe de Faraón / Maldición de Arena)
  let modifierToast = '';
  /** @type {'pharaoh' | 'curse' | 'hint' | ''} */
  let modifierToastKind = '';
  let toastTimeout = null;

  // Fase final de victoria y Reverso Editorial
  let isBoardComplete = false;
  let showCleanPhotoAdmire = false;
  let showEditorialTreasure = false;
  let copyShareSuccess = false;

  $: revealedCount = slabsRevealed.filter(Boolean).length;
  $: progressPct = Math.round((revealedCount / TOTAL_SLABS) * 100);
  $: isStreakMultiplierActive = noHintStreak >= 2;
  $: accuracyPct = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 100;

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
      // Si por múltiples errores/maldiciones se agotó la cola, rehidratar preguntas
      questionQueue = Array.isArray(v2Data?.questions) ? [...v2Data.questions] : [];
    }
    currentQuestion = questionQueue[0];
  }

  /**
   * Destapa la primera losa cerrada en orden natural (o aleatoria si random=true)
   * y devuelve su índice (o -1 si ya estaban todas abiertas).
   */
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

  /**
   * Maldición de Arena: vuelve a tapar la última losa descubierta (si existe).
   */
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

      // Mostrar la fotografía completa sin líneas de grilla durante 1.5 segundos
      // y desplegar automáticamente el Reverso Editorial
      setTimeout(() => {
        showEditorialTreasure = true;
      }, 1500);
      return true;
    }
    return false;
  }

  /**
   * Peaje del Escriba: Descuenta 50 PTS y elimina 2 opciones incorrectas (50/50).
   */
  function useScribeHint() {
    if (!currentQuestion || hintUsedOnCurrent || answerState !== 'idle' || isBoardComplete) return;

    hintUsedOnCurrent = true;
    hintsUsedTotal += 1;
    // Usar pista impide que este turno cuente para activar el Golpe de Faraón sin pistas
    noHintStreak = 0;

    playTriviaSound('hint');
    animateScoreTo(Math.max(0, actualScore - 50), '-50 PTS', 'loss');

    const wrongIndices = currentQuestion.options
      .map((_, idx) => idx)
      .filter((idx) => idx !== currentQuestion.correctIndex);

    // Barajar las 3 incorrectas y eliminar 2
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

      // Destapar 1 losa por el acierto
      uncoverOneSlab(false, 'normal');

      if (pharaohStrike) {
        playTriviaSound('fanfare');
        // Destapar 1 bloque aleatorio adicional si aún quedan cerrados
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

      // Quitar la pregunta acertada del frente de la cola
      questionQueue = questionQueue.slice(1);

      const completedNow = checkBoardCompletion();
      if (!completedNow) {
        setTimeout(() => {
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

      // Maldición de Arena al fallar 2 preguntas seguidas
      if (consecutiveErrors >= 2) {
        consecutiveErrors = 0;
        const coveredIdx = coverLastRevealedSlab();
        if (coveredIdx !== -1) {
          triggerModifierToast('⏳ MALDICIÓN DE ARENA: Se cubrió 1 bloque', 'curse');
        } else {
          triggerModifierToast('⏳ MALDICIÓN DE ARENA: 2 errores seguidos', 'curse');
        }
      }

      // Reencolar la pregunta fallada al final para que nunca falten preguntas
      const failedQ = questionQueue[0];
      questionQueue = [...questionQueue.slice(1), failedQ];

      setTimeout(() => {
        loadNextQuestion();
      }, 950);
    }
  }

  function resetGame() {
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
    animateScoreTo(0);
    buildInitialQueue();
  }

  function handleMuteToggle() {
    isMuted = toggleTriviaMuted();
  }

  async function shareResult() {
    playTriviaSound('click');
    const summaryText = `🔺 TGP Culture & Heritage Trivia • Meseta de Guiza\n🏛️ 9/9 Bloques Revelados · ${actualScore} PTS · Precisión ${accuracyPct}% · Racha Máx x${Math.max(1, maxStreak)}\nhttps://alternative.thegreatpuzzleproject.com/digitables/giza-trivia-v2/`;
    try {
      await navigator.clipboard.writeText(summaryText);
      copyShareSuccess = true;
      setTimeout(() => (copyShareSuccess = false), 2400);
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

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      isCuratorAllowed = params.get('curador') === '1' || params.get('editor') === '1';
    }
    buildInitialQueue();
  });
</script>

<section class="w-full max-w-145 mx-auto flex flex-col items-center gap-5 select-none">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- ZONA 1: HEADER MINIMALISTA + HUD PROTAGONISTA (SCORE GRANDE + RACHA)    -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <header class="w-full flex flex-col items-center gap-3">
    <!-- Fila superior: Título corto del desafío + Controles discretos (Sonido / Reiniciar) -->
    <div class="w-full flex items-center justify-between gap-2 px-1">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-[#E5C158] text-sm">🔺</span>
        <h1 class="text-base sm:text-lg font-serif font-bold text-[#F4E4C1] truncate">
          {v2Data.title}
        </h1>
      </div>

      <div class="shrink-0 flex items-center gap-1.5">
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
          <span class="hidden sm:inline">{isMuted ? 'Silencio' : 'Sonido'}</span>
        </button>

        <button
          type="button"
          on:click={resetGame}
          title="Reiniciar tablero"
          class="px-2.5 py-1 rounded-full bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-mono text-[#C9C5B8] hover:text-[#E5C158] cursor-pointer transition"
        >
          ↺ Reiniciar
        </button>
      </div>
    </div>

    <!-- HUD Protagonista: Score Hero Odómetro + Badge Racha x2 + Barra de 9 Bloques -->
    <div
      class="w-full rounded-[22px] bg-[#181A20] border transition-all duration-500 px-5 py-4 flex flex-col gap-3 {isStreakMultiplierActive
        ? 'border-[#E5C158] shadow-[0_0_32px_rgba(229,193,88,0.18)]'
        : 'border-[#E5C158]/20 shadow-[0_12px_30px_rgba(0,0,0,0.45)]'}"
    >
      <div class="flex items-center justify-between gap-3">
        <!-- SCORE GRANDE (Odómetro tabular-nums) -->
        <div class="flex items-baseline gap-2.5">
          <div class="flex flex-col">
            <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#C9C5B8]/75">
              SCORE
            </span>
            <div class="flex items-baseline gap-2">
              <span
                class="text-4xl sm:text-5xl font-mono font-extrabold tabular-nums tracking-tight text-[#E5C158]"
              >
                {displayScore}
              </span>
              <span class="text-xs font-mono font-bold text-[#E5C158]/70">PTS</span>
            </div>
          </div>

          <!-- Delta Flotante (+100 / +200 ⚡ / -50 💡) -->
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

        <!-- Indicador de Racha (Golpe de Faraón) + Contador de Bloques -->
        <div class="flex flex-col items-end gap-1.5">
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

      <!-- Barra de Progreso Visual Delgada Dorada -->
      <div class="w-full h-2 rounded-full bg-[#121212] overflow-hidden border border-white/8">
        <div
          class="h-full rounded-full bg-linear-to-r from-[#E5C158] via-[#F4E4C1] to-[#A3D9A5] transition-all duration-500 ease-out"
          style={`width: ${progressPct}%;`}
        ></div>
      </div>
    </div>
  </header>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- ZONA 2: EL TABLERO ÚNICO REVELABLE (CENTRO · GRILLA 3×3 DE 9 LOSAS)     -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="relative w-full aspect-square rounded-[26px] overflow-hidden bg-[#181A20] border-2 transition-all duration-700 shadow-[0_22px_55px_rgba(0,0,0,0.65)] {isBoardComplete
      ? 'border-[#E5C158] shadow-[0_0_45px_rgba(229,193,88,0.3)]'
      : 'border-[#E5C158]/25'}"
  >
    <!-- Fotografía Monumental Única de Fondo -->
    <img
      src={activeImageUrl}
      alt="Meseta de Guiza: Gran Esfinge y Pirámide de Kefrén"
      referrerpolicy="no-referrer"
      class="w-full h-full object-cover transition-transform duration-1000 {isBoardComplete
        ? 'scale-100'
        : 'scale-[1.02]'}"
    />

    <!-- Grilla 3x3 de 9 Losas Semitransparentes Oscuras (se oculta del todo al completar 9/9) -->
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
            <!-- Textura geométrica sutil de losa egipcia -->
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

    <!-- Toast Cinemático Flotante (Golpe de Faraón / Maldición de Arena / Peaje) -->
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

    <!-- Banner inferior cuando se destapan las 9 losas -->
    {#if isBoardComplete}
      <div
        class="absolute bottom-3 inset-x-3 z-20 px-4 py-2.5 rounded-2xl bg-[#121212]/88 backdrop-blur-md border border-[#E5C158]/50 flex items-center justify-between gap-2"
      >
        <div class="flex items-center gap-2 text-xs font-mono text-[#F4E4C1]">
          <span>🏛️</span>
          <span><strong>9 / 9 Bloques Revelados</strong> · Fotografía monumental completa</span>
        </div>
        <button
          type="button"
          on:click={() => (showEditorialTreasure = !showEditorialTreasure)}
          class="px-3.5 py-1.5 rounded-full bg-[#E5C158] hover:bg-[#F4E4C1] text-[#121212] text-xs font-mono font-extrabold cursor-pointer transition"
        >
          {showEditorialTreasure ? '🖼️ Ver Foto Limpia' : '📜 Abrir Reverso Editorial'}
        </button>
      </div>
    {/if}
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- ZONA 3: ZONA DE TRIVIA ACTIVA (O REVERSO EDITORIAL AL COMPLETAR 9/9)    -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  {#if isBoardComplete && showEditorialTreasure}
    <!-- RECOMPENSA FINAL DESBLOQUEADA: EL REVERSO EDITORIAL (EL TESORO) -->
    <article
      class="w-full rounded-[26px] bg-[#181A20] border-2 border-[#E5C158] p-6 sm:p-7 shadow-[0_24px_65px_rgba(0,0,0,0.7)] flex flex-col gap-5"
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
        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F4E4C1] leading-snug">
          {v2Data.editorialTreasure.title}
        </h2>
        <p class="text-xs font-mono text-[#E5C158] mt-1">
          📍 {v2Data.editorialTreasure.coordinates}
        </p>
      </div>

      <p class="text-xs sm:text-sm font-sans text-[#E5E2DC]/95 leading-relaxed bg-[#121212]/70 border border-white/8 rounded-2xl p-4">
        {v2Data.editorialTreasure.chronicle}
      </p>

      <!-- Telemetría Arquitectónica -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {#each v2Data.editorialTreasure.telemetry as item}
          <div class="rounded-xl bg-[#121212]/80 border border-[#E5C158]/20 p-2.5">
            <div class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]">
              {item.label}
            </div>
            <div class="text-xs font-mono font-bold text-[#F4E4C1] mt-0.5">{item.value}</div>
          </div>
        {/each}
      </div>

      <!-- Métricas Finales del Jugador -->
      <div class="grid grid-cols-3 gap-2.5 pt-1">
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

      <!-- Crédito de Wikimedia Commons + Acciones de Compartir y Rejugar -->
      <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
        <span class="text-[11px] font-mono text-[#C9C5B8] truncate max-w-xs" title={activeWikiCredit}>
          📷 {activeWikiCredit} · {activeLicense}
        </span>

        <div class="flex flex-wrap items-center gap-2">
          <a
            href="/digitables/scarab-run/?bonus=giza"
            class="px-4 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F4E4C1] text-[#121212] text-xs font-mono font-extrabold transition shadow-[0_0_20px_rgba(229,193,88,0.4)] flex items-center gap-1.5"
          >
            <span>🪲</span>
            <span>Ronda Bonus: Scarab Run (+200 PTS)</span>
          </a>

          <button
            type="button"
            on:click={shareResult}
            class="px-4 py-2.5 rounded-full bg-[#22252E] hover:bg-[#2C303C] border border-[#E5C158]/40 text-xs font-mono font-bold text-[#E5C158] cursor-pointer transition"
          >
            {copyShareSuccess ? '✓ Resultado Copiado' : '📋 Compartir Resultado'}
          </button>

          <button
            type="button"
            on:click={resetGame}
            class="px-4 py-2.5 rounded-full bg-[#22252E] hover:bg-[#2C303C] text-[#F4E4C1] border border-white/15 text-xs font-sans font-bold cursor-pointer transition"
          >
            ↻ Jugar de Nuevo
          </button>
        </div>
      </div>
    </article>
  {:else if currentQuestion && !isBoardComplete}
    <!-- ZONA DE TRIVIA ACTIVA (ABAJO) -->
    <div
      class="w-full rounded-[24px] bg-[#181A20] border border-[#E5C158]/20 p-5 sm:p-6 shadow-[0_14px_35px_rgba(0,0,0,0.5)] flex flex-col gap-4"
    >
      <!-- Encabezado de la Pregunta + Botón Peaje del Escriba (-50 PTS) -->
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

      <!-- Texto de la Pregunta -->
      <h2 class="text-base sm:text-lg font-sans font-bold text-[#F3F0EA] leading-snug">
        {currentQuestion.question}
      </h2>

      <!-- Opciones de Respuesta Limpias (2 columnas en desktop, 1 en mobile) -->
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

  <!-- Modal Modo Curador (SOLO renderizado si la URL trae ?curador=1 o ?editor=1) -->
  {#if isCuratorAllowed && showCuratorModal && legacyDeckForCurator}
    <WikiCuratorModal
      deck={legacyDeckForCurator}
      initialCardIndex={1}
      onClose={() => (showCuratorModal = false)}
      onUpdateDeck={handleCuratorUpdate}
    />
  {/if}
</section>
