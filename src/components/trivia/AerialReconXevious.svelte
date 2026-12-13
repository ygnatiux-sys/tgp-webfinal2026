<script>
  /**
   * src/components/trivia/AerialReconXevious.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Minijuego Arcade Cenital "Nile & Nazca Recon" (Inspirado en Namco Xevious, 1983)
   * - Lienzo HTML5 Canvas vertical (420×640px, 60 FPS requestAnimationFrame)
   * - Estética TGP Dark & Gold (#121212, #E5C158, #F5F0E6)
   * - Cinta sin fin con cuadrícula cartográfica + Río Nilo serpenteante en margen derecho
   * - Desfile de Monumentos Reales en planta cenital con sombra proyectada a 45° y rótulo GPS:
   *   1. Saqqara: Pirámide Escalonada de Zoser
   *   2. Dahshur: Pirámide Acodada y Pirámide Roja
   *   3. Guiza: Micerinos (+3 reinas), Kefrén (+Esfinge y calzada) y Gran Pirámide de Keops
   *   + Selector de Teatro que ya deja listo el Modo Llanura de Nazca (Colibrí, Mono, Araña, Cóndor)
   * - Jugabilidad 1 Eje: Escarabajo Alado Dorado estilo Solvalou en la base + Mira de Radar adelantada
   * - Mecánica Radar Xevious: Pasar la mira sobre el vértice del monumento dispara pulso dorado
   *   (+300 PTS · "✨ Monumento Escaneado") y lo guarda en la bitácora de vuelo.
   * - Fila inferior estilo fichines con 3 Escarabajos Dorados SVG (vidas + 1.5s invulnerabilidad).
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import { AERIAL_THEATERS } from '../../data/trivia/aerial-recon-theaters';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  const HISCORE_KEY = 'tgp_nile_recon_hiscore_v1';
  const SCANNED_STORAGE_KEY = 'tgp_aerial_scanned_monuments_v1';
  const CANVAS_W = 420;
  const CANVAS_H = 640;
  const MAX_LIVES = 3;

  /** @type {'nile' | 'nazca'} */
  let activeTheaterId = 'nile';
  $: theater = AERIAL_THEATERS[activeTheaterId];

  let canvasEl;
  let ctx = null;
  let rafId = null;

  /** @type {'ready' | 'playing' | 'gameover'} */
  let gameState = 'ready';
  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let speedMultiplier = 1.0;
  let isMuted = false;
  let lastHitIndex = -1;

  // Jugador (Escarabajo Alado estilo Solvalou de Xevious, 1 solo eje horizontal)
  const player = {
    x: CANVAS_W * 0.42,
    targetX: CANVAS_W * 0.42,
    y: CANVAS_H - 76,
    reticleOffsetY: 108,
    wingPhase: 0,
    invulnerableUntil: 0,
    moveLeft: false,
    moveRight: false
  };

  // Estado de la cinta sin fin
  let scrollY = 0;
  let nextMonumentSpawnScore = 80;
  let monumentQueueIdx = 0;
  let nextRelicDist = 110;
  let nextHazardDist = 155;
  let distTravelled = 0;

  /** @type {Array<{ spec: import('../../data/trivia/aerial-recon-theaters').AerialMonumentSpec; x: number; y: number; scanned: boolean; scanPulseRadius: number; scanPulseAlpha: number }>} */
  let activeMonuments = [];
  /** @type {Array<{ x: number; y: number; r: number; kind: 'ankh' | 'orb'; pts: number; taken: boolean; angle: number }>} */
  let relics = [];
  /** @type {Array<{ x: number; y: number; r: number; kind: 'sandstorm' | 'obelisk'; hit: boolean; spin: number }>} */
  let hazards = [];
  /** @type {Array<{ x: number; y: number; vy: number; text: string; color: string; alpha: number }>} */
  let floatingTexts = [];

  // Bitácora de monumentos escaneados en este vuelo y persistidos
  /** @type {string[]} */
  let scannedIdsThisRun = [];
  /** @type {Record<string, boolean>} */
  let allTimeScannedMap = {};
  let scanToastText = '';
  let scanToastTimeout = null;

  $: formattedScore = String(Math.floor(score)).padStart(5, '0');
  $: formattedHiScore = String(Math.floor(hiScore)).padStart(5, '0');
  $: currentRegionLabel = (() => {
    if (activeTheaterId === 'nazca') {
      return score < 1000
        ? 'PAMPA DE JUMANA · NORTE'
        : score < 2200
          ? 'QUEBRADA DE INGENIO'
          : 'MESETA DE NAZCA & PALPA';
    }
    return score < 1000
      ? 'SAQQARA (0–1.000 PTS)'
      : score < 2500
        ? 'DAHSHUR (1.000–2.500 PTS)'
        : 'MESETA DE GUIZA (2.500+ PTS)';
  })();

  function loadStorage() {
    if (typeof window === 'undefined') return;
    try {
      const savedHi = Number(localStorage.getItem(HISCORE_KEY) || '0');
      if (Number.isFinite(savedHi) && savedHi > 0) hiScore = savedHi;
      const savedScans = localStorage.getItem(SCANNED_STORAGE_KEY);
      if (savedScans) {
        allTimeScannedMap = JSON.parse(savedScans) || {};
      }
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

  function persistScannedMonument(id) {
    allTimeScannedMap = { ...allTimeScannedMap, [id]: true };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SCANNED_STORAGE_KEY, JSON.stringify(allTimeScannedMap));
      } catch {
        // Ignorar
      }
    }
  }

  function triggerScanToast(msg) {
    scanToastText = msg;
    if (scanToastTimeout) clearTimeout(scanToastTimeout);
    scanToastTimeout = setTimeout(() => {
      scanToastText = '';
    }, 2600);
  }

  function switchTheater(nextId) {
    playTriviaSound('click');
    activeTheaterId = nextId;
    gameState = 'ready';
    activeMonuments = [];
    relics = [];
    hazards = [];
    floatingTexts = [];
  }

  function startFlight() {
    playTriviaSound('click');
    score = 0;
    lives = MAX_LIVES;
    lastHitIndex = -1;
    speedMultiplier = 1.0;
    scrollY = 0;
    distTravelled = 0;
    nextMonumentSpawnScore = 70;
    monumentQueueIdx = 0;
    nextRelicDist = 100;
    nextHazardDist = 155;
    activeMonuments = [];
    relics = [];
    hazards = [];
    floatingTexts = [];
    scannedIdsThisRun = [];

    player.x = CANVAS_W * 0.42;
    player.targetX = CANVAS_W * 0.42;
    player.invulnerableUntil = 0;
    gameState = 'playing';
  }

  function spawnNextMonument() {
    const list = theater.monuments;
    if (!list || list.length === 0) return;
    const spec = list[monumentQueueIdx % list.length];
    monumentQueueIdx += 1;

    const x = Math.max(82, Math.min(CANVAS_W - 115, CANVAS_W * spec.laneXRatio));
    activeMonuments.push({
      spec,
      x,
      y: -140,
      scanned: false,
      scanPulseRadius: 10,
      scanPulseAlpha: 0
    });
  }

  function spawnRelic() {
    const isOrb = Math.random() > 0.5;
    const laneX = 52 + Math.random() * (CANVAS_W - 145);
    relics.push({
      x: laneX,
      y: -30,
      r: 14,
      kind: isOrb ? 'orb' : 'ankh',
      pts: 50,
      taken: false,
      angle: 0
    });
  }

  function spawnHazard() {
    const isStorm = Math.random() > 0.42;
    const laneX = 52 + Math.random() * (CANVAS_W - 145);
    hazards.push({
      x: laneX,
      y: -40,
      r: isStorm ? 21 : 18,
      kind: isStorm ? 'sandstorm' : 'obelisk',
      hit: false,
      spin: 0
    });
  }

  function updateWorld(now) {
    player.wingPhase += 0.25;
    if (gameState !== 'playing') return;

    // Velocidad vertical progresiva suave
    speedMultiplier = Math.min(1.95, 1 + Math.floor(score / 800) * 0.14);
    const vSpeed = 2.55 * speedMultiplier;

    scrollY += vSpeed;
    distTravelled += vSpeed;
    score += 0.18 * speedMultiplier;
    saveHiScore();

    // Movimiento horizontal de 1 eje (teclado o arrastre táctil/mouse)
    const keySpeed = 5.4;
    if (player.moveLeft) player.targetX -= keySpeed;
    if (player.moveRight) player.targetX += keySpeed;
    player.targetX = Math.max(44, Math.min(CANVAS_W - 88, player.targetX));
    player.x += (player.targetX - player.x) * 0.24;

    // Spawners en la cinta sin fin
    if (score >= nextMonumentSpawnScore && activeMonuments.length < 2) {
      spawnNextMonument();
      nextMonumentSpawnScore = score + 380;
    }

    if (distTravelled >= nextRelicDist) {
      spawnRelic();
      nextRelicDist = distTravelled + 135 + Math.random() * 90;
    }

    if (distTravelled >= nextHazardDist) {
      spawnHazard();
      nextHazardDist = distTravelled + Math.max(115, 195 - speedMultiplier * 28) + Math.random() * 95;
    }

    // Coordenadas de la Mira de Radar Xevious (adelantada respecto del escarabajo)
    const reticleX = player.x;
    const reticleY = player.y - player.reticleOffsetY;

    // 1. Actualizar Monumentos Reales y Detección de Escaneo Cenital
    activeMonuments.forEach((m) => {
      m.y += vSpeed * 0.72; // Los monumentos en tierra se desplazan con perspectiva de altitud

      if (!m.scanned) {
        const dx = reticleX - m.x;
        const dy = reticleY - m.y;
        const dist = Math.hypot(dx, dy);
        // Si la mira de radar pasa sobre la cúspide/centro del monumento
        if (dist <= 44) {
          m.scanned = true;
          m.scanPulseRadius = 14;
          m.scanPulseAlpha = 1;
          score += m.spec.scanPoints;
          saveHiScore();
          playTriviaSound('fanfare');

          if (!scannedIdsThisRun.includes(m.spec.id)) {
            scannedIdsThisRun = [...scannedIdsThisRun, m.spec.id];
          }
          persistScannedMonument(m.spec.id);

          triggerScanToast(`✨ Monumento Escaneado: ${m.spec.name} (+${m.spec.scanPoints} PTS)`);
          floatingTexts.push({
            x: m.x,
            y: m.y - 16,
            vy: -1.1,
            text: `✨ +${m.spec.scanPoints} PTS · ${m.spec.shortLabel}`,
            color: '#A3D9A5',
            alpha: 1
          });
        }
      } else if (m.scanPulseAlpha > 0) {
        m.scanPulseRadius += 2.4;
        m.scanPulseAlpha = Math.max(0, m.scanPulseAlpha - 0.024);
      }
    });
    activeMonuments = activeMonuments.filter((m) => m.y < CANVAS_H + 170);

    // 2. Actualizar Reliquias Flotantes (+50 PTS)
    relics.forEach((rel) => {
      rel.y += vSpeed * 1.05;
      rel.angle += 0.06;
      if (!rel.taken) {
        const d = Math.hypot(player.x - rel.x, player.y - rel.y);
        if (d <= rel.r + 18) {
          rel.taken = true;
          score += rel.pts;
          saveHiScore();
          playTriviaSound('hint');
          floatingTexts.push({
            x: rel.x,
            y: rel.y - 10,
            vy: -1.2,
            text: `+${rel.pts} PTS`,
            color: '#E5C158',
            alpha: 1
          });
        }
      }
    });
    relics = relics.filter((r) => !r.taken && r.y < CANVAS_H + 40);

    // 3. Actualizar Peligros (Tormentas de Arena y Obeliscos)
    const isInvulnerable = now < player.invulnerableUntil;
    hazards.forEach((hz) => {
      hz.y += vSpeed * 1.15;
      hz.spin += 0.09;
      if (!hz.hit && !isInvulnerable) {
        const d = Math.hypot(player.x - hz.x, player.y - hz.y);
        if (d <= hz.r + 14) {
          hz.hit = true;
          lives = Math.max(0, lives - 1);
          lastHitIndex = lives;
          player.invulnerableUntil = now + 1500;
          playTriviaSound('wrong');
          floatingTexts.push({
            x: player.x,
            y: player.y - 26,
            vy: -1.1,
            text: '✕ -1 ESCARABAJO',
            color: '#F2B8B5',
            alpha: 1
          });

          if (lives <= 0) {
            saveHiScore();
            gameState = 'gameover';
          }
        }
      }
    });
    hazards = hazards.filter((h) => h.y < CANVAS_H + 50);

    // 4. Textos flotantes
    floatingTexts.forEach((ft) => {
      ft.y += ft.vy;
      ft.alpha -= 0.022;
    });
    floatingTexts = floatingTexts.filter((ft) => ft.alpha > 0);
  }

  /**
   * Dibuja una pirámide en planta cenital (vista desde arriba con sombra proyectada a la derecha
   * y las 4 aristas diagonales convergiendo en el ápice/piramidión).
   */
  function drawTopDownPyramid(cx, cy, size, opts = {}) {
    const half = size * 0.5;
    const apexShiftX = opts.apexShiftX || 0;
    const apexShiftY = opts.apexShiftY || 0;
    const strokeCol = opts.stroke || '#E5C158';
    const fillCol = opts.fill || 'rgba(229, 193, 88, 0.09)';

    // Sombra proyectada hacia el sudeste (firma visual de Xevious)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + half, cy - half);
    ctx.lineTo(cx + half + 26, cy - half + 18);
    ctx.lineTo(cx + half + 26, cy + half + 18);
    ctx.lineTo(cx - half + 26, cy + half + 18);
    ctx.lineTo(cx - half, cy + half);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.fill();

    // Base cuadrada de la pirámide
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.8;
    ctx.fillRect(cx - half, cy - half, size, size);
    ctx.strokeRect(cx - half, cy - half, size, size);

    // Faceta oriental iluminada / sombreada
    ctx.beginPath();
    ctx.moveTo(cx + apexShiftX, cy + apexShiftY);
    ctx.lineTo(cx + half, cy - half);
    ctx.lineTo(cx + half, cy + half);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();

    // Las 4 aristas diagonales convergiendo en la cúspide
    ctx.beginPath();
    ctx.moveTo(cx - half, cy - half);
    ctx.lineTo(cx + apexShiftX, cy + apexShiftY);
    ctx.moveTo(cx + half, cy - half);
    ctx.lineTo(cx + apexShiftX, cy + apexShiftY);
    ctx.moveTo(cx - half, cy + half);
    ctx.lineTo(cx + apexShiftX, cy + apexShiftY);
    ctx.moveTo(cx + half, cy + half);
    ctx.lineTo(cx + apexShiftX, cy + apexShiftY);
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Capuchón calizo de Tura (Kefrén) o plataforma truncada (Keops) o acodamiento (Dahshur)
    if (opts. innerRingRatio) {
      const rHalf = half * opts.innerRingRatio;
      ctx.strokeStyle = opts.innerStroke || '#F5F0E6';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - rHalf, cy - rHalf, rHalf * 2, rHalf * 2);
      if (opts.fillInner) {
        ctx.fillStyle = opts.fillInner;
        ctx.fillRect(cx - rHalf, cy - rHalf, rHalf * 2, rHalf * 2);
      }
    }
    ctx.restore();
  }

  function drawMonumentOnMap(m) {
    const { spec, x, y, scanned, scanPulseRadius, scanPulseAlpha } = m;
    ctx.save();

    if (spec.shape === 'zoser_step') {
      // Pirámide Escalonada de Zoser: 5 rectángulos concéntricos
      const w = spec.scaleWidth;
      const h = spec.scaleHeight;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(x - w * 0.5 + 18, y - h * 0.5 + 14, w, h);

      for (let step = 0; step < 5; step++) {
        const ratio = 1 - step * 0.17;
        const sw = w * ratio;
        const sh = h * ratio;
        ctx.fillStyle = step === 0 ? 'rgba(229, 193, 88, 0.08)' : 'rgba(229, 193, 88, 0.05)';
        ctx.strokeStyle = scanned ? '#A3D9A5' : '#E5C158';
        ctx.lineWidth = step === 0 ? 1.8 : 1.1;
        ctx.fillRect(x - sw * 0.5, y - sh * 0.5, sw, sh);
        ctx.strokeRect(x - sw * 0.5, y - sh * 0.5, sw, sh);
      }
    } else if (spec.shape === 'dashur_bent') {
      // Pirámide Acodada: doble cuadrado con cambio de pendiente a mitad de arista
      drawTopDownPyramid(x, y, spec.scaleWidth, {
        stroke: scanned ? '#A3D9A5' : '#E5C158',
        innerRingRatio: 0.52,
        innerStroke: '#F5F0E6'
      });
    } else if (spec.shape === 'dashur_red') {
      // Pirámide Roja de Dahshur: tono ferruginoso cálido
      drawTopDownPyramid(x, y, spec.scaleWidth, {
        stroke: scanned ? '#A3D9A5' : '#E59A6E',
        fill: 'rgba(229, 154, 110, 0.13)'
      });
    } else if (spec.shape === 'giza_menkaure') {
      // Micerinos + las 3 Pirámides de las Reinas alineadas al sur
      drawTopDownPyramid(x, y - 10, 74, {
        stroke: scanned ? '#A3D9A5' : '#E5C158'
      });
      [-24, 0, 24].forEach((dx) => {
        drawTopDownPyramid(x + dx, y + 44, 19, {
          stroke: scanned ? '#A3D9A5' : '#E5C158'
        });
      });
    } else if (spec.shape === 'giza_khafre_sphinx') {
      // Kefrén con capuchón blanco de Tura + Calzada Procesional + Gran Esfinge al este
      drawTopDownPyramid(x - 16, y, 102, {
        stroke: scanned ? '#A3D9A5' : '#E5C158',
        innerRingRatio: 0.24,
        innerStroke: '#F5F0E6',
        fillInner: 'rgba(245, 240, 230, 0.24)'
      });
      // Calzada procesional hacia el este
      ctx.beginPath();
      ctx.moveTo(x + 35, y + 8);
      ctx.lineTo(x + 76, y + 22);
      ctx.strokeStyle = 'rgba(229, 193, 88, 0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Silueta cenital de la Gran Esfinge
      ctx.fillStyle = 'rgba(229, 193, 88, 0.25)';
      ctx.strokeStyle = '#F5F0E6';
      ctx.lineWidth = 1.4;
      ctx.fillRect(x + 72, y + 10, 24, 10);
      ctx.strokeRect(x + 72, y + 10, 24, 10);
    } else if (spec.shape === 'giza_khufu') {
      // Gran Pirámide de Keops con plataforma truncada de 10x10m en el ápice
      drawTopDownPyramid(x, y, 116, {
        stroke: scanned ? '#A3D9A5' : '#E5C158',
        innerRingRatio: 0.11,
        innerStroke: '#E5C158',
        fillInner: '#121212'
      });
    } else {
      // Geoglifos de la Llanura de Nazca (Trazos continuos luminosos sobre la pampa)
      ctx.strokeStyle = scanned ? '#A3D9A5' : '#F4E4C1';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#E5C158';
      ctx.shadowBlur = 8;

      if (spec.shape === 'nazca_hummingbird') {
        // El Colibrí de Nazca visto desde arriba
        ctx.beginPath();
        ctx.moveTo(x, y - 48); // Pico largo
        ctx.lineTo(x - 6, y - 14);
        ctx.lineTo(x - 52, y - 6); // Ala izquierda
        ctx.lineTo(x - 10, y + 8);
        ctx.lineTo(x, y + 42); // Cola
        ctx.lineTo(x + 10, y + 8);
        ctx.lineTo(x + 52, y - 6); // Ala derecha
        ctx.lineTo(x + 6, y - 14);
        ctx.closePath();
        ctx.stroke();
      } else if (spec.shape === 'nazca_monkey') {
        // El Mono con cola espiral característica
        ctx.beginPath();
        ctx.arc(x - 8, y - 12, 16, 0, Math.PI * 2);
        ctx.stroke();
        // Espiral de la cola
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 4.5; a += 0.2) {
          const r = 3 + a * 2.4;
          const sx = x + 22 + Math.cos(a) * r;
          const sy = y + 14 + Math.sin(a) * r;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      } else {
        // Trapecio ritual y figura biomorfa de Nazca
        ctx.beginPath();
        ctx.moveTo(x - 14, y - 44);
        ctx.lineTo(x + 14, y - 44);
        ctx.lineTo(x + 42, y + 40);
        ctx.lineTo(x - 42, y + 40);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    // Punto nodal de escaneo en el vértice
    ctx.beginPath();
    ctx.arc(x, y, scanned ? 5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = scanned ? '#A3D9A5' : '#F5F0E6';
    ctx.fill();

    // Anillo de radar dorado expandiéndose al escanear
    if (scanPulseAlpha > 0) {
      ctx.beginPath();
      ctx.arc(x, y, scanPulseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(163, 217, 165, ${scanPulseAlpha})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, scanPulseRadius * 0.65, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(229, 193, 88, ${scanPulseAlpha})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Rótulo cartográfico discreto junto a cada monumento (ej. 29°58'45"N • KEOPS)
    ctx.font = 'bold 10px monospace';
    const tagText = `${spec.coordinates.split(' ')[0]} • ${spec.shortLabel}`;
    const tagW = ctx.measureText(tagText).width + 12;
    const tagX = Math.min(CANVAS_W - tagW - 10, Math.max(8, x - tagW * 0.5));
    const tagY = y + spec.scaleHeight * 0.5 + 18;

    ctx.fillStyle = 'rgba(18, 18, 18, 0.84)';
    ctx.fillRect(tagX, tagY - 11, tagW, 16);
    ctx.strokeStyle = scanned ? '#A3D9A5' : 'rgba(229, 193, 88, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX, tagY - 11, tagW, 16);

    ctx.fillStyle = scanned ? '#A3D9A5' : '#F5F0E6';
    ctx.fillText(tagText, tagX + 6, tagY + 1);

    ctx.restore();
  }

  function drawTopographicBackground() {
    ctx.fillStyle = theater.bgHex;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Cuadrícula cartográfica sutil en desplazamiento vertical continuo
    const gridStep = 48;
    const offsetY = scrollY % gridStep;
    ctx.strokeStyle = theater.gridColor;
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = gridStep; x < CANVAS_W; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_H);
    }
    for (let y = offsetY; y < CANVAS_H; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
    }
    ctx.stroke();

    // Curso serpenteante del Río Nilo (o Quebrada de Ingenio en Nazca) en el borde derecho
    ctx.save();
    ctx.beginPath();
    for (let y = -20; y <= CANVAS_H + 20; y += 16) {
      const worldY = y - scrollY;
      const riverX = CANVAS_W - 34 + Math.sin(worldY * 0.012) * 14;
      if (y === -20) ctx.moveTo(riverX, y);
      else ctx.lineTo(riverX, y);
    }
    ctx.strokeStyle =
      activeTheaterId === 'nile'
        ? 'rgba(229, 193, 88, 0.35)'
        : 'rgba(244, 228, 193, 0.25)';
    ctx.lineWidth = 18;
    ctx.stroke();

    ctx.strokeStyle =
      activeTheaterId === 'nile'
        ? 'rgba(98, 168, 209, 0.28)'
        : 'rgba(229, 193, 88, 0.22)';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();
  }

  function drawWingedScarabCraft(now) {
    const isInvulnerable = now < player.invulnerableUntil;
    const px = player.x;
    const py = player.y;
    const reticleY = py - player.reticleOffsetY;

    ctx.save();

    // 1. Mira de Radar Xevious (delante del escarabajo alado)
    ctx.strokeStyle = 'rgba(229, 193, 88, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(px, reticleY, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(px - 22, reticleY);
    ctx.lineTo(px - 10, reticleY);
    ctx.moveTo(px + 10, reticleY);
    ctx.lineTo(px + 22, reticleY);
    ctx.moveTo(px, reticleY - 22);
    ctx.lineTo(px, reticleY - 10);
    ctx.moveTo(px, reticleY + 10);
    ctx.lineTo(px, reticleY + 22);
    ctx.stroke();

    // Línea láser punteada entre la nave-escarabajo y la mira de escaneo
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(px, py - 20);
    ctx.lineTo(px, reticleY + 18);
    ctx.strokeStyle = 'rgba(229, 193, 88, 0.28)';
    ctx.stroke();
    ctx.setLineDash([]);

    if (isInvulnerable && Math.floor(now / 90) % 2 === 0) {
      ctx.restore();
      return;
    }

    // 2. Sombra proyectada de la nave sobre el desierto (abajo a la derecha, igual que en Xevious)
    ctx.beginPath();
    ctx.ellipse(px + 24, py + 18, 14, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    // 3. Escarabajo Alado Dorado (Solvalou Egipcio visto desde arriba)
    const wingFlutter = Math.sin(player.wingPhase) * 2.5;

    // Alas desplegadas doradas
    ctx.beginPath();
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px - 26, py - 2 + wingFlutter);
    ctx.lineTo(px - 18, py + 10);
    ctx.lineTo(px, py + 4);
    ctx.lineTo(px + 18, py + 10);
    ctx.lineTo(px + 26, py - 2 + wingFlutter);
    ctx.closePath();
    ctx.fillStyle = 'rgba(229, 193, 88, 0.25)';
    ctx.fill();
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Fuselaje / Caparazón central del escarabajo
    ctx.beginPath();
    ctx.ellipse(px, py, 9, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#181612';
    ctx.fill();
    ctx.strokeStyle = '#F5F0E6';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Esfera solar frontal
    ctx.beginPath();
    ctx.arc(px, py - 16, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#E5C158';
    ctx.shadowColor = '#E5C158';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  function drawRelicsAndHazards() {
    // Reliquias flotantes (+50 PTS)
    relics.forEach((rel) => {
      ctx.save();
      ctx.translate(rel.x, rel.y);
      ctx.beginPath();
      ctx.arc(0, 0, rel.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(229, 193, 88, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#F5F0E6';
      ctx.font = 'bold 13px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rel.kind === 'ankh' ? '☥' : '☼', 0, 1);
      ctx.restore();
    });

    // Peligros (Tormentas de arena o bloques megalíticos)
    hazards.forEach((hz) => {
      ctx.save();
      ctx.translate(hz.x, hz.y);
      ctx.rotate(hz.spin);
      if (hz.kind === 'sandstorm') {
        ctx.strokeStyle = '#F2B8B5';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, hz.r, 0, Math.PI * 1.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, hz.r * 0.55, Math.PI * 0.5, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#24181A';
        ctx.strokeStyle = '#F2B8B5';
        ctx.lineWidth = 2;
        ctx.fillRect(-13, -13, 26, 26);
        ctx.strokeRect(-13, -13, 26, 26);
      }
      ctx.restore();
    });
  }

  function renderScene(now) {
    if (!ctx) return;
    drawTopographicBackground();
    activeMonuments.forEach(drawMonumentOnMap);
    drawRelicsAndHazards();
    drawWingedScarabCraft(now);

    floatingTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = ft.color;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });
  }

  function loop(now) {
    updateWorld(now);
    renderScene(now);
    rafId = requestAnimationFrame(loop);
  }

  function handlePointerMove(e) {
    if (!canvasEl || gameState !== 'playing') return;
    const rect = canvasEl.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    player.targetX = Math.max(44, Math.min(CANVAS_W - 88, relX));
  }

  function handlePointerDown(e) {
    if (gameState === 'ready') {
      startFlight();
      return;
    }
    handlePointerMove(e);
  }

  function handleKeyDown(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      player.moveLeft = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      player.moveRight = true;
    } else if (e.code === 'Space' && (gameState === 'ready' || gameState === 'gameover')) {
      e.preventDefault();
      startFlight();
    }
  }

  function handleKeyUp(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      player.moveLeft = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      player.moveRight = false;
    }
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadStorage();
    if (canvasEl) {
      ctx = canvasEl.getContext('2d');
      rafId = requestAnimationFrame(loop);
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    }
  });
</script>

<section class="w-full max-w-115 mx-auto flex flex-col items-center gap-3.5 select-none">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- SELECTOR DE TEATRO AÉREO: FASE 1 EGIPTO (ACTIVO) | FASE 2 NAZCA        -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-full bg-[#181A20] border border-[#E5C158]/25 p-1 flex items-center justify-between gap-1"
  >
    <button
      type="button"
      on:click={() => switchTheater('nile')}
      class="flex-1 py-1.5 px-3 rounded-full text-xs font-mono font-bold transition cursor-pointer {activeTheaterId ===
      'nile'
        ? 'bg-[#E5C158] text-[#121212] shadow-xs'
        : 'text-[#C9C5B8] hover:text-white'}"
    >
      🔺 Egipto · Valle del Nilo
    </button>
    <button
      type="button"
      on:click={() => switchTheater('nazca')}
      class="flex-1 py-1.5 px-3 rounded-full text-xs font-mono font-bold transition cursor-pointer {activeTheaterId ===
      'nazca'
        ? 'bg-[#E5C158] text-[#121212] shadow-xs'
        : 'text-[#C9C5B8] hover:text-white'}"
    >
      🦅 Perú · Llanura de Nazca
    </button>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- HUD SUPERIOR: SCORE GRANDE, HI-SCORE, REGIÓN Y SONIDO                  -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 px-4 py-3 flex items-center justify-between gap-2 shadow-lg"
  >
    <div>
      <div class="text-[10px] font-mono uppercase tracking-wider text-[#E5C158]">
        {currentRegionLabel}
      </div>
      <div class="text-2xl sm:text-3xl font-mono font-extrabold tabular-nums text-[#F5F0E6]">
        SCORE: <span class="text-[#E5C158]">{formattedScore}</span>
      </div>
    </div>

    <div class="flex items-center gap-3">
      <div class="text-right">
        <div class="text-[10px] font-mono uppercase tracking-wider text-[#C9C5B8]/70">
          HI-SCORE
        </div>
        <div class="text-base font-mono font-bold tabular-nums text-[#C9C5B8]">
          {formattedHiScore}
        </div>
      </div>

      <button
        type="button"
        on:click={() => (isMuted = toggleTriviaMuted())}
        class="px-2.5 py-1.5 rounded-full bg-[#121212] border border-white/10 text-xs font-mono text-[#F5F0E6] cursor-pointer"
        title={isMuted ? 'Activar sonido' : 'Silenciar'}
      >
        {isMuted ? '🔇' : '🔊'}
      </button>
    </div>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- LIENZO VERTICAL XEVIOUS (420×640px) + TOAST DE ESCANEO + OVERLAYS      -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="relative w-full rounded-[26px] overflow-hidden bg-[#121212] border-2 border-[#E5C158]/35 shadow-[0_22px_60px_rgba(0,0,0,0.75)]"
  >
    <canvas
      bind:this={canvasEl}
      width={CANVAS_W}
      height={CANVAS_H}
      on:pointerdown={handlePointerDown}
      on:pointermove={handlePointerMove}
      class="w-full h-auto block cursor-ew-resize touch-none"
    ></canvas>

    <!-- Micro-toast de Monumento Escaneado -->
    {#if scanToastText}
      <div
        class="pointer-events-none absolute top-3.5 inset-x-3.5 z-20 flex justify-center"
        role="status"
      >
        <span
          class="px-3.5 py-1.5 rounded-full bg-[#121212]/90 backdrop-blur-md border border-[#A3D9A5] text-[#A3D9A5] text-xs font-mono font-bold shadow-lg text-center"
        >
          {scanToastText}
        </span>
      </div>
    {/if}

    <!-- OVERLAY DE INICIO -->
    {#if gameState === 'ready'}
      <div
        class="absolute inset-0 bg-[#121212]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span
          class="px-3 py-1 rounded-full bg-[#E5C158]/15 border border-[#E5C158]/45 text-[#E5C158] text-[11px] font-mono font-bold uppercase tracking-widest"
        >
          {theater.badge}
        </span>
        <h2 class="text-2xl font-serif font-bold text-[#F5F0E6] leading-snug">
          {theater.title}
        </h2>
        <p class="text-xs text-[#C9C5B8] leading-relaxed max-w-xs">
          {theater.subtitle}
        </p>
        <div
          class="rounded-2xl bg-[#181A20] border border-[#E5C158]/25 p-3 text-[11px] font-mono text-[#F5F0E6] space-y-1 text-left w-full max-w-xs"
        >
          <div>↔️ <strong>Mover:</strong> Dedo / Mouse o Flechas ← →</div>
          <div>🎯 <strong>Radar Xevious:</strong> Alineá la mira sobre la cúspide de cada pirámide para escanearla (<strong class="text-[#A3D9A5]">+300 PTS</strong>).</div>
          <div>☥ <strong>Reliquias:</strong> +50 PTS · Esquivá tormentas.</div>
        </div>
        <button
          type="button"
          on:click={startFlight}
          class="mt-1 px-6 py-3 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold tracking-wider cursor-pointer transition shadow-[0_0_25px_rgba(229,193,88,0.45)]"
        >
          🛸 INICIAR VUELO DE RECONOCIMIENTO
        </button>
      </div>
    {/if}

    <!-- OVERLAY DE GAME OVER + BITÁCORA DE MONUMENTOS ESCANEADOS -->
    {#if gameState === 'gameover'}
      <div
        class="absolute inset-0 bg-[#121212]/92 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5 overflow-y-auto"
      >
        <span
          class="px-3 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/40 text-[#F2B8B5] text-xs font-mono font-bold uppercase tracking-widest"
        >
          FIN DEL VUELO · 0 ESCARABAJOS
        </span>

        <h2 class="text-2xl font-serif font-bold text-[#F5F0E6]">
          SCORE: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
        </h2>

        <!-- Bitácora de Monumentos Escaneados en el Vuelo -->
        <div
          class="w-full rounded-2xl bg-[#181A20] border border-[#E5C158]/25 p-3.5 text-left flex flex-col gap-2"
        >
          <div class="text-[10px] font-mono uppercase tracking-widest text-[#E5C158]">
            ✨ Monumentos Escaneados ({scannedIdsThisRun.length} / {theater.monuments.length})
          </div>
          <div class="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
            {#each theater.monuments as m}
              {@const isScanned = scannedIdsThisRun.includes(m.id)}
              <div
                class="px-2.5 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-2 {isScanned
                  ? 'bg-[#A3D9A5]/15 border-[#A3D9A5]/40 text-[#A3D9A5]'
                  : 'bg-[#121212]/60 border-white/5 text-white/35'}"
              >
                <span class="font-sans font-semibold truncate">
                  {isScanned ? '✓' : '🔒'} {m.name}
                </span>
                <span class="font-mono text-[10px] shrink-0">{m.coordinates.split(' ')[0]}</span>
              </div>
            {/each}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-2.5 mt-1">
          <button
            type="button"
            on:click={startFlight}
            class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs font-mono font-extrabold cursor-pointer transition shadow-lg"
          >
            ↻ Nuevo Vuelo
          </button>

          <a
            href="/digitables/giza-trivia-v2/"
            class="px-4 py-2.5 rounded-full bg-[#22252E] hover:bg-[#2C303C] text-[#F5F0E6] border border-[#E5C158]/35 text-xs font-mono font-semibold transition"
          >
            ← Trivia Guiza 3×3
          </a>
        </div>
      </div>
    {/if}
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- FILA INFERIOR DE VIDAS ESTILO FICHINES (3 ESCARABAJOS DORADOS SVG)     -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/20 px-4 py-3 flex items-center justify-between gap-2"
  >
    <span class="text-[11px] font-mono uppercase tracking-wider text-[#C9C5B8]">
      Vidas · Escarabajos:
    </span>

    <div class="flex items-center gap-2.5">
      {#each Array(MAX_LIVES) as _, idx}
        {@const isAlive = idx < lives}
        {@const justLost = idx === lastHitIndex && !isAlive}
        <div
          class="flex items-center gap-1 px-2.5 py-1 rounded-full border transition-all duration-300 {isAlive
            ? 'bg-[#222018] border-[#E5C158]/60 shadow-[0_0_12px_rgba(229,193,88,0.25)]'
            : 'bg-[#141519] border-white/8 opacity-30 grayscale scale-90'} {justLost
            ? 'animate-ping'
            : ''}"
        >
          <img src="/trivia/svg/scarab-life.svg" alt="Escarabajo" class="w-5 h-5" />
          <span class="text-[11px] font-mono font-bold {isAlive ? 'text-[#E5C158]' : 'text-white/40'}">
            0{idx + 1}
          </span>
        </div>
      {/each}
    </div>
  </div>
</section>
