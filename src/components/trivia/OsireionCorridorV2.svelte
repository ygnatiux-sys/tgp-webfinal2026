<script>
  /**
   * src/components/trivia/OsireionCorridorV2.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * VERSIÓN 2.0 (Bug-Fixed + Inmersión Full Bleed) · Sin tocar el original.
   * Correcciones internas respecto a OsireionCorridor3D:
   * 1. Bloqueo `isResolvingGate` contra doble clic / doble puntaje y doble avance
   *    de tramo durante la transición de `950ms` en `resolveChallengeChoice()`.
   * 2. Limpieza de `transitionTimeout` al reiniciar (`startExpedition()`) y `onDestroy()`,
   *    evitando cambios de estado tardíos o huérfanos.
   * 3. Soporte de tecla `Escape` tanto en Fullscreen nativo como en el fallback
   *    CSS `full-bleed` + bloqueo de atajos mientras transiciona o en Game Over.
   * 4. Ambiente de pasos en caverna soft y lentos (`osireionSoundEngine.ts`) +
   *    Smart Chroma Key (`osireionAssetLoader.ts`) con límite estético 2.5D en capas.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import confetti from 'canvas-confetti';
  import { loadOsireionVisualAssets } from '../../lib/trivia/osireionAssetLoader';
  import {
    playGraniteFootstep,
    playGraniteImpactError,
    playPhrygianTriumphChord,
    speakSteleSample,
    startOsireionAmbience,
    stopNarration,
    stopOsireionAmbience,
    toggleOsireionMute,
    toggleOsireionVoice,
    updateAmbienceTension
  } from '../../lib/trivia/osireionSoundEngine';

  const HISCORE_KEY = 'tgp_osireion_25d_hiscore_v2';
  const W = 800;
  const H = 480;
  const MAX_LIVES = 3;

  const FX_FILTERS = [
    {
      id: 'combo_pro',
      label: '✨ Óptimo Pro (Chroma Key + FX)',
      tag: 'Recorte Sólido + Textura Granito + Reflejos',
      desc: 'Usa Chroma Key inteligente sobre runner.png y colossus.png (cuerpo sólido + borde luminoso), muros texturizados con granite_wall.png y reflejos en el agua.'
    },
    {
      id: 'borde_violeta',
      label: '🟣 Borde Violeta · Neon Alto',
      tag: 'Halo Luminoso + Screen Aura',
      desc: 'Intensifica el contorno exterior dorado y violeta neón del corredor y los colosos sobre la bóveda oscura.'
    },
    {
      id: 'pelicula_quemada',
      label: '🔥 Película Quemada',
      tag: 'Light-Leaks & Fuego Intenso',
      desc: 'Velo analógico de celuloide quemado en los bordes y destellos ámbar reactivos a la antorcha.'
    },
    {
      id: 'clones_animar',
      label: '👥 Clones & Agua Animada',
      tag: 'Afterimage Trail + Reflejo Invertido',
      desc: 'Rastro de clones al cambiar de carril y reflejo invertido de pilares y colosos en el agua subterránea.'
    },
    {
      id: 'pelicula_vintage',
      label: '🎞️ Fallback Geométrico 2.5D',
      tag: 'Vector Puro Procedural',
      desc: 'Modo fallback 100% procedural (muestra el dibujo vectorial puro sin texturas externas).'
    }
  ];

  const SCENIC_BACKDROPS = [
    {
      title: 'Gran Galería y Meseta de Guiza',
      url: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304734756-d2f41da6.webp',
      credit: 'Ricardo Liberato · Wikimedia Commons (Cache Local WebP)'
    },
    {
      title: 'El Osireion Sumergido en Granito Rosa (Abidos)',
      url: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304736291-4bc54a41.webp',
      credit: 'Olaf Tausch · Wikimedia Commons (Cache Local WebP)'
    },
    {
      title: 'Gran Pirámide de Keops (Guiza)',
      url: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304737697-f410100d.webp',
      credit: 'Nina Aldin Thune · Wikimedia Commons (Cache Local WebP)'
    }
  ];

  const SECTORS = [
    {
      id: 1,
      title: 'Tramo 01 · Geometría de Keops (El Triángulo Sagrado 3-4-5)',
      glyphHeader: '𓉴 𓏤𓏤𓏤 : 𓏤𓏤𓏤𓏤 : 𓏤𓏤𓏤𓏤𓏤 𓂀',
      steleQuote:
        '«Los arquitectos reales tensaban cuerdas de 12 nudos (3-4-5) para trazar ángulos rectos perfectos en la base de granito.»',
      conceptHint: 'Pista Conceptual: Buscá la terna pitagórica donde 3² + 4² = 5² (9 + 16 = 25).',
      glyphOnlyHint: '𓉴  3² + 4² = 5²  (∑ = 12 nudos)',
      narrationText:
        'Estela Uno: Geometría de Keops. Los arquitectos reales usaban cuerdas de doce nudos con proporción tres, cuatro, cinco para trazar ángulos rectos perfectos. Elegí el portal de granito que cumple tres al cuadrado más cuatro al cuadrado igual a cinco al cuadrado.',
      gateQuestion: 'Tres dinteles de granito rosa bloquean la galería. ¿Cuál tiene la proporción del ángulo recto real?',
      lanes: [
        { label: 'Carril Izquierdo', formula: '2 - 3 - 4', sub: '4 + 9 ≠ 16', correct: false },
        { label: 'Carril Central', formula: '3 - 4 - 5', sub: '3² + 4² = 5² (90°)', correct: true },
        { label: 'Carril Derecho', formula: '4 - 5 - 6', sub: '16 + 25 ≠ 36', correct: false }
      ]
    },
    {
      id: 2,
      title: 'Tramo 02 · Hidráulica del Osireion (Secuencia en el Agua)',
      glyphHeader: '𓈗 𓋹 𓎆𓏤𓏤𓏤𓏤 · 𓎆𓎆𓏤 𓈗',
      steleQuote:
        '«Las fosas del Osireion se inundaban desde el subsuelo del Nilo; solo los pilares monolíticos tallados con múltiplos de 7 (los 7 palmos del Codo Real) sostienen el paso.»',
      conceptHint: 'Pista Conceptual: El Codo Real (Meh) se divide en 7 palmos. Saltá al pilar divisible por 7.',
      glyphOnlyHint: '𓈗  Meh = 7 × n  (21 ÷ 7 = 3)',
      narrationText:
        'Estela Dos: Hidráulica del Osireion. Las fosas subterráneas se inundan desde el Nilo. Solo los pilares de granito rosa marcados con múltiplos de siete, los siete palmos del Codo Real, sostienen tu peso sobre el agua.',
      gateQuestion: '¡El corredor se inunda! Saltá al único pilar monolítico de granito que es múltiplo de 7:',
      lanes: [
        { label: 'Pilar Izquierdo', formula: 'LOSA 18', sub: '18 ÷ 7 = 2.57', correct: false },
        { label: 'Pilar Central', formula: 'LOSA 25', sub: '25 ÷ 7 = 3.57', correct: false },
        { label: 'Pilar Derecho', formula: 'LOSA 21', sub: '7 × 3 = 21 (Codo Real)', correct: true }
      ]
    },
    {
      id: 3,
      title: 'Tramo 03 · Óptica Solar (Ángulo de Inclinación de Keops)',
      glyphHeader: '𓇳 𓍹 51° 50′ 𓍺 𓆣',
      steleQuote:
        '«Para que el haz solar rebote en el reflector de bronce y abra la Cámara del Rey, el espejo debe inclinarse al ángulo exacto de las caras de la Gran Pirámide: ~51.8° (Seked 5½).»',
      conceptHint: 'Pista Conceptual: La pendiente de Keops supera apenas los 51 grados (51° 50′).',
      glyphOnlyHint: '𓇳  Seked 5½ = arctan(14/11) ≈ 51.8°',
      narrationText:
        'Estela Tres: Óptica Solar de la Gran Galería. La pendiente real de la Gran Pirámide de Keops es de cincuenta y uno coma ocho grados. Orientá el reflector de bronce en ese ángulo exacto para proyectar el haz solar y abrir el santuario.',
      gateQuestion: 'Frente a la puerta sellada: ¿en qué ángulo clavás el Reflector de Bronce para disparar el haz solar?',
      lanes: [
        { label: 'Reflector Izquierdo', formula: '51.8°', sub: 'Seked 5½ · Pendiente de Keops', correct: true },
        { label: 'Reflector Central', formula: '43.3°', sub: 'Pendiente superior de Dahshur', correct: false },
        { label: 'Reflector Derecho', formula: '68.2°', sub: 'Pendiente de pirámide nubia', correct: false }
      ]
    }
  ];

  const DIFFICULTIES = {
    aprendiz: {
      id: 'aprendiz',
      name: '1. Aprendiz de Escriba',
      tag: 'Tranqui · Paso Pausado',
      baseSpeed: 0.011,
      torchDrain: 0.022,
      autoHighlightDelaySec: 2.6,
      scoreMult: 1
    },
    arquitecto: {
      id: 'arquitecto',
      name: '2. Arquitecto Real',
      tag: 'Normal · Tensión 2.5D',
      baseSpeed: 0.017,
      torchDrain: 0.042,
      autoHighlightDelaySec: 999,
      scoreMult: 1.5
    },
    visir: {
      id: 'visir',
      name: '3. Gran Visir Imhotep',
      tag: 'Intenso · Carrera Rápida',
      baseSpeed: 0.024,
      torchDrain: 0.068,
      autoHighlightDelaySec: 999,
      scoreMult: 2.2
    }
  };

  let canvasEl;
  let stageContainerEl;
  let ctx = null;
  let rafId = null;
  let isFullBleed = false;

  /** @type {'aprendiz' | 'arquitecto' | 'visir'} */
  let difficultyId = 'arquitecto';
  $: diffConfig = DIFFICULTIES[difficultyId];

  /** @type {'combo_pro' | 'borde_violeta' | 'pelicula_quemada' | 'clones_animar' | 'pelicula_vintage'} */
  let activeFxFilter = 'combo_pro';
  $: currentFxSpec = FX_FILTERS.find((f) => f.id === activeFxFilter) || FX_FILTERS[0];

  /** @type {'ready' | 'running' | 'sample_stele' | 'challenge_gate' | 'victory' | 'gameover'} */
  let gameState = 'ready';
  let currentSectorIdx = 0;
  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let torchLight = 100;
  let isMuted = false;
  let isVoiceOn = true;

  let tunnelZ = 0;
  let currentLane = 1;
  let visualLaneX = 0;
  let jumpY = 0;
  let jumpVy = 0;
  let runCycle = 0;
  let lastFootstepCycle = 0;
  let gateTimerSec = 0;
  let solarBeamFlash = 0;
  let statusFeedback = '';
  /** @type {'ok' | 'err' | ''} */
  let statusFeedbackKind = '';

  let isResolvingGate = false;
  let transitionTimeout = null;

  /** @type {Array<{x: number, y: number, lean: number, alpha: number}>} */
  let runnerClones = [];

  const emberParticles = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 73) % W,
    y: (i * 47) % H,
    vx: ((i % 5) - 2) * 0.35,
    vy: -0.7 - (i % 4) * 0.45,
    size: 1.4 + (i % 3) * 1.1,
    hue: i % 3 === 0 ? '#C77DFF' : '#FFE066'
  }));

  /** @type {HTMLImageElement[]} */
  let backdropImgs = [];
  /** @type {HTMLCanvasElement | null} */
  let runnerChromaCanvas = null;
  /** @type {HTMLCanvasElement | null} */
  let colossusChromaCanvas = null;
  /** @type {HTMLImageElement | null} */
  let graniteWallImg = null;
  let scarabLifeUrl = '/assets/scarab_life.png';

  $: activeSector = SECTORS[currentSectorIdx] || SECTORS[0];
  $: formattedScore = String(Math.floor(score)).padStart(5, '0');
  $: formattedHiScore = String(Math.floor(hiScore)).padStart(5, '0');

  function clearTransitionTimer() {
    if (transitionTimeout) {
      clearTimeout(transitionTimeout);
      transitionTimeout = null;
    }
    isResolvingGate = false;
  }

  function loadHiScore() {
    if (typeof window === 'undefined') return;
    try {
      const saved = Number(localStorage.getItem(HISCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) hiScore = saved;
    } catch {
      // Ignorar
    }
  }

  function saveHiScore() {
    if (score > hiScore) {
      hiScore = Math.floor(score);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(HISCORE_KEY, String(hiScore));
        } catch {
          // Ignorar
        }
      }
    }
  }

  async function initVisualAssets() {
    if (typeof window === 'undefined') return;
    backdropImgs = SCENIC_BACKDROPS.map((b) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.src = b.url;
      return img;
    });

    const loaded = await loadOsireionVisualAssets();
    runnerChromaCanvas = loaded.runnerCanvas;
    colossusChromaCanvas = loaded.colossusCanvas;
    graniteWallImg = loaded.graniteWallImg;
    if (loaded.scarabLifeDataUrl) {
      scarabLifeUrl = loaded.scarabLifeDataUrl;
    }
  }

  function startExpedition() {
    clearTransitionTimer();
    stopNarration();
    startOsireionAmbience();
    score = 0;
    lives = MAX_LIVES;
    torchLight = 100;
    currentSectorIdx = 0;
    tunnelZ = 0;
    currentLane = 1;
    visualLaneX = 0;
    jumpY = 0;
    jumpVy = 0;
    solarBeamFlash = 0;
    runnerClones = [];
    statusFeedback = '';
    gameState = 'running';
  }

  function openSampleStele() {
    gameState = 'sample_stele';
    gateTimerSec = 0;
    speakSteleSample(/** @type {1|2|3} */ (activeSector.id), activeSector.narrationText);
  }

  function proceedFromSampleToGate() {
    stopNarration();
    isResolvingGate = false;
    gameState = 'challenge_gate';
    gateTimerSec = 0;
  }

  function spawnRunnerCloneSnapshot() {
    const px = W * 0.5 + visualLaneX * 165;
    const py = H - 18 - jumpY;
    const lean = (currentLane - 1) * 0.08;
    runnerClones = [...runnerClones.slice(-4), { x: px, y: py, lean, alpha: 0.58 }];
  }

  function changeLane(targetLane) {
    const nextLane = Math.max(0, Math.min(2, targetLane));
    if (nextLane !== currentLane) {
      spawnRunnerCloneSnapshot();
    }
    currentLane = nextLane;
    if (jumpY === 0) {
      jumpVy = 6.2;
      playGraniteFootstep();
    }
  }

  function resolveChallengeChoice(chosenLaneIdx) {
    if (gameState !== 'challenge_gate' || isResolvingGate) return;
    changeLane(chosenLaneIdx);

    const laneSpec = activeSector.lanes[chosenLaneIdx];
    if (laneSpec?.correct) {
      isResolvingGate = true;
      const gained = Math.round(350 * diffConfig.scoreMult);
      score += gained;
      torchLight = Math.min(100, torchLight + 32);
      saveHiScore();
      playPhrygianTriumphChord();

      if (currentSectorIdx === 2) {
        solarBeamFlash = 1;
      }

      statusFeedback = `✓ ¡EXACTO! ${laneSpec.formula} (+${gained} PTS · +32% Luz de Antorcha)`;
      statusFeedbackKind = 'ok';

      transitionTimeout = setTimeout(() => {
        statusFeedback = '';
        isResolvingGate = false;
        if (currentSectorIdx < SECTORS.length - 1) {
          currentSectorIdx += 1;
          tunnelZ = 0;
          gameState = 'running';
        } else {
          stopNarration();
          gameState = 'victory';
          if (
            typeof window !== 'undefined' &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ) {
            confetti({
              particleCount: 75,
              spread: 70,
              origin: { y: 0.55 },
              colors: ['#E5C158', '#C77DFF', '#A3D9A5']
            });
          }
        }
      }, 950);
    } else {
      lives = Math.max(0, lives - 1);
      torchLight = Math.max(12, torchLight - 18);
      playGraniteImpactError();
      statusFeedback = `✕ Cálculo fallido (${laneSpec?.formula}) · -1 Escarabajo Dorado`;
      statusFeedbackKind = 'err';

      if (lives <= 0) {
        isResolvingGate = true;
        saveHiScore();
        transitionTimeout = setTimeout(() => {
          statusFeedback = '';
          isResolvingGate = false;
          stopNarration();
          gameState = 'gameover';
        }, 700);
      }
    }
  }

  function updateSimulation(dt) {
    const targetX = (currentLane - 1) * 1;
    visualLaneX += (targetX - visualLaneX) * 0.16;

    if (jumpY > 0 || jumpVy > 0) {
      jumpY += jumpVy;
      jumpVy -= 0.55;
      if (jumpY <= 0) {
        jumpY = 0;
        jumpVy = 0;
      }
    }

    if (solarBeamFlash > 0) {
      solarBeamFlash = Math.max(0, solarBeamFlash - 0.025);
    }

    if (runnerClones.length > 0) {
      runnerClones = runnerClones
        .map((c) => ({ ...c, alpha: c.alpha - 0.032 }))
        .filter((c) => c.alpha > 0.04);
    }

    for (const p of emberParticles) {
      p.x += p.vx + Math.sin(runCycle + p.y * 0.03) * 0.25;
      p.y += p.vy;
      if (p.y < 10) {
        p.y = H - 15;
        p.x = (p.x + 137) % W;
      }
    }

    updateAmbienceTension(torchLight, currentSectorIdx === 1, runCycle);

    if (gameState === 'running') {
      const spd = diffConfig.baseSpeed;
      tunnelZ += spd;
      runCycle += spd * 11;
      score += spd * 45 * diffConfig.scoreMult;
      saveHiScore();

      if (Math.floor(runCycle * 2) > lastFootstepCycle) {
        lastFootstepCycle = Math.floor(runCycle * 2);
        playGraniteFootstep();
      }

      torchLight = Math.max(8, torchLight - diffConfig.torchDrain);

      if (tunnelZ >= 0.48 && tunnelZ < 0.52) {
        tunnelZ = 0.52;
        openSampleStele();
      }
    } else if (gameState === 'sample_stele') {
      runCycle += 0.025;
    } else if (gameState === 'challenge_gate') {
      runCycle += 0.045;
      gateTimerSec += dt;
      torchLight = Math.max(8, torchLight - diffConfig.torchDrain * 0.6);
    }
  }

  function drawScenicCorridor25D() {
    if (!ctx) return;

    const headBobY = gameState === 'running' ? Math.sin(runCycle * 4) * 5.2 : Math.sin(runCycle * 2) * 1.5;
    const vanishX = W * 0.5 - visualLaneX * 38;
    const vanishY = H * 0.39 + headBobY * 0.45;
    const torchFactor = Math.max(0.18, torchLight / 100);
    const isWaterSector = currentSectorIdx === 1;

    const useSkinnedAssets = activeFxFilter !== 'pelicula_vintage';
    const useBurntFilm =
      activeFxFilter === 'combo_pro' || activeFxFilter === 'pelicula_quemada';
    const useClonesAndCaustics =
      activeFxFilter === 'combo_pro' || activeFxFilter === 'clones_animar';

    ctx.fillStyle = '#070507';
    ctx.fillRect(0, 0, W, H);

    const hasGraniteReady =
      graniteWallImg && graniteWallImg.complete && graniteWallImg.naturalWidth > 0;
    const activePhoto = backdropImgs[currentSectorIdx] || backdropImgs[0];

    if (useSkinnedAssets && hasGraniteReady) {
      ctx.save();
      const zoom = 1.05 + Math.sin(runCycle * 0.7) * 0.025 + (tunnelZ % 0.5) * 0.22;
      const pw = W * zoom;
      const ph = H * zoom;
      const px = vanishX - pw * 0.5;
      const py = vanishY - ph * 0.45;
      ctx.globalAlpha = 0.68 * torchFactor + 0.18;
      ctx.drawImage(graniteWallImg, px, py, pw, ph);
      ctx.restore();
    } else if (activePhoto && activePhoto.complete && activePhoto.naturalWidth > 0) {
      ctx.save();
      const zoom = 1.06 + (tunnelZ % 0.5) * 0.28;
      const pw = W * zoom;
      const ph = H * zoom;
      const px = vanishX - pw * 0.5;
      const py = vanishY - ph * 0.44;
      ctx.globalAlpha = 0.52 * torchFactor + 0.16;
      ctx.drawImage(activePhoto, px, py, pw, ph);
      ctx.restore();
    }

    const floorGrad = ctx.createLinearGradient(0, vanishY + 20, 0, H);
    if (isWaterSector || useClonesAndCaustics) {
      floorGrad.addColorStop(0, 'rgba(10, 36, 52, 0.55)');
      floorGrad.addColorStop(0.55, 'rgba(14, 58, 80, 0.82)');
      floorGrad.addColorStop(1, 'rgba(6, 22, 36, 0.94)');
    } else {
      floorGrad.addColorStop(0, 'rgba(42, 24, 22, 0.35)');
      floorGrad.addColorStop(0.6, 'rgba(58, 32, 28, 0.72)');
      floorGrad.addColorStop(1, 'rgba(22, 14, 14, 0.92)');
    }
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.moveTo(vanishX - 60, vanishY + 20);
    ctx.lineTo(vanishX + 60, vanishY + 20);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    const numRings = 11;
    const fract = (runCycle * 0.35) % 1;

    for (let i = numRings; i >= 1; i--) {
      const depth = i - fract;
      const p = 1 / (depth * 0.42 + 0.35);
      const rectW = W * 0.22 * p * 2.1;
      const rectH = H * 0.2 * p * 2.1;
      const leftX = vanishX - rectW * 0.5;
      const rightX = vanishX + rectW * 0.5;
      const topY = vanishY - rectH * 0.54;
      const botY = vanishY + rectH * 0.52;

      const shade = Math.min(1, p * 0.58 * torchFactor);
      const pillarW = Math.max(8, 36 * p);
      const pillarH = Math.max(12, botY - topY);

      drawTexturedGranitePillar(leftX - pillarW, topY, pillarW, pillarH, shade, i, -1, useSkinnedAssets && hasGraniteReady);
      drawTexturedGranitePillar(rightX, topY, pillarW, pillarH, shade, i, 1, useSkinnedAssets && hasGraniteReady);

      const corbelH = Math.max(6, 22 * p);
      drawTexturedGraniteLintel(
        leftX - pillarW,
        topY - corbelH,
        rectW + pillarW * 2,
        corbelH,
        shade * 0.85,
        useSkinnedAssets && hasGraniteReady
      );

      if ((isWaterSector || useClonesAndCaustics) && p > 0.32 && botY < H - 12) {
        const reflH = Math.min(pillarH * 0.42, H - botY);
        ctx.save();
        ctx.globalAlpha = 0.24 * shade;
        ctx.fillStyle = isWaterSector ? '#3888A8' : '#7A443A';
        const waveShift = Math.sin(runCycle * 3.5 + i) * 4 * p;
        ctx.fillRect(leftX - pillarW + waveShift, botY, pillarW, reflH);
        ctx.fillRect(rightX - waveShift, botY, pillarW, reflH);
        ctx.restore();
      }

      if (i % 2 === 0 && p > 0.35) {
        ctx.save();
        ctx.fillStyle = `rgba(244, 228, 193, ${0.52 * shade})`;
        ctx.font = `${Math.round(14 * p)}px "Noto Sans Egyptian Hieroglyphs", serif`;
        ctx.textAlign = 'center';
        ctx.fillText('𓉴', leftX - pillarW * 0.5, topY + pillarH * 0.35);
        ctx.fillText('𓋹', leftX - pillarW * 0.5, topY + pillarH * 0.62);
        ctx.fillText('𓂀', rightX + pillarW * 0.5, topY + pillarH * 0.35);
        ctx.fillText('𓆣', rightX + pillarW * 0.5, topY + pillarH * 0.62);
        ctx.restore();
      }

      if (i % 3 === 0 && p > 0.26) {
        drawColossalStatueAndFountain(
          leftX - pillarW * 0.12,
          botY,
          p,
          -1,
          shade,
          useSkinnedAssets,
          isWaterSector || useClonesAndCaustics
        );
        drawColossalStatueAndFountain(
          rightX + pillarW * 0.12,
          botY,
          p,
          1,
          shade,
          useSkinnedAssets,
          isWaterSector || useClonesAndCaustics
        );
      }

      ctx.strokeStyle = isWaterSector
        ? `rgba(110, 215, 255, ${0.42 * shade})`
        : `rgba(229, 193, 88, ${0.26 * shade})`;
      ctx.beginPath();
      ctx.moveTo(leftX, botY);
      ctx.lineTo(rightX, botY);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(229, 193, 88, 0.28)';
    ctx.lineWidth = 1.5;
    [-0.35, 0.35].forEach((laneDiv) => {
      ctx.beginPath();
      ctx.moveTo(vanishX + laneDiv * 45, vanishY + 22);
      ctx.lineTo(W * 0.5 + laneDiv * W * 0.75, H);
      ctx.stroke();
    });

    for (let wy = vanishY + 38; wy < H - 14; wy += 20) {
      const waveX = Math.sin(runCycle * 3.4 + wy * 0.09) * 16;
      const wSpan = ((wy - vanishY) / (H - vanishY)) * 195;
      ctx.strokeStyle =
        isWaterSector || useClonesAndCaustics
          ? 'rgba(110, 230, 255, 0.36)'
          : 'rgba(229, 193, 88, 0.2)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(vanishX - wSpan + waveX, wy);
      ctx.lineTo(vanishX + wSpan + waveX, wy);
      ctx.stroke();
    }

    if (gameState === 'challenge_gate') {
      drawChallengeGates25D(vanishX, vanishY);
    }

    if (solarBeamFlash > 0) {
      ctx.save();
      const beamGrad = ctx.createLinearGradient(W * 0.5, H - 120, vanishX, vanishY);
      beamGrad.addColorStop(0, `rgba(255, 248, 200, ${solarBeamFlash})`);
      beamGrad.addColorStop(1, `rgba(229, 193, 88, ${solarBeamFlash * 0.8})`);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 34 * solarBeamFlash;
      ctx.shadowColor = '#FFE066';
      ctx.shadowBlur = 35;
      ctx.beginPath();
      ctx.moveTo(W * 0.5 + visualLaneX * 155, H - 120);
      ctx.lineTo(vanishX, vanishY);
      ctx.stroke();
      ctx.restore();
    }

    if (useClonesAndCaustics && runnerClones.length > 0) {
      drawRunnerCloneTrail(headBobY, useSkinnedAssets);
    }

    drawOverTheShoulderEgyptianRunner(headBobY, useSkinnedAssets);

    // Haces Volumétricos de Tragaluz ("God Rays" 2.5D en `screen`) + Partículas de Brasas y Polvo Dorado
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rayDrift = Math.sin(runCycle * 1.4) * 22;
    for (let r = 0; r < 2; r++) {
      const rx = (r === 0 ? W * 0.25 : W * 0.65) + rayDrift;
      const gRay = ctx.createLinearGradient(rx, 0, W * 0.5, H * 0.85);
      gRay.addColorStop(0, `rgba(255, 220, 125, ${0.15 * torchFactor})`);
      gRay.addColorStop(1, 'rgba(229, 193, 88, 0)');
      ctx.fillStyle = gRay;
      ctx.beginPath();
      ctx.moveTo(rx - 32, 0);
      ctx.lineTo(rx + 36, 0);
      ctx.lineTo(W * 0.5 + (r === 0 ? -40 : 120), H);
      ctx.lineTo(W * 0.5 + (r === 0 ? -150 : 20), H);
      ctx.closePath();
      ctx.fill();
    }
    for (const p of emberParticles) {
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = 0.55 * torchFactor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (useBurntFilm || torchLight < 45) {
      drawBurntFilmLightLeaks(torchFactor);
    }

    const darkRadius = 185 + torchFactor * 290;
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.55, darkRadius * 0.35, W * 0.5, H * 0.5, darkRadius);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.75, `rgba(10, 6, 6, ${(1 - torchFactor) * 0.62})`);
    vig.addColorStop(1, `rgba(5, 3, 4, ${0.42 + (1 - torchFactor) * 0.5})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  function drawTexturedGranitePillar(x, y, w, h, shade, ringIdx, side, useTexture) {
    if (!ctx) return;
    ctx.save();

    if (useTexture && graniteWallImg) {
      const gw = graniteWallImg.naturalWidth;
      const gh = graniteWallImg.naturalHeight;
      const sliceW = Math.max(48, Math.floor(gw * 0.12));
      const sx =
        side === -1
          ? ((ringIdx * 67) % Math.max(1, Math.floor(gw * 0.35)))
          : Math.max(0, gw - sliceW - ((ringIdx * 67) % Math.max(1, Math.floor(gw * 0.35))));
      ctx.drawImage(graniteWallImg, sx, 0, sliceW, gh, x, y, w, h);

      ctx.fillStyle = `rgba(10, 6, 7, ${Math.max(0.08, 1 - shade * 0.95)})`;
      ctx.fillRect(x, y, w, h);
    } else {
      const rCol = Math.round(115 * shade + 24);
      const gCol = Math.round(64 * shade + 14);
      const bCol = Math.round(58 * shade + 15);
      ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, 0.88)`;
      ctx.fillRect(x, y, w, h);
    }

    ctx.strokeStyle =
      activeFxFilter === 'borde_violeta'
        ? `rgba(199, 125, 255, ${0.45 * shade})`
        : `rgba(229, 193, 88, ${0.34 * shade})`;
    ctx.lineWidth = Math.max(1, 1.8 * shade);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawTexturedGraniteLintel(x, y, w, h, shade, useTexture) {
    if (!ctx) return;
    ctx.save();
    if (useTexture && graniteWallImg) {
      const gw = graniteWallImg.naturalWidth;
      const gh = graniteWallImg.naturalHeight;
      ctx.drawImage(graniteWallImg, gw * 0.15, 0, gw * 0.7, gh * 0.22, x, y, w, h);
      ctx.fillStyle = `rgba(8, 5, 6, ${Math.max(0.12, 1 - shade * 0.92)})`;
      ctx.fillRect(x, y, w, h);
    } else {
      const rCol = Math.round(98 * shade + 20);
      const gCol = Math.round(52 * shade + 12);
      const bCol = Math.round(48 * shade + 12);
      ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, 0.9)`;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = `rgba(229, 193, 88, ${0.28 * shade})`;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawColossalStatueAndFountain(
    baseX,
    baseY,
    p,
    side,
    shade,
    useSkinnedAssets,
    drawWaterReflection
  ) {
    if (!ctx) return;
    const h = 132 * p;
    const w = 82 * p;
    const sx = side === -1 ? baseX - w * 0.82 : baseX - w * 0.18;
    const sy = baseY - h;
    const cx = sx + w * 0.5;
    const flicker = 0.88 + Math.sin(runCycle * 7 + baseY * 0.05) * 0.12;

    ctx.save();

    if (useSkinnedAssets && colossusChromaCanvas) {
      if (drawWaterReflection && baseY < H - 15) {
        ctx.save();
        const waveSkew = Math.sin(runCycle * 4 + baseY * 0.1) * 0.08;
        ctx.translate(cx, baseY);
        ctx.transform(side === 1 ? -1 : 1, 0, waveSkew, -0.52, 0, 0);
        ctx.globalAlpha = Math.min(0.36, 0.32 * shade * flicker);
        ctx.drawImage(colossusChromaCanvas, -w * 0.5, -h, w, h);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, sy + h * 0.5);
      if (side === 1) {
        ctx.scale(-1, 1);
      }
      ctx.globalAlpha = Math.min(1, (0.35 + shade * 0.72) * flicker);
      ctx.drawImage(colossusChromaCanvas, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const torchGlow = ctx.createRadialGradient(cx, sy + h * 0.38, 2, cx, sy + h * 0.38, w * 0.75);
      torchGlow.addColorStop(0, `rgba(255, 195, 85, ${0.28 * shade * flicker})`);
      torchGlow.addColorStop(0.6, `rgba(229, 100, 35, ${0.14 * shade * flicker})`);
      torchGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = torchGlow;
      ctx.beginPath();
      ctx.arc(cx, sy + h * 0.38, w * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const colGrad = ctx.createLinearGradient(sx, sy, sx + w, baseY);
      colGrad.addColorStop(0, `rgba(165, 98, 88, ${0.9 * shade})`);
      colGrad.addColorStop(0.6, `rgba(95, 52, 46, ${0.92 * shade})`);
      colGrad.addColorStop(1, `rgba(38, 20, 18, ${0.95 * shade})`);
      ctx.fillStyle = colGrad;
      ctx.strokeStyle = `rgba(229, 193, 88, ${0.4 * shade})`;
      ctx.lineWidth = Math.max(1, 1.5 * p);
      ctx.fillRect(sx + w * 0.2, baseY - h * 0.45, w * 0.6, h * 0.45);
      ctx.strokeRect(sx + w * 0.2, baseY - h * 0.45, w * 0.6, h * 0.45);
    }

    const fx = side === -1 ? sx + w * 0.78 : sx + w * 0.22;
    const fy = baseY - h * 0.28;
    ctx.strokeStyle = `rgba(110, 225, 255, ${0.72 * shade})`;
    ctx.lineWidth = Math.max(1.5, 3.2 * p);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx - side * 22 * p, fy + 10 * p, fx - side * 28 * p, baseY);
    ctx.stroke();

    ctx.restore();
  }

  function drawChallengeGates25D(vanishX, vanishY) {
    const autoHighlight = gateTimerSec >= diffConfig.autoHighlightDelaySec;

    activeSector.lanes.forEach((ln, idx) => {
      const laneOffset = (idx - 1) * 165;
      const gx = vanishX * 0.35 + (W * 0.5 + laneOffset) * 0.65;
      const gy = vanishY + 115;
      const isSelected = currentLane === idx;
      const showHintGlow = autoHighlight && ln.correct;

      ctx.save();
      ctx.fillStyle = showHintGlow
        ? 'rgba(26, 58, 38, 0.94)'
        : isSelected
          ? 'rgba(68, 38, 34, 0.94)'
          : 'rgba(28, 18, 18, 0.9)';
      ctx.strokeStyle = showHintGlow
        ? '#A3D9A5'
        : isSelected
          ? '#E5C158'
          : 'rgba(229, 193, 88, 0.38)';
      ctx.lineWidth = isSelected || showHintGlow ? 3 : 1.5;

      ctx.beginPath();
      ctx.roundRect(gx - 64, gy - 54, 128, 86, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = showHintGlow ? '#A3D9A5' : '#E5C158';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ln.formula, gx, gy - 12);

      if (difficultyId !== 'visir') {
        ctx.fillStyle = '#F5F0E6';
        ctx.font = '11px monospace';
        ctx.fillText(ln.sub, gx, gy + 14);
      }

      ctx.restore();
    });
  }

  function drawRunnerCloneTrail(headBobY, useSkinnedAssets) {
    if (!useSkinnedAssets || !runnerChromaCanvas) return;

    for (const clone of runnerClones) {
      ctx.save();
      ctx.translate(clone.x, clone.y + headBobY * 0.5);
      ctx.rotate(clone.lean);
      ctx.globalAlpha = clone.alpha * 0.48;
      ctx.drawImage(runnerChromaCanvas, -94, -198, 188, 198);
      ctx.restore();
    }
  }

  function drawOverTheShoulderEgyptianRunner(headBobY, useSkinnedAssets) {
    const px = W * 0.5 + visualLaneX * 165;
    const stride = Math.sin(runCycle * 2);
    const strideBounce = Math.abs(stride) * 6.5;
    const py = H - 14 - jumpY + headBobY * 0.5 - strideBounce;

    const wobbleAngle = stride * 0.048;
    const laneTilt = (visualLaneX - (currentLane - 1)) * -0.14 + (currentLane - 1) * 0.055;

    ctx.save();
    ctx.translate(px, py);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
    const shadowScale = Math.max(0.65, 1 - (jumpY + strideBounce) * 0.008);
    ctx.beginPath();
    ctx.ellipse(0, jumpY * 0.65 + strideBounce * 0.8, 38 * shadowScale, 11 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.rotate(wobbleAngle + laneTilt);

    if (useSkinnedAssets && runnerChromaCanvas) {
      const auraGrad = ctx.createRadialGradient(0, -100, 12, 0, -100, 122);
      auraGrad.addColorStop(0, 'rgba(255, 224, 102, 0.25)');
      auraGrad.addColorStop(0.55, 'rgba(199, 125, 255, 0.14)');
      auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, -100, 122, 0, Math.PI * 2);
      ctx.fill();

      const scaleX = 1 + Math.sin(runCycle * 4) * 0.026;
      const scaleY = 1 - Math.sin(runCycle * 4) * 0.024;
      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.drawImage(runnerChromaCanvas, -104, -214, 208, 216);

      if (activeFxFilter === 'borde_violeta') {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.32;
        ctx.drawImage(runnerChromaCanvas, -106, -216, 212, 220);
      }
      ctx.restore();

      const tx = 44;
      const ty = -170;
      const flameR = (24 + Math.sin(runCycle * 6) * 5) * Math.max(0.45, torchLight / 100);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const fGrad = ctx.createRadialGradient(tx, ty, 2, tx, ty, flameR * 2.1);
      fGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      fGrad.addColorStop(0.3, 'rgba(255, 215, 90, 0.65)');
      fGrad.addColorStop(0.7, 'rgba(255, 100, 30, 0.35)');
      fGrad.addColorStop(1, 'rgba(255, 80, 10, 0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(tx, ty, flameR * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      return;
    }

    for (const side of [-1, 1]) {
      const phase = side === -1 ? stride : -stride;
      const lift = Math.max(0, phase) * 18;
      const legScale = 1 - Math.max(0, phase) * 0.12;
      const lx = side * 14;
      const ly = -8 - lift;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.scale(legScale, legScale);

      ctx.fillStyle = '#B86E42';
      ctx.strokeStyle = '#18100A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-6, -34, 12, 30, 5);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, -24);
      ctx.lineTo(6, -18);
      ctx.moveTo(6, -24);
      ctx.lineTo(-6, -18);
      ctx.stroke();

      ctx.fillStyle = '#E5C158';
      ctx.beginPath();
      ctx.ellipse(0, -3, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const shentiGrad = ctx.createLinearGradient(-22, -74, 22, -38);
    shentiGrad.addColorStop(0, '#FFFDF8');
    shentiGrad.addColorStop(0.5, '#E8DFCE');
    shentiGrad.addColorStop(1, '#B8AC96');
    ctx.fillStyle = shentiGrad;
    ctx.strokeStyle = '#18100A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-19, -74);
    ctx.lineTo(19, -74);
    ctx.lineTo(23, -40);
    ctx.lineTo(-23, -40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E5C158';
    ctx.fillRect(-20, -76, 40, 6);
    ctx.strokeRect(-20, -76, 40, 6);

    const backGrad = ctx.createRadialGradient(-6, -108, 6, 0, -100, 36);
    backGrad.addColorStop(0, '#E39765');
    backGrad.addColorStop(0.55, '#BC6E3E');
    backGrad.addColorStop(1, '#753D1B');
    ctx.fillStyle = backGrad;
    ctx.beginPath();
    ctx.moveTo(-19, -75);
    ctx.lineTo(-30, -124);
    ctx.lineTo(30, -124);
    ctx.lineTo(19, -75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F5F0E6';
    ctx.beginPath();
    ctx.arc(0, -142, 16, Math.PI, 0);
    ctx.lineTo(18, -122);
    ctx.lineTo(-18, -122);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawBurntFilmLightLeaks(torchFactor) {
    const lowTorchBoost = torchLight < 40 ? (40 - torchLight) / 40 : 0;
    const pulse = 0.5 + Math.sin(runCycle * 3.2) * 0.2;
    const leakAlpha = Math.min(0.68, 0.22 + lowTorchBoost * 0.38 + pulse * 0.12);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const leakTR = ctx.createRadialGradient(W * 0.92, H * 0.08, 10, W * 0.88, H * 0.12, W * 0.55);
    leakTR.addColorStop(0, `rgba(255, 140, 35, ${leakAlpha})`);
    leakTR.addColorStop(0.45, `rgba(235, 65, 18, ${leakAlpha * 0.65})`);
    leakTR.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leakTR;
    ctx.fillRect(0, 0, W, H);

    const leakBL = ctx.createRadialGradient(W * 0.08, H * 0.92, 10, W * 0.12, H * 0.88, W * 0.48);
    leakBL.addColorStop(0, `rgba(255, 175, 60, ${leakAlpha * 0.85 * torchFactor})`);
    leakBL.addColorStop(0.5, `rgba(210, 55, 20, ${leakAlpha * 0.45})`);
    leakBL.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leakBL;
    ctx.fillRect(0, 0, W, H);

    ctx.restore();
  }

  let lastTime = 0;
  function loop(now) {
    const dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    updateSimulation(dt);
    drawScenicCorridor25D();
    rafId = requestAnimationFrame(loop);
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
    if (e.code === 'Escape' && isFullBleed) {
      e.preventDefault();
      exitFullBleed();
      return;
    }

    if (gameState === 'ready') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!e.repeat) startExpedition();
      }
      return;
    }

    if (gameState === 'sample_stele') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!e.repeat) proceedFromSampleToGate();
      }
      return;
    }

    if (gameState === 'victory' || gameState === 'gameover') return;

    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'Digit1') {
      e.preventDefault();
      if (gameState === 'challenge_gate' && e.code === 'Digit1') resolveChallengeChoice(0);
      else changeLane(currentLane - 1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Digit3') {
      e.preventDefault();
      if (gameState === 'challenge_gate' && e.code === 'Digit3') resolveChallengeChoice(2);
      else changeLane(currentLane + 1);
    } else if (e.code === 'Digit2') {
      if (gameState === 'challenge_gate') resolveChallengeChoice(1);
      else changeLane(1);
    } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
      e.preventDefault();
      if (e.repeat) return;
      if (gameState === 'challenge_gate') {
        resolveChallengeChoice(currentLane);
      } else if (jumpY === 0) {
        spawnRunnerCloneSnapshot();
        jumpVy = 8.4;
        playGraniteFootstep();
      }
    }
  }

  onMount(() => {
    loadHiScore();
    initVisualAssets();
    if (canvasEl) {
      ctx = canvasEl.getContext('2d');
      rafId = requestAnimationFrame(loop);
    }
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
  });

  onDestroy(() => {
    clearTransitionTimer();
    if (rafId) cancelAnimationFrame(rafId);
    stopOsireionAmbience();
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }
  });
</script>

<section class="w-full max-w-200 mx-auto flex flex-col items-center gap-3.5 select-none">
  <!-- HUD SUPERIOR -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xl"
  >
    <div class="flex items-center gap-3">
      <span class="text-2xl">🔥</span>
      <div>
        <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
          Galería 2.5D V2.0 · Tramo 0{currentSectorIdx + 1} / 03 · {diffConfig.name}
        </div>
        <h1 class="text-lg sm:text-xl font-serif font-bold text-[#F5F0E6] leading-none">
          El Corredor del Osireion <span class="text-xs font-mono text-[#A3D9A5]">· v2.0</span>
        </h1>
      </div>
    </div>

    <div class="flex items-center gap-2.5 min-w-44">
      <span class="text-[11px] font-mono text-[#E5C158]">
        ANTORCHA {Math.round(torchLight)}%
      </span>
      <div class="w-28 h-2.5 rounded-full bg-[#121212] overflow-hidden border border-white/10">
        <div
          class="h-full rounded-full transition-all duration-200 {torchLight < 30
            ? 'bg-[#F28B82] animate-pulse'
            : 'bg-linear-to-r from-[#E06D2B] to-[#FFE066]'}"
          style={`width: ${torchLight}%;`}
        ></div>
      </div>
    </div>

    <div class="flex items-center gap-2.5 ml-auto">
      <div class="text-right">
        <div class="text-[10px] font-mono uppercase tracking-widest text-[#C9C5B8]/70">
          HI {formattedHiScore}
        </div>
        <div class="text-2xl font-mono font-extrabold tabular-nums text-[#E5C158]">
          {formattedScore}
        </div>
      </div>

      <button
        type="button"
        on:click={() => (isVoiceOn = toggleOsireionVoice())}
        class="px-2.5 py-1.5 rounded-full bg-[#121212] border border-[#E5C158]/30 text-xs font-mono text-[#E5C158] cursor-pointer"
        title="Activar/Desactivar Narrador de Voz Google en las Estelas Sample"
      >
        {isVoiceOn ? '🎙️ Voz' : '🔕 Sin Voz'}
      </button>

      <button
        type="button"
        on:click={() => (isMuted = toggleOsireionMute())}
        class="px-2.5 py-1.5 rounded-full bg-[#121212] border border-white/10 text-xs font-mono text-[#F5F0E6] cursor-pointer"
        title={isMuted ? 'Activar audio procedural' : 'Silenciar'}
      >
        {isMuted ? '🔇' : '🔊'}
      </button>

      <button
        type="button"
        on:click={() => (isFullBleed ? exitFullBleed() : enterFullBleed())}
        class="px-3 py-1.5 rounded-full bg-[#E5C158]/15 hover:bg-[#E5C158] border border-[#E5C158]/45 text-xs font-mono font-bold text-[#E5C158] hover:text-[#121212] cursor-pointer transition"
        title="Inmersión Profunda: Pantalla Completa (Full Bleed)"
      >
        {isFullBleed ? '✕ Salir' : '⛶ Pantalla Completa'}
      </button>
    </div>
  </div>

  <!-- SELECTOR EN VIVO DE FILTROS NANO BANANA -->
  <div
    class="w-full rounded-[18px] bg-[#14151B] border border-[#C77DFF]/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
  >
    <div class="flex items-center gap-2">
      <span class="px-2.5 py-0.5 rounded-full bg-[#C77DFF]/15 border border-[#C77DFF]/40 text-[#C77DFF] text-[10px] font-mono font-bold uppercase tracking-wider">
        🍌 /assets/*.png · Smart Chroma Key
      </span>
      <span class="text-[11px] font-mono text-[#C9C5B8] hidden md:inline">
        {currentFxSpec.desc}
      </span>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      {#each FX_FILTERS as fx}
        {@const isCurrent = activeFxFilter === fx.id}
        <button
          type="button"
          on:click={() => (activeFxFilter = fx.id)}
          class="px-2.5 py-1 rounded-full text-[11px] font-mono transition cursor-pointer border {isCurrent
            ? 'bg-[#E5C158] text-[#121212] border-[#F5F0E6] font-extrabold shadow-[0_0_14px_rgba(229,193,88,0.4)]'
            : 'bg-[#1D1F27] text-[#E5E2DC] border-white/10 hover:border-[#C77DFF]/50'}"
        >
          {fx.label}
        </button>
      {/each}
    </div>
  </div>

  <!-- LIENZO 2.5D EN GALERÍA (800×480px) + FULL BLEED -->
  <div
    bind:this={stageContainerEl}
    class={isFullBleed
      ? 'fixed inset-0 z-50 w-screen h-screen bg-[#070507] flex items-center justify-center overflow-hidden'
      : 'relative w-full rounded-[26px] overflow-hidden bg-[#0D0A0B] border-2 border-[#E5C158]/40 shadow-[0_25px_70px_rgba(0,0,0,0.8)]'}
  >
    {#if isFullBleed}
      <button
        type="button"
        on:click={exitFullBleed}
        class="absolute top-4 right-4 z-40 px-4 py-2 rounded-full bg-[#121212]/85 hover:bg-[#E5C158] border border-[#E5C158]/60 text-xs font-mono font-bold text-[#E5C158] hover:text-[#121212] backdrop-blur-md cursor-pointer transition shadow-2xl"
      >
        ✕ Salir de Pantalla Completa [ESC]
      </button>
    {/if}

    <canvas
      bind:this={canvasEl}
      width={W}
      height={H}
      class={isFullBleed ? 'w-full h-full object-cover block' : 'w-full h-auto block'}
    ></canvas>

    {#if statusFeedback}
      <div class="pointer-events-none absolute top-4 inset-x-4 z-30 flex justify-center">
        <span
          class="px-4 py-2 rounded-full backdrop-blur-md border text-xs sm:text-sm font-mono font-bold shadow-2xl {statusFeedbackKind ===
          'ok'
            ? 'bg-[#142E1F]/95 border-[#A3D9A5] text-[#A3D9A5]'
            : 'bg-[#2E1416]/95 border-[#F2B8B5] text-[#F2B8B5]'}"
        >
          {statusFeedback}
        </span>
      </div>
    {/if}

    {#if gameState === 'ready'}
      <div
        class="absolute inset-0 bg-[#100D0E]/82 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center gap-3.5"
      >
        <div
          class="text-lg tracking-[0.35em] text-[#E5C158]"
          style="font-family: 'Noto Sans Egyptian Hieroglyphs', serif;"
        >
          𓉴 𓂀 𓋹 𓇳 𓆣
        </div>

        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          Corredor del Osireion v2.0 · Pasos en Caverna &amp; Diorama 2.5D
        </h2>

        <p class="text-xs sm:text-sm text-[#C9C5B8] max-w-lg leading-relaxed">
          Audio con <strong>pasos en caverna soft y lentos</strong>, recorte <strong>Smart Chroma Key</strong> sobre <code>/assets/*.png</code>, bloqueo anti-doble clic en portales y <strong>Pantalla Completa Full Bleed</strong>.
        </p>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-xl">
          {#each Object.values(DIFFICULTIES) as df}
            {@const active = difficultyId === df.id}
            <button
              type="button"
              on:click={() => (difficultyId = df.id)}
              class="p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col gap-1 {active
                ? 'bg-[#2A2016] border-[#E5C158] shadow-[0_0_20px_rgba(229,193,88,0.28)]'
                : 'bg-[#181A20]/90 border-white/10 hover:border-[#E5C158]/40'}"
            >
              <div class="text-xs font-sans font-bold text-[#F5F0E6]">{df.name}</div>
              <div class="text-[10px] font-mono text-[#E5C158]">{df.tag}</div>
              <div class="text-[10px] font-mono text-[#A3D9A5]">Multiplicador ×{df.scoreMult}</div>
            </button>
          {/each}
        </div>

        <button
          type="button"
          on:click={startExpedition}
          class="mt-1 px-7 py-3 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-sm font-mono font-extrabold tracking-wider cursor-pointer transition shadow-[0_0_28px_rgba(229,193,88,0.5)]"
        >
          🔥 ENCENDER ANTORCHA E INGRESAR AL CORREDOR
        </button>
      </div>
    {/if}

    {#if gameState === 'sample_stele'}
      <div
        class="absolute inset-0 bg-[#100D0E]/86 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      >
        <div
          class="relative w-full max-w-xl rounded-[24px] overflow-hidden bg-[#1A1415] border-2 border-[#E5C158] p-5 sm:p-6 shadow-[0_0_45px_rgba(229,193,88,0.32)] flex flex-col gap-3.5 text-left"
        >
          <div
            class="pointer-events-none absolute inset-0 bg-cover bg-center opacity-22 mix-blend-luminosity"
            style="background-image: url('https://storage.thegreatpuzzleproject.com/vault-media/1795304733374-718d581c.webp');"
          ></div>
          <div class="pointer-events-none absolute inset-0 bg-linear-to-b from-[#1A1415]/80 via-[#1A1415]/88 to-[#120E0F]/95"></div>

          <div class="relative z-10 flex items-center justify-between gap-2 border-b border-[#E5C158]/25 pb-2.5">
            <span class="px-3 py-0.5 rounded-full bg-[#E5C158]/20 text-[#E5C158] text-[11px] font-mono font-bold animate-pulse">
              📜 PANTALLA SAMPLE 0{activeSector.id} / 03 · ESTELA EN GRANITO ROSA
            </span>
            <span
              class="text-base text-[#E5C158] drop-shadow-[0_0_10px_rgba(229,193,88,0.75)]"
              style="font-family: 'Noto Sans Egyptian Hieroglyphs', serif;"
            >
              {activeSector.glyphHeader}
            </span>
          </div>

          <h3 class="relative z-10 text-xl font-serif font-bold text-[#F5F0E6]">
            {activeSector.title}
          </h3>

          <div class="relative z-10 rounded-2xl bg-[#100C0D]/90 border border-[#E5C158]/40 p-3 flex items-center justify-center">
            {#if activeSector.id === 1}
              <svg viewBox="0 0 320 96" class="w-full max-w-80 h-22">
                <polygon
                  points="45,78 165,78 45,18"
                  fill="rgba(229,193,88,0.12)"
                  stroke="#E5C158"
                  stroke-width="2.5"
                />
                <polyline points="45,66 57,66 57,78" fill="none" stroke="#A3D9A5" stroke-width="2" />
                <circle cx="45" cy="78" r="3.5" fill="#FFE066" />
                <circle cx="165" cy="78" r="3.5" fill="#FFE066" />
                <circle cx="45" cy="18" r="3.5" fill="#FFE066" />
                <text x="18" y="52" fill="#E5C158" font-size="12" font-family="monospace" font-weight="bold">3</text>
                <text x="98" y="92" fill="#E5C158" font-size="12" font-family="monospace" font-weight="bold">4 codos</text>
                <text x="112" y="42" fill="#A3D9A5" font-size="12" font-family="monospace" font-weight="bold">5 (Hipotenusa)</text>
                <text x="195" y="52" fill="#F5F0E6" font-size="11" font-family="monospace">3² + 4² = 5²</text>
                <text x="195" y="70" fill="#A3D9A5" font-size="11" font-family="monospace">9 + 16 = 25 (90°)</text>
              </svg>
            {:else if activeSector.id === 2}
              <svg viewBox="0 0 320 96" class="w-full max-w-80 h-22">
                <path d="M 10 82 Q 40 74 70 82 T 130 82 T 190 82 T 250 82 T 310 82" fill="none" stroke="#6ED7FF" stroke-width="2" />
                <rect x="28" y="28" width="54" height="50" rx="4" fill="rgba(229,193,88,0.1)" stroke="#E5C158" stroke-width="2" />
                <text x="55" y="50" text-anchor="middle" fill="#E5C158" font-size="11" font-family="monospace" font-weight="bold">7×1 = 7</text>
                <rect x="118" y="24" width="58" height="54" rx="4" fill="rgba(229,193,88,0.14)" stroke="#E5C158" stroke-width="2" />
                <text x="147" y="48" text-anchor="middle" fill="#E5C158" font-size="11" font-family="monospace" font-weight="bold">7×2 = 14</text>
                <rect x="212" y="18" width="76" height="60" rx="5" fill="rgba(163,217,165,0.2)" stroke="#A3D9A5" stroke-width="2.5" />
                <text x="250" y="44" text-anchor="middle" fill="#A3D9A5" font-size="12" font-family="monospace" font-weight="bold">7×3 = 21</text>
                <text x="250" y="62" text-anchor="middle" fill="#F5F0E6" font-size="9" font-family="monospace">PILAR FIRME</text>
              </svg>
            {:else}
              <svg viewBox="0 0 320 96" class="w-full max-w-80 h-22">
                <polygon points="35,82 195,82 115,16" fill="rgba(229,193,88,0.12)" stroke="#E5C158" stroke-width="2.2" />
                <line x1="25" y1="20" x2="75" y2="50" stroke="#FFE066" stroke-width="2.5" stroke-dasharray="4 2" />
                <line x1="75" y1="50" x2="295" y2="32" stroke="#FFE066" stroke-width="3" />
                <circle cx="75" cy="50" r="4" fill="#A3D9A5" />
                <text x="54" y="76" fill="#A3D9A5" font-size="12" font-family="monospace" font-weight="bold">51.8°</text>
                <text x="195" y="54" fill="#E5C158" font-size="11" font-family="monospace" font-weight="bold">Seked 5½ palmos</text>
                <text x="195" y="72" fill="#F5F0E6" font-size="10" font-family="monospace">arctan(14/11) ≈ 51.84°</text>
              </svg>
            {/if}
          </div>

          {#if difficultyId !== 'visir'}
            <p class="relative z-10 text-xs sm:text-sm text-[#E5E2DC] italic leading-relaxed">
              {activeSector.steleQuote}
            </p>
            <div class="relative z-10 rounded-xl bg-[#120E0F]/95 border border-[#E5C158]/35 p-3 text-xs font-mono text-[#A3D9A5]">
              💡 {activeSector.conceptHint}
            </div>
          {:else}
            <div
              class="relative z-10 rounded-xl bg-[#120E0F]/95 border border-[#E5C158]/40 p-4 text-center text-lg font-mono text-[#E5C158]"
            >
              {activeSector.glyphOnlyHint}
            </div>
          {/if}

          <div class="relative z-10 flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              on:click={() =>
                speakSteleSample(/** @type {1|2|3} */ (activeSector.id), activeSector.narrationText)}
              class="px-3.5 py-2 rounded-full bg-[#241D1E] hover:bg-[#302628] border border-[#E5C158]/35 text-xs font-mono text-[#E5C158] cursor-pointer"
            >
              🎙️ Repetir Voz Narrador
            </button>

            <button
              type="button"
              on:click={proceedFromSampleToGate}
              class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold cursor-pointer transition shadow-lg"
            >
              Enfrentar Obstáculo Geométrico →
            </button>
          </div>
        </div>
      </div>
    {/if}

    {#if gameState === 'challenge_gate'}
      <div
        class="absolute bottom-3 inset-x-3 z-25 rounded-2xl bg-[#141012]/92 backdrop-blur-md border border-[#E5C158]/45 p-3.5 flex flex-col gap-2.5"
      >
        <div class="text-xs sm:text-sm font-sans font-bold text-[#F5F0E6] text-center">
          ⚡ {activeSector.gateQuestion}
        </div>
        <div class="grid grid-cols-3 gap-2.5">
          {#each activeSector.lanes as ln, idx}
            {@const autoGlow = gateTimerSec >= diffConfig.autoHighlightDelaySec && ln.correct}
            <button
              type="button"
              disabled={isResolvingGate}
              on:click={() => resolveChallengeChoice(idx)}
              class="py-2.5 px-3 rounded-xl border font-mono text-center transition cursor-pointer flex flex-col items-center gap-0.5 {autoGlow
                ? 'bg-[#183824] border-[#A3D9A5] text-[#A3D9A5] ring-2 ring-[#A3D9A5]'
                : currentLane === idx
                  ? 'bg-[#E5C158] text-[#121212] border-[#F5F0E6] font-extrabold'
                  : 'bg-[#1E191B] hover:bg-[#2A2225] text-[#F5F0E6] border-[#E5C158]/35'}"
            >
              <span class="text-[10px] uppercase opacity-75">[{idx + 1}] {ln.label}</span>
              <span class="text-sm sm:text-base font-extrabold">{ln.formula}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    {#if gameState === 'victory'}
      <div
        class="absolute inset-0 bg-[#100D0E]/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span
          class="px-3.5 py-1 rounded-full bg-[#A3D9A5]/20 border border-[#A3D9A5] text-[#A3D9A5] text-xs font-mono font-bold uppercase tracking-widest"
        >
          🏆 ¡CÁMARA DEL OSIREION ILUMINADA POR EL HAZ SOLAR DE 51.8°!
        </span>
        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          SCORE FINAL: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
        </h2>
        <p class="text-xs text-[#C9C5B8] max-w-md">
          Superaste las 3 pruebas de ingeniería egipcia: el Triángulo Sagrado 3-4-5, los Pilares Hidráulicos de 7 Palmos y la Óptica Solar de la Gran Galería.
        </p>
        <div class="flex flex-wrap items-center justify-center gap-3 mt-1">
          <button
            type="button"
            on:click={() => (gameState = 'ready')}
            class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold cursor-pointer shadow-lg"
          >
            ↻ Cambiar Dificultad / Nuevo Recorrido
          </button>
          <a
            href="/digitables/cronicas-keops-v2/"
            class="px-5 py-2.5 rounded-full bg-[#22252E] text-[#E5C158] border border-[#E5C158]/40 text-xs font-mono font-bold"
          >
            🗡️ Ir a Las Crónicas de Keops v2.0 →
          </a>
        </div>
      </div>
    {/if}

    {#if gameState === 'gameover'}
      <div
        class="absolute inset-0 bg-[#100D0E]/92 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span
          class="px-3.5 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/45 text-[#F2B8B5] text-xs font-mono font-bold uppercase tracking-widest"
        >
          ANTORCHA EXTINGUIDA EN EL GRANITO · 0 ESCARABAJOS
        </span>
        <h2 class="text-2xl font-serif font-bold text-[#F5F0E6]">
          SCORE: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
        </h2>
        <button
          type="button"
          on:click={startExpedition}
          class="px-6 py-2.5 rounded-full bg-[#E5C158] text-[#121212] text-xs font-mono font-extrabold cursor-pointer"
        >
          ↻ Reintentar Corredor
        </button>
      </div>
    {/if}
  </div>

  <!-- HUD INFERIOR -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/20 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
  >
    <div class="flex items-center gap-2">
      <button
        type="button"
        on:click={() => changeLane(0)}
        class="px-3 py-1.5 rounded-full border text-xs font-mono cursor-pointer transition {currentLane ===
        0
          ? 'bg-[#E5C158] text-[#121212] font-bold border-[#E5C158]'
          : 'bg-[#121212] text-[#C9C5B8] border-white/10'}"
      >
        ← Carril Izq [1]
      </button>
      <button
        type="button"
        on:click={() => changeLane(1)}
        class="px-3 py-1.5 rounded-full border text-xs font-mono cursor-pointer transition {currentLane ===
        1
          ? 'bg-[#E5C158] text-[#121212] font-bold border-[#E5C158]'
          : 'bg-[#121212] text-[#C9C5B8] border-white/10'}"
      >
        Centro [2]
      </button>
      <button
        type="button"
        on:click={() => changeLane(2)}
        class="px-3 py-1.5 rounded-full border text-xs font-mono cursor-pointer transition {currentLane ===
        2
          ? 'bg-[#E5C158] text-[#121212] font-bold border-[#E5C158]'
          : 'bg-[#121212] text-[#C9C5B8] border-white/10'}"
      >
        Carril Der [3] →
      </button>
    </div>

    <div class="flex items-center gap-2.5 ml-auto">
      <span class="text-[11px] font-mono uppercase tracking-wider text-[#C9C5B8]">
        Vidas:
      </span>
      {#each Array(MAX_LIVES) as _, idx}
        {@const isAlive = idx < lives}
        <div
          class="flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all {isAlive
            ? 'bg-[#15121E] border-[#E5C158]/75 shadow-[0_0_16px_rgba(229,193,88,0.28)]'
            : 'bg-[#141519] border-white/8'}"
          style={isAlive ? '' : 'filter: grayscale(100%); opacity: 0.3;'}
        >
          <img
            src={scarabLifeUrl}
            alt="Medalla Escarabajo de Vida"
            class="w-7 h-7 object-contain"
          />
          <span class="text-[11px] font-mono font-bold text-[#E5C158]">0{idx + 1}</span>
        </div>
      {/each}
    </div>
  </div>
</section>
