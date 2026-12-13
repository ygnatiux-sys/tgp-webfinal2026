<script>
  /**
   * src/components/trivia/ImhotepChipsChallenge.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * "El Desafío de Imhotep" · Chip's Challenge Egipcio (12 Niveles + Códice .md Hunt)
   * - Tablero 12×12 baldosas de 44×44px (Canvas 528×528px, 60 FPS) con estética
   *   "90s Amiga Deluxe Tabletop Diorama" (biseles 3D en muros de arenisca con sombras
   *   proyectadas, agua del Nilo animada, brasas de Seth, mármol pulido de Tura y portales).
   * - Protagonista (Mini-Arqueólogo Chibi): interpolación fluida de movimiento entre casillas
   *   (110ms easeOut) mirando hacia los 4 puntos cardinales, con linterna y salacot/nemes.
   * - 12 Niveles organizados en 3 Cámaras (Saqqara, Templo Subterráneo/Osireion, Cámara de Keops).
   * - Estela Epigráfica (?): muestra pista táctica + acertijo histórico y botón directo
   *   para abrir el Drawer del Códice / Ebook (.md con fotos de Wikimedia Commons) sin perder
   *   la partida.
   * - HUD Lateral / Inferior: Nivel actual, botón [R] Reiniciar Sala sin penalización,
   *   contador de Escarabajos de Lapislázuli, Inventario Visual (Reliquias + Sellos) y
   *   fila de 3 Escarabajos Dorados 3D (vidas de fichín).
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import confetti from 'canvas-confetti';
  import { IMHOTEP_LEVELS } from '../../data/trivia/imhotep-levels';
  import { IMHOTEP_CODEX_CHAPTERS } from '../../data/trivia/imhotep-codex-wiki';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  const PROGRESS_KEY = 'tgp_imhotep_challenge_v1';
  const GRID_SIZE = 12;
  const TILE_PX = 44;
  const CANVAS_SIZE = GRID_SIZE * TILE_PX; // 528x528px
  const MAX_LIVES = 3;

  let canvasEl;
  let ctx = null;
  let rafId = null;

  let currentLevelIdx = 0;
  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let lastHitIndex = -1;
  let isMuted = false;

  /** @type {number[]} IDs de niveles superados */
  let completedLevels = [];

  // Estado matricial del nivel activo
  /** @type {string[][]} */
  let grid = [];
  let scarabsRemaining = 0;
  let totalScarabsInLevel = 0;
  let bronzeGatesOpen = false;
  let steleUnlocked = false;
  let statusBanner = '';
  /** @type {'info' | 'warn' | 'win'} */
  let statusKind = 'info';

  // Inventario del Mini-Arqueólogo
  let keysInv = { gold: 0, blue: 0, red: 0, greenEternal: false };
  let relicsInv = { sandals: false, amuletRa: false, staffBalance: false };

  // Coordenadas discretas (r, c) e interpoladas (visX, visY en píxeles) del Mini-Arqueólogo
  const player = {
    r: 1,
    c: 1,
    visX: 44,
    visY: 44,
    fromX: 44,
    fromY: 44,
    moveStartTime: 0,
    moveDuration: 105,
    dir: 'S', // 'N' | 'S' | 'E' | 'W'
    stepCount: 0,
    slidingDir: null,
    lastSlideStepTime: 0
  };

  /** @type {Array<{ r: number; c: number; visX: number; visY: number; dr: number; dc: number; lastMove: number }>} */
  let mummies = [];
  /** @type {Array<{ r: number; c: number }>} */
  let portals = [];

  // Overlays y Drawer del Ebook (.md con fotos Wiki)
  /** @type {'playing' | 'levelclear' | 'campaignclear' | 'gameover'} */
  let modalState = 'playing';
  let showCodexDrawer = false;
  let activeCodexChapterNum = 1;
  let animTick = 0;

  $: activeLevelSpec = IMHOTEP_LEVELS[currentLevelIdx] || IMHOTEP_LEVELS[0];
  $: activeCodexChapter =
    IMHOTEP_CODEX_CHAPTERS.find((ch) => ch.chapterNumber === activeCodexChapterNum) ||
    IMHOTEP_CODEX_CHAPTERS[0];
  $: formattedScore = String(Math.floor(score)).padStart(5, '0');
  $: formattedHiScore = String(Math.floor(hiScore)).padStart(5, '0');

  function loadProgress() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.hiScore === 'number') hiScore = parsed.hiScore;
      if (Array.isArray(parsed.completedLevels)) completedLevels = parsed.completedLevels;
      if (
        typeof parsed.lastLevelIdx === 'number' &&
        parsed.lastLevelIdx >= 0 &&
        parsed.lastLevelIdx < IMHOTEP_LEVELS.length
      ) {
        currentLevelIdx = parsed.lastLevelIdx;
      }
    } catch {
      // Ignorar
    }
  }

  function saveProgress() {
    if (score > hiScore) hiScore = Math.floor(score);
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        PROGRESS_KEY,
        JSON.stringify({
          hiScore,
          completedLevels,
          lastLevelIdx: currentLevelIdx
        })
      );
    } catch {
      // Ignorar
    }
  }

  function loadLevel(idx, keepScore = true) {
    currentLevelIdx = Math.max(0, Math.min(IMHOTEP_LEVELS.length - 1, idx));
    const spec = IMHOTEP_LEVELS[currentLevelIdx];
    activeCodexChapterNum = spec.codexChapter;
    if (!keepScore) {
      score = 0;
      lives = MAX_LIVES;
      lastHitIndex = -1;
    }

    keysInv = { gold: 0, blue: 0, red: 0, greenEternal: false };
    relicsInv = { sandals: false, amuletRa: false, staffBalance: false };
    bronzeGatesOpen = false;
    steleUnlocked = false;
    modalState = 'playing';
    statusBanner = `Sala ${spec.numberLabel}: ${spec.subtitle}`;
    statusKind = 'info';

    grid = [];
    mummies = [];
    portals = [];
    let scCount = 0;

    for (let r = 0; r < GRID_SIZE; r++) {
      const rowStr = (spec.grid[r] || '############').padEnd(GRID_SIZE, '#');
      const rowArr = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        const ch = rowStr[c];
        if (ch === '@') {
          player.r = r;
          player.c = c;
          player.visX = c * TILE_PX;
          player.visY = r * TILE_PX;
          player.fromX = c * TILE_PX;
          player.fromY = r * TILE_PX;
          player.dir = 'S';
          player.slidingDir = null;
          rowArr.push('.');
        } else if (ch === 'M') {
          mummies.push({
            r,
            c,
            visX: c * TILE_PX,
            visY: r * TILE_PX,
            dr: 0,
            dc: 1,
            lastMove: 0
          });
          rowArr.push('.');
        } else if (ch === 'V') {
          mummies.push({
            r,
            c,
            visX: c * TILE_PX,
            visY: r * TILE_PX,
            dr: 1,
            dc: 0,
            lastMove: 0
          });
          rowArr.push('.');
        } else {
          if (ch === 'S') scCount += 1;
          if (ch === 'O') portals.push({ r, c });
          rowArr.push(ch);
        }
      }
      grid.push(rowArr);
    }

    totalScarabsInLevel = scCount;
    scarabsRemaining = scCount;
    saveProgress();
  }

  function restartCurrentRoom() {
    playTriviaSound('click');
    loadLevel(currentLevelIdx, true);
    statusBanner = '↺ Sala reiniciada sin penalización de vidas';
    statusKind = 'info';
  }

  function loseLife(reasonText) {
    lives = Math.max(0, lives - 1);
    lastHitIndex = lives;
    playTriviaSound('wrong');
    statusBanner = `✕ ${reasonText} (-1 Escarabajo Dorado)`;
    statusKind = 'warn';

    if (lives <= 0) {
      saveProgress();
      modalState = 'gameover';
    } else {
      loadLevel(currentLevelIdx, true);
      statusBanner = `✕ ${reasonText} · Sala reiniciada (${lives} vidas restantes)`;
      statusKind = 'warn';
    }
  }

  function recomputeBronzeGates() {
    let anyPressed = false;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c] === 'o' && player.r === r && player.c === c) {
          anyPressed = true;
        }
        if (grid[r][c] === 'P') {
          // 'P' = Sillar '*' posado sobre placa de presión 'o'
          anyPressed = true;
        }
      }
    }
    if (anyPressed && !bronzeGatesOpen) {
      bronzeGatesOpen = true;
      statusBanner = '⚙️ Placa de presión activada: Compuertas de Bronce abiertas';
      statusKind = 'win';
    }
  }

  function dirToDelta(dir) {
    if (dir === 'N') return { dr: -1, dc: 0 };
    if (dir === 'S') return { dr: 1, dc: 0 };
    if (dir === 'W') return { dr: 0, dc: -1 };
    return { dr: 0, dc: 1 };
  }

  function attemptStep(dir) {
    if (modalState !== 'playing' || showCodexDrawer) return;

    const { dr, dc } = dirToDelta(dir);
    player.dir = dir;
    const nr = player.r + dr;
    const nc = player.c + dc;

    if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) {
      player.slidingDir = null;
      return;
    }

    const targetTile = grid[nr][nc];

    // 1. Muros y Compuertas cerradas
    if (targetTile === '#') {
      player.slidingDir = null;
      return;
    }
    if (targetTile === 'T' && !bronzeGatesOpen) {
      playTriviaSound('wrong');
      statusBanner = '🔒 Compuerta de Bronce cerrada: apoyá un sillar sobre la placa (o)';
      statusKind = 'warn';
      player.slidingDir = null;
      return;
    }

    // 2. Puertas de Sellos de los Dioses (Y, B, R, G)
    if (targetTile === 'Y') {
      if (keysInv.gold > 0) {
        keysInv.gold -= 1;
        keysInv = { ...keysInv };
        grid[nr][nc] = '.';
        playTriviaSound('hint');
        statusBanner = '🔓 Puerta Solar de Ra abierta';
      } else {
        playTriviaSound('wrong');
        statusBanner = '🔒 Necesitás un Sello Dorado de Ra (y)';
        statusKind = 'warn';
        player.slidingDir = null;
        return;
      }
    } else if (targetTile === 'B') {
      if (keysInv.blue > 0) {
        keysInv.blue -= 1;
        keysInv = { ...keysInv };
        grid[nr][nc] = '.';
        playTriviaSound('hint');
        statusBanner = '🔓 Puerta de Anubis abierta';
      } else {
        playTriviaSound('wrong');
        statusBanner = '🔒 Necesitás un Sello Azul de Anubis (b)';
        statusKind = 'warn';
        player.slidingDir = null;
        return;
      }
    } else if (targetTile === 'R') {
      if (keysInv.red > 0) {
        keysInv.red -= 1;
        keysInv = { ...keysInv };
        grid[nr][nc] = '.';
        playTriviaSound('hint');
        statusBanner = '🔓 Puerta Roja de Seth abierta';
      } else {
        playTriviaSound('wrong');
        statusBanner = '🔒 Necesitás un Sello Rojo de Seth (r)';
        statusKind = 'warn';
        player.slidingDir = null;
        return;
      }
    } else if (targetTile === 'G') {
      if (keysInv.greenEternal) {
        grid[nr][nc] = '.';
        playTriviaSound('hint');
        statusBanner = '🔓 Puerta de Osiris abierta (Tu Sello Verde Eterno se conserva)';
      } else {
        playTriviaSound('wrong');
        statusBanner = '🔒 Necesitás el Sello Eterno de Osiris (Verde)';
        statusKind = 'warn';
        player.slidingDir = null;
        return;
      }
    }

    // 3. Puerta del Sarcófago (Salida 'E')
    if (targetTile === 'E') {
      if (scarabsRemaining > 0) {
        playTriviaSound('wrong');
        statusBanner = `🔒 El Sarcófago exige recolectar ${scarabsRemaining} ${
          scarabsRemaining === 1 ? 'escarabajo más' : 'escarabajos más'
        }`;
        statusKind = 'warn';
        player.slidingDir = null;
        return;
      }
    }

    // 4. Empujar Sillar de Piedra Caliza ('*' o 'P')
    if (targetTile === '*' || targetTile === 'P') {
      const br = nr + dr;
      const bc = nc + dc;
      if (br < 0 || br >= GRID_SIZE || bc < 0 || bc >= GRID_SIZE) {
        player.slidingDir = null;
        return;
      }
      const behind = grid[br][bc];
      if (behind === '.') {
        grid[br][bc] = '*';
        grid[nr][nc] = targetTile === 'P' ? 'o' : '.';
        playTriviaSound('click');
      } else if (behind === 'o') {
        grid[br][bc] = 'P';
        grid[nr][nc] = targetTile === 'P' ? 'o' : '.';
        bronzeGatesOpen = true;
        playTriviaSound('correct');
        statusBanner = '⚙️ ¡Sillar colocado sobre la Placa de Bronce! Compuertas abiertas';
        statusKind = 'win';
      } else if (behind === '~') {
        grid[br][bc] = '+';
        grid[nr][nc] = targetTile === 'P' ? 'o' : '.';
        score += 50;
        playTriviaSound('hint');
        statusBanner = '🌊 ¡Puente de piedra caliza construido sobre el Canal del Nilo! (+50 PTS)';
        statusKind = 'win';
      } else {
        player.slidingDir = null;
        return;
      }
    }

    // 5. Ejecutar movimiento con interpolación visual suave (105ms)
    player.fromX = player.visX;
    player.fromY = player.visY;
    player.r = nr;
    player.c = nc;
    player.moveStartTime = performance.now();
    player.stepCount += 1;
    playTriviaSound('click');

    // 6. Evaluar la nueva casilla pisada
    const stepped = grid[nr][nc];

    if (stepped === 'S') {
      grid[nr][nc] = '.';
      scarabsRemaining = Math.max(0, scarabsRemaining - 1);
      score += 150;
      saveProgress();
      playTriviaSound('correct');
      statusBanner =
        scarabsRemaining === 0
          ? '✨ ¡Todos los Escarabajos reunidos! La Puerta del Sarcófago (E) está abierta'
          : `🪲 Escarabajo de Lapislázuli recolectado (+150 PTS · Quedan ${scarabsRemaining})`;
      statusKind = 'win';
    } else if (stepped === 'y') {
      grid[nr][nc] = '.';
      keysInv.gold += 1;
      keysInv = { ...keysInv };
      playTriviaSound('hint');
      statusBanner = '🔑 Sello Dorado de Ra añadido al inventario';
    } else if (stepped === 'b') {
      grid[nr][nc] = '.';
      keysInv.blue += 1;
      keysInv = { ...keysInv };
      playTriviaSound('hint');
      statusBanner = '🔑 Sello Azul de Anubis añadido al inventario';
    } else if (stepped === 'r') {
      grid[nr][nc] = '.';
      keysInv.red += 1;
      keysInv = { ...keysInv };
      playTriviaSound('hint');
      statusBanner = '🔑 Sello Rojo de Seth añadido al inventario';
    } else if (stepped === 'g') {
      grid[nr][nc] = '.';
      keysInv.greenEternal = true;
      keysInv = { ...keysInv };
      playTriviaSound('correct');
      statusBanner = '🟢 Sello Eterno de Osiris equipado (abre puertas verdes sin consumirse)';
      statusKind = 'win';
    } else if (stepped === '1') {
      grid[nr][nc] = '.';
      relicsInv.sandals = true;
      relicsInv = { ...relicsInv };
      score += 100;
      playTriviaSound('correct');
      statusBanner = '🩴 Sandalias de Papiro equipadas: ya podés caminar sobre el agua del Nilo';
      statusKind = 'win';
    } else if (stepped === '2') {
      grid[nr][nc] = '.';
      relicsInv.amuletRa = true;
      relicsInv = { ...relicsInv };
      score += 100;
      playTriviaSound('correct');
      statusBanner = '☀️ Amuleto Solar de Ra equipado: ya podés cruzar las Brasas de Seth';
      statusKind = 'win';
    } else if (stepped === '3') {
      grid[nr][nc] = '.';
      relicsInv.staffBalance = true;
      relicsInv = { ...relicsInv };
      score += 100;
      playTriviaSound('correct');
      statusBanner = '🦯 Bastón de Equilibrio equipado: ya no resbalás sobre el Mármol de Tura';
      statusKind = 'win';
    } else if (stepped === '?') {
      steleUnlocked = true;
      playTriviaSound('hint');
      statusBanner = `📜 ${activeLevelSpec.steleTitle} revelada abajo (podés abrir el Códice Cap. ${activeLevelSpec.codexChapter})`;
      statusKind = 'win';
    } else if (stepped === '~' && !relicsInv.sandals) {
      loseLife('Caíste al Canal del Nilo sin las Sandalias de Papiro');
      return;
    } else if (stepped === '^' && !relicsInv.amuletRa) {
      loseLife('Pisaste las Brasas de Seth sin el Amuleto Solar de Ra');
      return;
    } else if (stepped === '=' && !relicsInv.staffBalance) {
      // Activar deslizamiento tipo hielo en la misma dirección
      player.slidingDir = dir;
      player.lastSlideStepTime = performance.now();
    } else {
      player.slidingDir = null;
    }

    // 7. Portal Estelar de Orión ('O')
    if (stepped === 'O' && portals.length > 1) {
      const idx = portals.findIndex((p) => p.r === nr && p.c === nc);
      const nextPortal = portals[(idx + 1) % portals.length];
      if (nextPortal) {
        player.r = nextPortal.r;
        player.c = nextPortal.c;
        player.visX = nextPortal.c * TILE_PX;
        player.visY = nextPortal.r * TILE_PX;
        player.fromX = player.visX;
        player.fromY = player.visY;
        playTriviaSound('flip');
        statusBanner = '🌌 Conducto Estelar de Orión atravesado';
      }
    }

    recomputeBronzeGates();

    // 8. Victoria al entrar en 'E' con 0 escarabajos restantes
    if (stepped === 'E' && scarabsRemaining === 0) {
      score += 400;
      if (!completedLevels.includes(activeLevelSpec.id)) {
        completedLevels = [...completedLevels, activeLevelSpec.id];
      }
      saveProgress();
      playTriviaSound('fanfare');

      if (
        typeof window !== 'undefined' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        confetti({
          particleCount: 65,
          spread: 68,
          origin: { y: 0.58 },
          colors: ['#E5C158', '#F4E4C1', '#A3D9A5']
        });
      }

      if (currentLevelIdx >= IMHOTEP_LEVELS.length - 1) {
        modalState = 'campaignclear';
      } else {
        modalState = 'levelclear';
      }
    }
  }

  function updateWorld(now) {
    animTick += 0.05;

    // 1. Interpolación suave (105ms) del Mini-Arqueólogo entre baldosas
    const elapsed = now - player.moveStartTime;
    const t = Math.min(1, elapsed / player.moveDuration);
    const ease = 1 - (1 - t) * (1 - t);
    const targetX = player.c * TILE_PX;
    const targetY = player.r * TILE_PX;
    player.visX = player.fromX + (targetX - player.fromX) * ease;
    player.visY = player.fromY + (targetY - player.fromY) * ease;

    if (modalState !== 'playing' || showCodexDrawer) return;

    // 2. Deslizamiento automático sobre Mármol Pulido de Tura ('=')
    if (player.slidingDir && now - player.lastSlideStepTime >= 115) {
      player.lastSlideStepTime = now;
      attemptStep(player.slidingDir);
    }

    // 3. Patrulla tranquila de las Momias / Escorpiones (cada 540ms)
    mummies.forEach((mm) => {
      if (now - mm.lastMove >= 540) {
        mm.lastMove = now;
        const nr = mm.r + mm.dr;
        const nc = mm.c + mm.dc;
        const tile = grid[nr]?.[nc];
        if (tile === '.') {
          mm.r = nr;
          mm.c = nc;
        } else {
          mm.dr *= -1;
          mm.dc *= -1;
        }
      }
      mm.visX += (mm.c * TILE_PX - mm.visX) * 0.22;
      mm.visY += (mm.r * TILE_PX - mm.visY) * 0.22;

      // Colisión con el jugador
      if (mm.r === player.r && mm.c === player.c) {
        loseLife('Atrapado por el Guardián del Serdab');
      }
    });
  }

  // ═════════════════════════════════════════════════════════════════════════
  // RENDERIZADO "90s AMIGA DELUXE TABLETOP DIORAMA" EN CANVAS 528×528
  // ═════════════════════════════════════════════════════════════════════════

  function drawTile(r, c, ch) {
    const x = c * TILE_PX;
    const y = r * TILE_PX;

    // Piso base de piedra caliza con junta sutil y variación por casilla
    const isAlt = (r + c) % 2 === 0;
    ctx.fillStyle = isAlt ? '#242019' : '#201C16';
    ctx.fillRect(x, y, TILE_PX, TILE_PX);
    ctx.strokeStyle = 'rgba(229, 193, 88, 0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE_PX - 1, TILE_PX - 1);

    if (ch === '#') {
      // Muro Jeroglífico 3D con bisel superior dorado y frente de arenisca tallada
      const wallGrad = ctx.createLinearGradient(x, y, x, y + TILE_PX);
      wallGrad.addColorStop(0, '#E5C158');
      wallGrad.addColorStop(0.18, '#B89040');
      wallGrad.addColorStop(0.85, '#6E5223');
      wallGrad.addColorStop(1, '#38280E');

      ctx.fillStyle = wallGrad;
      ctx.fillRect(x + 1, y + 1, TILE_PX - 2, TILE_PX - 2);

      // Tapa superior en relieve 2.5D
      ctx.fillStyle = '#F5E3B3';
      ctx.fillRect(x + 3, y + 3, TILE_PX - 6, 7);

      ctx.fillStyle = '#8C6B32';
      ctx.fillRect(x + 4, y + 12, TILE_PX - 8, TILE_PX - 16);

      // Micro-glifo tallado en muros pares
      if ((r * 3 + c) % 4 === 0) {
        ctx.fillStyle = 'rgba(40, 26, 10, 0.55)';
        ctx.font = '12px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((r + c) % 2 === 0 ? '☥' : '△', x + 22, y + 26);
      }
    } else if (ch === '~') {
      // Canal del Nilo animado con cáusticas
      const waterGrad = ctx.createLinearGradient(x, y, x + TILE_PX, y + TILE_PX);
      waterGrad.addColorStop(0, '#0D2B3E');
      waterGrad.addColorStop(0.5, '#16425B');
      waterGrad.addColorStop(1, '#0A2233');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(x, y, TILE_PX, TILE_PX);

      const waveShift = Math.sin(animTick * 1.4 + c * 0.9 + r) * 3;
      ctx.strokeStyle = 'rgba(130, 210, 255, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 16 + waveShift);
      ctx.quadraticCurveTo(x + 22, y + 11 + waveShift, x + 38, y + 16 + waveShift);
      ctx.moveTo(x + 8, y + 30 - waveShift);
      ctx.quadraticCurveTo(x + 22, y + 35 - waveShift, x + 36, y + 30 - waveShift);
      ctx.stroke();
    } else if (ch === '+') {
      // Puente de piedra sumergido sobre el agua
      ctx.fillStyle = '#113347';
      ctx.fillRect(x, y, TILE_PX, TILE_PX);
      ctx.fillStyle = '#8C7A5B';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x + 4, y + 4, TILE_PX - 8, TILE_PX - 8);
      ctx.strokeRect(x + 4, y + 4, TILE_PX - 8, TILE_PX - 8);
    } else if (ch === '^') {
      // Brasas Ardientes de Seth
      const fireGrad = ctx.createRadialGradient(x + 22, y + 22, 3, x + 22, y + 22, 22);
      fireGrad.addColorStop(0, '#FFE066');
      fireGrad.addColorStop(0.55, '#E0532B');
      fireGrad.addColorStop(1, '#4A1208');
      ctx.fillStyle = fireGrad;
      ctx.fillRect(x + 2, y + 2, TILE_PX - 4, TILE_PX - 4);
    } else if (ch === '=') {
      // Mármol Pulido de Tura (deslizante)
      const iceGrad = ctx.createLinearGradient(x, y, x + TILE_PX, y + TILE_PX);
      iceGrad.addColorStop(0, '#D8E8F2');
      iceGrad.addColorStop(0.5, '#F5F9FC');
      iceGrad.addColorStop(1, '#A9C6D9');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(x + 1, y + 1, TILE_PX - 2, TILE_PX - 2);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 32);
      ctx.lineTo(x + 32, y + 8);
      ctx.stroke();
    } else if (ch === '*' || ch === 'P') {
      // Sillar de Piedra Caliza Empujable 3D
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(x + 7, y + 8, TILE_PX - 10, TILE_PX - 10);

      const blkGrad = ctx.createLinearGradient(x + 5, y + 5, x + 5, y + TILE_PX - 6);
      blkGrad.addColorStop(0, '#FFF3D1');
      blkGrad.addColorStop(0.3, '#D4B26F');
      blkGrad.addColorStop(1, '#7A5E2A');
      ctx.fillStyle = blkGrad;
      ctx.strokeStyle = ch === 'P' ? '#A3D9A5' : '#3B2B10';
      ctx.lineWidth = 2;
      ctx.fillRect(x + 5, y + 5, TILE_PX - 10, TILE_PX - 10);
      ctx.strokeRect(x + 5, y + 5, TILE_PX - 10, TILE_PX - 10);
    } else if (ch === 'S') {
      // Escarabajo de Lapislázuli (Microchip Sagrado)
      const pulse = Math.sin(animTick * 2 + r + c) * 2;
      const cx = x + 22;
      const cy = y + 22;

      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18 + pulse);
      glow.addColorStop(0, 'rgba(98, 182, 255, 0.55)');
      glow.addColorStop(1, 'rgba(98, 182, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 + pulse, 0, Math.PI * 2);
      ctx.fill();

      // Caparazón azul lapislázuli con borde de oro
      ctx.fillStyle = '#1E64A8';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 9, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy - 11, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#E5C158';
      ctx.fill();
    } else if (ch === 'E') {
      // Puerta del Sarcófago (Salida)
      const isOpen = scarabsRemaining === 0;
      const cx = x + 22;
      const cy = y + 22;

      ctx.fillStyle = isOpen ? '#183D24' : '#2E1A1C';
      ctx.strokeStyle = isOpen ? '#A3D9A5' : '#E5C158';
      ctx.lineWidth = 2.5;
      ctx.fillRect(x + 4, y + 4, TILE_PX - 8, TILE_PX - 8);
      ctx.strokeRect(x + 4, y + 4, TILE_PX - 8, TILE_PX - 8);

      ctx.fillStyle = isOpen ? '#A3D9A5' : '#E5C158';
      ctx.font = 'bold 16px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isOpen ? '🚪' : '⚰️', cx, cy + 1);
    } else if (ch === '?') {
      // Estela Epigráfica de Imhotep (Pista + Ebook Hunt)
      const cx = x + 22;
      const cy = y + 22;
      ctx.fillStyle = '#161A24';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 12, Math.PI, 0);
      ctx.lineTo(cx + 12, cy + 14);
      ctx.lineTo(cx - 12, cy + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#E5C158';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + 2);
    } else if (ch === 'Y' || ch === 'B' || ch === 'R' || ch === 'G') {
      // Puertas de Sellos de los Dioses
      const colorMap = {
        Y: { fill: '#4A3810', stroke: '#E5C158', label: 'RA' },
        B: { fill: '#122C4A', stroke: '#62A8D1', label: 'AN' },
        R: { fill: '#4A1618', stroke: '#F28B82', label: 'SE' },
        G: { fill: '#143B22', stroke: '#A3D9A5', label: 'OS' }
      };
      const st = colorMap[ch];
      ctx.fillStyle = st.fill;
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = 2.5;
      ctx.fillRect(x + 3, y + 3, TILE_PX - 6, TILE_PX - 6);
      ctx.strokeRect(x + 3, y + 3, TILE_PX - 6, TILE_PX - 6);

      ctx.fillStyle = st.stroke;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.label, x + 22, y + 22);
    } else if (ch === 'y' || ch === 'b' || ch === 'r' || ch === 'g') {
      // Llaves / Sellos de los Dioses
      const colorMap = {
        y: '#E5C158',
        b: '#62A8D1',
        r: '#F28B82',
        g: '#A3D9A5'
      };
      const col = colorMap[ch];
      const cx = x + 22;
      const cy = y + 22;
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy - 5, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy + 1);
      ctx.lineTo(cx, cy + 13);
      ctx.lineTo(cx + 5, cy + 13);
      ctx.stroke();
    } else if (ch === '1' || ch === '2' || ch === '3') {
      // Reliquias de Travesía (1=Sandalias, 2=Amuleto de Ra, 3=Bastón)
      const iconMap = { '1': '🩴', '2': '☀️', '3': '🦯' };
      ctx.fillStyle = 'rgba(229, 193, 88, 0.16)';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x + 22, y + 22, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(iconMap[ch], x + 22, y + 23);
    } else if (ch === 'o') {
      // Placa de Presión de Bronce
      ctx.fillStyle = '#3D2E18';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 22, y + 22, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (ch === 'T') {
      // Compuerta de Bronce (cerrada o abierta)
      if (!bronzeGatesOpen) {
        ctx.fillStyle = '#2A2218';
        ctx.strokeStyle = '#E5C158';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 3, y + 3, TILE_PX - 6, TILE_PX - 6);
        ctx.strokeRect(x + 3, y + 3, TILE_PX - 6, TILE_PX - 6);
      } else {
        ctx.strokeStyle = 'rgba(163, 217, 165, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(x + 5, y + 5, TILE_PX - 10, TILE_PX - 10);
        ctx.setLineDash([]);
      }
    } else if (ch === 'O') {
      // Portal Estelar de Orión
      const cx = x + 22;
      const cy = y + 22;
      ctx.strokeStyle = '#A3D9A5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, animTick, animTick + Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 6, -animTick, -animTick + Math.PI * 1.5);
      ctx.stroke();
    }
  }

  function drawMiniArchaeologist() {
    const cx = player.visX + 22;
    const cy = player.visY + 22;
    const bob = Math.sin(player.stepCount * 1.2) * 1.5;

    ctx.save();
    ctx.translate(cx, cy + bob);

    // Sombra bajo los pies
    ctx.beginPath();
    ctx.ellipse(0, 14, 11, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fill();

    // Chaleco de explorador color arena y túnica
    ctx.fillStyle = '#C89D54';
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-9, -2, 18, 14, 4);
    ctx.fill();
    ctx.stroke();

    // Cabeza Chibi y Salacot / Tocado Egipcio Dorado
    ctx.fillStyle = '#F2B68A';
    ctx.beginPath();
    ctx.arc(0, -8, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Ala del salacot de explorador con banda de oro
    const hatGrad = ctx.createRadialGradient(-2, -14, 2, 0, -12, 14);
    hatGrad.addColorStop(0, '#FFF6D6');
    hatGrad.addColorStop(0.6, '#E5C158');
    hatGrad.addColorStop(1, '#8C6B32');
    ctx.fillStyle = hatGrad;
    ctx.beginPath();
    ctx.ellipse(0, -13, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -14, 8, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Ojos mirando hacia la dirección activa (N, S, E, W)
    if (player.dir !== 'N') {
      const lookX = player.dir === 'E' ? 3 : player.dir === 'W' ? -3 : 0;
      ctx.fillStyle = '#121212';
      ctx.beginPath();
      ctx.arc(lookX - 2.5, -7.5, 1.5, 0, Math.PI * 2);
      ctx.arc(lookX + 2.5, -7.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Linterna dorada en mano
    const lanternX = player.dir === 'W' ? -11 : 11;
    ctx.beginPath();
    ctx.arc(lanternX, 3, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE066';
    ctx.shadowColor = '#FFE066';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  function drawPatrolMummies() {
    mummies.forEach((mm) => {
      const cx = mm.visX + 22;
      const cy = mm.visY + 22;
      ctx.save();
      ctx.translate(cx, cy);

      ctx.beginPath();
      ctx.ellipse(0, 14, 11, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fill();

      // Cuerpo vendado
      ctx.fillStyle = '#DDD4C0';
      ctx.strokeStyle = '#5C5240';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 3, 9, 0, Math.PI * 2);
      ctx.arc(0, -8, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ojos amarillos brillantes
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(-2.5, -8, 1.8, 0, Math.PI * 2);
      ctx.arc(2.5, -8, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });
  }

  function renderBoard(now) {
    if (!ctx || grid.length === 0) return;

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        drawTile(r, c, grid[r][c]);
      }
    }

    // Sombras proyectadas por los muros sobre el piso inferior/derecho
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c] === '#') {
          if (r + 1 < GRID_SIZE && grid[r + 1][c] !== '#') {
            ctx.fillRect(c * TILE_PX, (r + 1) * TILE_PX, TILE_PX, 6);
          }
        }
      }
    }

    drawPatrolMummies();
    drawMiniArchaeologist();

    // Niebla suave de antorcha en Nivel 10 (La Antorcha de Belzoni)
    if (activeLevelSpec?.hasTorchFog) {
      const px = player.visX + 22;
      const py = player.visY + 22;
      const fog = ctx.createRadialGradient(px, py, 56, px, py, 210);
      fog.addColorStop(0, 'rgba(18, 18, 18, 0)');
      fog.addColorStop(0.65, 'rgba(18, 18, 18, 0.72)');
      fog.addColorStop(1, 'rgba(12, 12, 14, 0.94)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
  }

  function loop(now) {
    updateWorld(now);
    renderBoard(now);
    rafId = requestAnimationFrame(loop);
  }

  function handleKeyDown(e) {
    if (showCodexDrawer) {
      if (e.code === 'Escape') showCodexDrawer = false;
      return;
    }

    if (e.code === 'KeyR') {
      e.preventDefault();
      restartCurrentRoom();
      return;
    }

    if (modalState === 'levelclear' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      loadLevel(currentLevelIdx + 1, true);
      return;
    }

    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      attemptStep('N');
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      attemptStep('S');
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      attemptStep('W');
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      attemptStep('E');
    }
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadProgress();
    loadLevel(currentLevelIdx, true);
    if (canvasEl) {
      ctx = canvasEl.getContext('2d');
      rafId = requestAnimationFrame(loop);
    }
    window.addEventListener('keydown', handleKeyDown);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
    }
  });
</script>

<section class="w-full max-w-4xl mx-auto flex flex-col gap-4 select-none">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- CABECERA Y SELECTOR DE LOS 12 NIVELES (3 CÁMARAS × 4 SALAS)             -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 p-4 flex flex-col gap-3 shadow-lg"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
          {activeLevelSpec.chamberName} · NIVEL {activeLevelSpec.numberLabel} / 12
        </div>
        <h1 class="text-xl sm:text-2xl font-serif font-bold text-[#F5F0E6]">
          El Desafío de Imhotep · <span class="text-[#E5C158]">{activeLevelSpec.title}</span>
        </h1>
      </div>

      <div class="flex items-center gap-2 ml-auto">
        <button
          type="button"
          on:click={() => {
            playTriviaSound('click');
            activeCodexChapterNum = activeLevelSpec.codexChapter;
            showCodexDrawer = true;
          }}
          class="px-3.5 py-1.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs font-mono font-extrabold cursor-pointer transition shadow-sm flex items-center gap-1.5"
        >
          <span>📖</span>
          <span>Códice / Ebook (.md)</span>
        </button>

        <button
          type="button"
          on:click={restartCurrentRoom}
          class="px-3 py-1.5 rounded-full bg-[#22252E] hover:bg-[#2D313D] border border-[#E5C158]/35 text-xs font-mono font-bold text-[#E5C158] cursor-pointer transition"
          title="Reiniciar sala actual sin perder vidas (Tecla R)"
        >
          ↺ Sala [R]
        </button>

        <button
          type="button"
          on:click={() => (isMuted = toggleTriviaMuted())}
          class="px-2.5 py-1.5 rounded-full bg-[#121212] border border-white/10 text-xs font-mono text-[#F5F0E6] cursor-pointer"
        >
          {isMuted ? '🔇' : '🔊'}
        </button>
      </div>
    </div>

    <!-- Barra de Píldoras de los 12 Niveles -->
    <div class="flex items-center gap-1.5 overflow-x-auto py-1">
      {#each IMHOTEP_LEVELS as lv, idx}
        {@const isDone = completedLevels.includes(lv.id)}
        <button
          type="button"
          on:click={() => {
            playTriviaSound('click');
            loadLevel(idx, true);
          }}
          class="shrink-0 px-2.5 py-1 rounded-full text-xs font-mono transition cursor-pointer flex items-center gap-1 {idx ===
          currentLevelIdx
            ? 'bg-[#E5C158] text-[#121212] font-extrabold shadow-xs'
            : isDone
              ? 'bg-[#A3D9A5]/15 text-[#A3D9A5] border border-[#A3D9A5]/35'
              : 'bg-[#121212] text-[#C9C5B8] hover:text-white border border-white/8'}"
        >
          <span>{isDone ? '✓' : ''}{lv.numberLabel}</span>
        </button>
      {/each}
    </div>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- CUERPO CENTRAL: TABLERO 12×12 (528×528px) + PANEL LATERAL DE INVENTARIO -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
    <!-- COLUMNA IZQUIERDA (7 cols): LIENZO 12x12 + BANNER DE ESTELA (?) -->
    <div class="lg:col-span-7 flex flex-col items-center gap-3">
      <div
        class="relative w-full max-w-132 aspect-square rounded-[24px] overflow-hidden bg-[#121212] border-2 border-[#E5C158]/40 shadow-[0_22px_55px_rgba(0,0,0,0.75)]"
      >
        <canvas
          bind:this={canvasEl}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          class="w-full h-full block"
        ></canvas>

        <!-- OVERLAY: SALA SUPERADA -->
        {#if modalState === 'levelclear'}
          <div
            class="absolute inset-0 bg-[#121212]/88 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
          >
            <span
              class="px-3.5 py-1 rounded-full bg-[#A3D9A5]/20 border border-[#A3D9A5] text-[#A3D9A5] text-xs font-mono font-bold uppercase tracking-widest"
            >
              ✓ SARCÓFAGO ABIERTO · SALA {activeLevelSpec.numberLabel} SUPERADA
            </span>
            <h2 class="text-2xl font-serif font-bold text-[#F5F0E6]">
              {activeLevelSpec.title}
            </h2>
            <p class="text-xs font-mono text-[#E5C158]">SCORE ACUMULADO: {formattedScore} PTS</p>
            <button
              type="button"
              on:click={() => loadLevel(currentLevelIdx + 1, true)}
              class="mt-1 px-7 py-3 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-sm font-mono font-extrabold cursor-pointer transition shadow-lg"
            >
              Avanzar a Sala {IMHOTEP_LEVELS[currentLevelIdx + 1]?.numberLabel} →
            </button>
          </div>
        {/if}

        <!-- OVERLAY: CAMPAÑA DE 12 NIVELES COMPLETADA -->
        {#if modalState === 'campaignclear'}
          <div
            class="absolute inset-0 bg-[#121212]/92 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-3.5"
          >
            <span
              class="px-3.5 py-1 rounded-full bg-[#E5C158]/20 border border-[#E5C158] text-[#E5C158] text-xs font-mono font-bold uppercase tracking-widest"
            >
              🏆 MAESTRO ARQUITECTO DE LAS 3 CÁMARAS · 12 / 12
            </span>
            <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
              ¡Completaste El Desafío de Imhotep!
            </h2>
            <p class="text-sm font-mono text-[#A3D9A5]">SCORE FINAL: {formattedScore} PTS</p>
            <div class="flex flex-wrap items-center justify-center gap-2.5 mt-2">
              <button
                type="button"
                on:click={() => loadLevel(0, false)}
                class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs font-mono font-extrabold cursor-pointer"
              >
                ↻ Jugar desde Sala 01
              </button>
              <a
                href="/digitables/codice-imhotep/"
                class="px-5 py-2.5 rounded-full bg-[#22252E] text-[#E5C158] border border-[#E5C158]/40 text-xs font-mono font-bold"
              >
                📖 Ver Códice Completo (.md)
              </a>
            </div>
          </div>
        {/if}

        <!-- OVERLAY: GAME OVER (0 ESCARABAJOS) -->
        {#if modalState === 'gameover'}
          <div
            class="absolute inset-0 bg-[#121212]/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
          >
            <span
              class="px-3.5 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/45 text-[#F2B8B5] text-xs font-mono font-bold uppercase tracking-widest"
            >
              EXPEDICIÓN DETENIDA · 0 ESCARABAJOS
            </span>
            <h2 class="text-2xl font-serif font-bold text-[#F5F0E6]">
              SCORE: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
            </h2>
            <button
              type="button"
              on:click={() => loadLevel(currentLevelIdx, false)}
              class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs font-mono font-extrabold cursor-pointer"
            >
              ↻ Reintentar con 3 Escarabajos
            </button>
          </div>
        {/if}
      </div>

      <!-- Cruceta Táctil Discreta para Celular / Tablet -->
      <div class="flex sm:hidden items-center justify-center gap-2">
        <button
          type="button"
          on:click={() => attemptStep('W')}
          class="w-12 h-12 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
        >
          ←
        </button>
        <div class="flex flex-col gap-1.5">
          <button
            type="button"
            on:click={() => attemptStep('N')}
            class="w-12 h-11 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
          >
            ↑
          </button>
          <button
            type="button"
            on:click={() => attemptStep('S')}
            class="w-12 h-11 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
          >
            ↓
          </button>
        </div>
        <button
          type="button"
          on:click={() => attemptStep('E')}
          class="w-12 h-12 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
        >
          →
        </button>
      </div>
    </div>

    <!-- COLUMNA DERECHA (5 cols): CONTADOR DE ESCARABAJOS, INVENTARIO, ESTELA Y VIDAS -->
    <div class="lg:col-span-5 flex flex-col gap-3.5">
      <!-- 1. Contador Grande de Escarabajos de Lapislázuli + Score -->
      <div
        class="rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 p-4 flex items-center justify-between gap-3"
      >
        <div>
          <div class="text-[10px] font-mono uppercase tracking-widest text-[#C9C5B8]">
            Escarabajos Restantes
          </div>
          <div class="flex items-baseline gap-2 mt-0.5">
            <span
              class="text-3xl font-mono font-extrabold tabular-nums {scarabsRemaining === 0
                ? 'text-[#A3D9A5]'
                : 'text-[#62A8D1]'}"
            >
              {scarabsRemaining}
            </span>
            <span class="text-xs font-mono text-[#C9C5B8]">
              / {totalScarabsInLevel} {scarabsRemaining === 0 ? '· ¡Salida Abierta!' : 'para abrir Sarcófago'}
            </span>
          </div>
        </div>

        <div class="text-right">
          <div class="text-[10px] font-mono uppercase tracking-widest text-[#E5C158]">
            SCORE (HI {formattedHiScore})
          </div>
          <div class="text-2xl font-mono font-extrabold tabular-nums text-[#E5C158]">
            {formattedScore}
          </div>
        </div>
      </div>

      <!-- 2. Inventario Visual (Reliquias de Travesía + Sellos de los Dioses) -->
      <div
        class="rounded-[22px] bg-[#181A20] border border-[#E5C158]/20 p-4 flex flex-col gap-3"
      >
        <div class="text-[10px] font-mono uppercase tracking-widest text-[#E5C158]">
          Inventario de Travesía &amp; Sellos Divinos
        </div>

        <!-- 3 Reliquias (Botas Egipcias) -->
        <div class="grid grid-cols-3 gap-2">
          <div
            class="rounded-xl p-2.5 border text-center flex flex-col items-center gap-1 {relicsInv.sandals
              ? 'bg-[#122C4A]/60 border-[#62A8D1] text-[#F5F0E6]'
              : 'bg-[#121212]/60 border-white/8 text-white/30'}"
          >
            <span class="text-lg">🩴</span>
            <span class="text-[10px] font-mono font-bold">Sandalias</span>
            <span class="text-[9px] font-mono">Cruza Agua</span>
          </div>

          <div
            class="rounded-xl p-2.5 border text-center flex flex-col items-center gap-1 {relicsInv.amuletRa
              ? 'bg-[#4A1E10]/60 border-[#E5C158] text-[#F5F0E6]'
              : 'bg-[#121212]/60 border-white/8 text-white/30'}"
          >
            <span class="text-lg">☀️</span>
            <span class="text-[10px] font-mono font-bold">Amuleto Ra</span>
            <span class="text-[9px] font-mono">Cruza Brasas</span>
          </div>

          <div
            class="rounded-xl p-2.5 border text-center flex flex-col items-center gap-1 {relicsInv.staffBalance
              ? 'bg-[#1D3542]/60 border-[#A3D9A5] text-[#F5F0E6]'
              : 'bg-[#121212]/60 border-white/8 text-white/30'}"
          >
            <span class="text-lg">🦯</span>
            <span class="text-[10px] font-mono font-bold">Bastón Tura</span>
            <span class="text-[9px] font-mono">No Patina</span>
          </div>
        </div>

        <!-- 4 Sellos (Llaves de Colores) -->
        <div class="grid grid-cols-4 gap-2 pt-1">
          <div class="rounded-xl bg-[#121212] border border-[#E5C158]/30 p-2 text-center">
            <div class="text-[10px] font-mono text-[#E5C158]">Ra (Oro)</div>
            <div class="text-sm font-mono font-bold text-white">{keysInv.gold}</div>
          </div>
          <div class="rounded-xl bg-[#121212] border border-[#62A8D1]/30 p-2 text-center">
            <div class="text-[10px] font-mono text-[#62A8D1]">Anubis</div>
            <div class="text-sm font-mono font-bold text-white">{keysInv.blue}</div>
          </div>
          <div class="rounded-xl bg-[#121212] border border-[#F28B82]/30 p-2 text-center">
            <div class="text-[10px] font-mono text-[#F28B82]">Seth</div>
            <div class="text-sm font-mono font-bold text-white">{keysInv.red}</div>
          </div>
          <div class="rounded-xl bg-[#121212] border border-[#A3D9A5]/30 p-2 text-center">
            <div class="text-[10px] font-mono text-[#A3D9A5]">Osiris</div>
            <div class="text-sm font-mono font-bold text-[#A3D9A5]">
              {keysInv.greenEternal ? '∞' : '0'}
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Pergamino de la Estela Epigráfica (?) + Acceso al Códice .md -->
      <div
        class="rounded-[22px] border p-4 flex flex-col gap-2.5 transition-all {steleUnlocked
          ? 'bg-[#1E1B14] border-[#E5C158] shadow-[0_0_24px_rgba(229,193,88,0.18)]'
          : 'bg-[#181A20] border-[#E5C158]/20'}"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-mono uppercase tracking-widest text-[#E5C158] font-bold">
            {steleUnlocked ? `✨ ${activeLevelSpec.steleTitle}` : '📜 Estela de Pista (? en el Mapa)'}
          </span>
          <button
            type="button"
            on:click={() => {
              playTriviaSound('click');
              activeCodexChapterNum = activeLevelSpec.codexChapter;
              showCodexDrawer = true;
            }}
            class="text-[11px] font-mono text-[#E5C158] hover:underline cursor-pointer"
          >
            Ver Cap. {activeLevelSpec.codexChapter} en Ebook →
          </button>
        </div>

        <p class="text-xs text-[#E5E2DC] leading-relaxed">
          {activeLevelSpec.steleHistoricalHint}
        </p>

        <div class="rounded-xl bg-[#121212]/80 border border-[#E5C158]/30 p-2.5 text-xs text-[#F5F0E6]">
          <strong class="text-[#E5C158]">🔑 Clave Táctica:</strong> {activeLevelSpec.steleTacticalClue}
        </div>
      </div>

      <!-- 4. Fila de Vidas de Fichín (3 Escarabajos Dorados 3D) -->
      <div
        class="rounded-[22px] bg-[#181A20] border border-[#E5C158]/20 px-4 py-3 flex items-center justify-between gap-2"
      >
        <span class="text-[11px] font-mono uppercase tracking-wider text-[#C9C5B8]">
          Vidas · Escarabajos:
        </span>
        <div class="flex items-center gap-2">
          {#each Array(MAX_LIVES) as _, idx}
            {@const isAlive = idx < lives}
            <div
              class="flex items-center gap-1 px-2.5 py-1 rounded-full border transition-all {isAlive
                ? 'bg-[#222018] border-[#E5C158]/70 shadow-[0_2px_10px_rgba(229,193,88,0.25)]'
                : 'bg-[#141519] border-white/8 opacity-30 grayscale'}"
            >
              <img src="/trivia/svg/scarab-life.svg" alt="Escarabajo" class="w-5 h-5" />
              <span class="text-[11px] font-mono font-bold text-[#E5C158]">0{idx + 1}</span>
            </div>
          {/each}
        </div>
      </div>
    </div>
  </div>

  <!-- Banner de Estado en Tiempo Real -->
  <div
    class="w-full rounded-2xl px-4 py-2.5 border text-xs font-mono flex items-center justify-between gap-2 {statusKind ===
    'warn'
      ? 'bg-[#2A1618] border-[#F2B8B5]/40 text-[#F2B8B5]'
      : statusKind === 'win'
        ? 'bg-[#15281C] border-[#A3D9A5]/40 text-[#A3D9A5]'
        : 'bg-[#181A20] border-white/10 text-[#C9C5B8]'}"
  >
    <span>{statusBanner}</span>
    <span class="hidden sm:inline text-white/40">Flechas / WASD · [R] Reiniciar Sala</span>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- DRAWER LECTOR DEL EBOOK / CÓDICE (.MD CON FOTOS DE WIKIMEDIA COMMONS)   -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  {#if showCodexDrawer}
    <div
      class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        class="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-[28px] bg-[#181A20] border-2 border-[#E5C158]/45 p-5 sm:p-7 text-[#F5F0E6] shadow-2xl flex flex-col gap-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
              Fork 3 · Códice de Imhotep (Ebook .md + Wikimedia Commons)
            </div>
            <h2 class="text-xl sm:text-2xl font-serif font-bold text-[#F5F0E6]">
              📖 Capítulo {activeCodexChapter.roman} · {activeCodexChapter.title}
            </h2>
          </div>

          <div class="flex items-center gap-2">
            <a
              href="/digitables/codice-imhotep/"
              target="_blank"
              class="px-3 py-1.5 rounded-full bg-[#22252E] hover:bg-[#2C303C] border border-[#E5C158]/35 text-xs font-mono text-[#E5C158]"
            >
              Abrir Ebook Completo ↗
            </a>
            <button
              type="button"
              on:click={() => (showCodexDrawer = false)}
              class="px-3.5 py-1.5 rounded-full bg-[#E5C158] text-[#121212] text-xs font-mono font-extrabold cursor-pointer"
            >
              ✕ Volver al Tablero
            </button>
          </div>
        </div>

        <!-- Selector de los 12 Capítulos del Códice -->
        <div class="flex items-center gap-1.5 overflow-x-auto py-1">
          {#each IMHOTEP_CODEX_CHAPTERS as ch}
            <button
              type="button"
              on:click={() => (activeCodexChapterNum = ch.chapterNumber)}
              class="shrink-0 px-3 py-1 rounded-full text-xs font-mono cursor-pointer transition {activeCodexChapterNum ===
              ch.chapterNumber
                ? 'bg-[#E5C158] text-[#121212] font-bold'
                : 'bg-[#121212] text-[#C9C5B8] hover:text-white border border-white/10'}"
            >
              Cap. {ch.roman}
            </button>
          {/each}
        </div>

        <!-- Fotografía Documental 1280px de Wikimedia Commons -->
        <div class="relative w-full aspect-16/9 rounded-2xl overflow-hidden bg-black border border-[#E5C158]/25">
          <img
            src={activeCodexChapter.imageUrl}
            alt={activeCodexChapter.title}
            referrerpolicy="no-referrer"
            class="w-full h-full object-cover"
          />
          <div
            class="absolute bottom-2 inset-x-2 px-3 py-1 rounded-lg bg-[#121212]/85 backdrop-blur-xs text-[11px] font-mono text-[#C9C5B8] truncate"
          >
            📷 {activeCodexChapter.wikiCredit} · {activeCodexChapter.license}
          </div>
        </div>

        <div class="text-xs font-mono text-[#E5C158]">{activeCodexChapter.era}</div>

        <p class="text-sm font-sans text-[#E5E2DC] leading-relaxed">
          {activeCodexChapter.historicalBody}
        </p>

        <div class="rounded-2xl bg-[#121212] border-2 border-[#E5C158]/50 p-4 text-xs sm:text-sm text-[#F5F0E6]">
          <div class="text-[11px] font-mono uppercase tracking-widest text-[#E5C158] font-bold mb-1">
            🔑 Clave del Códice (Nivel 0{activeCodexChapter.levelId})
          </div>
          <p class="leading-relaxed">{activeCodexChapter.huntKey}</p>
        </div>
      </div>
    </div>
  {/if}
</section>
